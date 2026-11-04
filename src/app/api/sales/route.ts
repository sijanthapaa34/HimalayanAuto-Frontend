import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireAuth, isErr, badRequest, serverError } from "@/lib/server/auth";
import { getSetting } from "@/lib/server/utils";

type Tx = Prisma.TransactionClient;

/**
 * Transaction-scoped number generator — mirrors shared nextNumber() but runs on
 * the transaction client so the whole sale stays atomic (SQLite would deadlock
 * if the global pool client wrote inside the interactive transaction).
 */
async function nextNumberTx(tx: Tx, prefix: string, width = 4): Promise<string> {
  const key = `seq:${prefix}`;
  const c = await tx.counter.upsert({
    where: { key },
    update: { value: { increment: 1 } },
    create: { key, value: 1 },
  });
  return `${prefix}-${String(c.value).padStart(width, "0")}`;
}

/**
 * Transaction-scoped inventory movement — mirrors shared recordMovement():
 * creates the InventoryMovement row AND applies the stock delta.
 */
async function movementTx(
  tx: Tx,
  p: {
    productId?: string | null;
    quantity: number;
    type: string;
    reference?: string | null;
    reason?: string | null;
    userId?: string | null;
    userName?: string | null;
    applyStock?: boolean;
  }
) {
  await tx.inventoryMovement.create({
    data: {
      productId: p.productId ?? null,
      quantity: p.quantity,
      type: p.type,
      reference: p.reference ?? null,
      reason: p.reason ?? null,
      userId: p.userId ?? null,
      userName: p.userName ?? null,
    },
  });
  const applyStock = p.applyStock !== false;
  if (applyStock && p.productId) {
    await tx.product.update({
      where: { id: p.productId },
      data: { stock: { increment: p.quantity } },
    });
  }
}

// GET /api/sales — list sales with filters
export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (isErr(auth)) return auth.error;
  try {
    const sp = req.nextUrl.searchParams;
    const search = sp.get("search")?.trim();
    const status = sp.get("status");
    const paymentStatus = sp.get("paymentStatus");
    const type = sp.get("type");
    const from = sp.get("from");
    const to = sp.get("to");

    const where: Prisma.SaleWhereInput = {};
    if (status && status !== "ALL") where.status = status;
    if (paymentStatus && paymentStatus !== "ALL") where.paymentStatus = paymentStatus;
    if (type && type !== "ALL") where.type = type;
    if (from || to) {
      where.date = {};
      if (from) where.date.gte = new Date(from);
      if (to) where.date.lte = new Date(`${to}T23:59:59.999`);
    }
    if (search) {
      where.OR = [
        { number: { contains: search } },
        { walkInName: { contains: search } },
        { customer: { is: { name: { contains: search } } } },
      ];
    }

    const items = await db.sale.findMany({
      where,
      orderBy: { date: "desc" },
      take: 500,
      include: {
        customer: { select: { id: true, name: true } },
        _count: { select: { items: true } },
      },
    });
    return NextResponse.json({ items });
  } catch (e) {
    return serverError(e);
  }
}

interface NormItem {
  productId?: string;
  motorcycleId?: string;
  category?: string;
  name: string;
  sku?: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  total: number;
}

// POST /api/sales — create a sale (transactional)
export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN", "SALES"]);
  if (isErr(auth)) return auth.error;
  const user = auth.user;
  try {
    const body = await req.json();
    const rawItems = Array.isArray(body.items) ? body.items : [];
    if (rawItems.length === 0) return badRequest("At least one item is required");

    // ---------- a. Validate items & availability ----------
    const norm: NormItem[] = [];
    const seenMotorcycles = new Set<string>();
    for (const it of rawItems) {
      const qty = Math.floor(Number(it.quantity));
      const unitPrice = Number(it.unitPrice);
      const discount = Math.max(0, Number(it.discount ?? 0) || 0);
      if (!Number.isFinite(qty) || qty < 1) return badRequest("Quantity must be at least 1");
      if (!Number.isFinite(unitPrice) || unitPrice < 0) return badRequest("Invalid unit price");
      if (!Number.isFinite(discount) || discount < 0) return badRequest("Invalid discount");

      if (it.productId) {
        const p = await db.product.findUnique({ where: { id: String(it.productId) } });
        if (!p) return badRequest("Product not found");
        if (p.status !== "ACTIVE") return badRequest(`${p.name} is not available for sale`);
        if (p.stock < qty) return badRequest(`Insufficient stock for ${p.name} (available: ${p.stock})`);
        norm.push({
          productId: p.id,
          category: p.category,
          name: p.name,
          sku: p.sku,
          quantity: qty,
          unitPrice,
          discount,
          total: qty * unitPrice - discount,
        });
      } else if (it.motorcycleId) {
        if (qty !== 1) return badRequest("Only one unit per motorcycle can be sold");
        const mid = String(it.motorcycleId);
        if (seenMotorcycles.has(mid)) return badRequest("The same motorcycle appears twice in this sale");
        seenMotorcycles.add(mid);
        const m = await db.motorcycle.findUnique({ where: { id: mid } });
        if (!m) return badRequest("Motorcycle not found");
        if (m.status !== "IN_STOCK")
          return badRequest(`Motorcycle ${m.brand} ${m.model} is not available for sale`);
        norm.push({
          motorcycleId: m.id,
          name: `${m.brand} ${m.model} ${m.year}`,
          sku: m.vin,
          quantity: 1,
          unitPrice,
          discount,
          total: unitPrice - discount,
        });
      } else {
        return badRequest("Each item must reference a product or motorcycle");
      }
    }

    // ---------- b. Totals ----------
    const subtotal = norm.reduce((s, i) => s + i.quantity * i.unitPrice, 0);
    const discountTotal = norm.reduce((s, i) => s + i.discount, 0);
    const taxPercent =
      body.taxPercent !== undefined && body.taxPercent !== null && body.taxPercent !== ""
        ? Math.max(0, Number(body.taxPercent) || 0)
        : Number(await getSetting("default_tax_percent", "0")) || 0;
    const taxAmount = ((subtotal - discountTotal) * taxPercent) / 100;
    const total = subtotal - discountTotal + taxAmount;

    // ---------- c. Discount policy ----------
    const discountPercent = subtotal > 0 ? (discountTotal / subtotal) * 100 : 0;
    const maxAllowed = Number(await getSetting("sales_max_discount_percent", "10")) || 0;
    const pendingApproval = user.role !== "ADMIN" && discountPercent > maxAllowed;

    // Customer / walk-in
    let customerId: string | null = body.customerId ? String(body.customerId) : null;
    if (customerId) {
      const c = await db.customer.findUnique({ where: { id: customerId } });
      if (!c) customerId = null;
    }
    const walkInName = customerId
      ? null
      : body.walkInName
        ? String(body.walkInName)
        : "Walk-in Customer";

    // Sale type
    const hasMotorcycle = norm.some((i) => i.motorcycleId);
    let type = "MIXED";
    if (hasMotorcycle) type = "MOTORCYCLE";
    else if (norm.length > 0 && norm.every((i) => i.category === "PART")) type = "PARTS";
    else if (norm.length > 0 && norm.every((i) => i.category === "ACCESSORY")) type = "ACCESSORIES";

    const sale = await db.$transaction(async (tx) => {
      const number = await nextNumberTx(tx, "INV");

      const created = await tx.sale.create({
        data: {
          number,
          customerId,
          walkInName,
          type,
          status: pendingApproval ? "PENDING_APPROVAL" : "COMPLETED",
          subtotal,
          discountTotal,
          taxPercent,
          taxAmount,
          total,
          paidAmount: 0,
          paymentStatus: "UNPAID",
          notes: body.notes ? String(body.notes) : null,
          userId: user.id,
          userName: user.name,
          items: {
            create: norm.map((i) => ({
              productId: i.productId ?? null,
              motorcycleId: i.motorcycleId ?? null,
              name: i.name,
              sku: i.sku ?? null,
              quantity: i.quantity,
              unitPrice: i.unitPrice,
              discount: i.discount,
              total: i.total,
            })),
          },
        },
        include: {
          items: true,
          payments: true,
          customer: { select: { id: true, name: true, phone: true } },
        },
      });

      if (pendingApproval) {
        // NO stock deduction, NO payment until an admin approves.
        await tx.notification.create({
          data: {
            type: "DISCOUNT_APPROVAL",
            title: "Discount approval required",
            message: `${user.name} requested Rs.${discountTotal.toFixed(2)} discount (${discountPercent.toFixed(1)}%) on invoice draft ${number}.`,
            roles: "ADMIN",
            refType: "sale",
            refId: created.id,
          },
        });
        return created;
      }

      // ---------- d. Finalize: stock + motorcycles ----------
      const bikeNames: string[] = [];
      for (const i of norm) {
        if (i.productId) {
          await movementTx(tx, {
            productId: i.productId,
            quantity: -i.quantity,
            type: "SALE_OUT",
            reference: number,
            reason: "Sold to customer",
            userId: user.id,
            userName: user.name,
          });
        } else if (i.motorcycleId) {
          bikeNames.push(i.name);
          await tx.motorcycle.update({
            where: { id: i.motorcycleId },
            data: { status: "SOLD", soldDate: new Date() },
          });
          if (customerId) {
            await tx.vehicleOwnership.create({
              data: {
                motorcycleId: i.motorcycleId,
                customerId,
                startDate: new Date(),
                notes: `Sold via invoice ${number}`,
              },
            });
          }
        }
      }
      if (hasMotorcycle) {
        await tx.notification.create({
          data: {
            type: "MOTORCYCLE_SOLD",
            title: "Motorcycle sold",
            message: `${bikeNames.join(", ")} sold on invoice ${number}.`,
            roles: "ADMIN,SALES",
            refType: "sale",
            refId: created.id,
          },
        });
      }

      // ---------- e. Payment ----------
      const amountPaid = Math.max(0, Number(body.amountPaid ?? 0) || 0);
      if (amountPaid > 0) {
        const paid = Math.min(amountPaid, total);
        const payNumber = await nextNumberTx(tx, "PAY");
        await tx.payment.create({
          data: {
            number: payNumber,
            saleId: created.id,
            amount: paid,
            method: body.paymentMethod ? String(body.paymentMethod) : "CASH",
            reference: body.paymentReference ? String(body.paymentReference) : null,
            userId: user.id,
            userName: user.name,
          },
        });
        await tx.sale.update({
          where: { id: created.id },
          data: {
            paidAmount: paid,
            paymentStatus: paid >= total ? "PAID" : paid > 0 ? "PARTIALLY_PAID" : "UNPAID",
          },
        });
        if (paid < total) {
          await tx.notification.create({
            data: {
              type: "PAYMENT_PENDING",
              title: "Payment pending",
              message: `Invoice ${number} has a balance of Rs.${(total - paid).toFixed(2)}.`,
              roles: "ADMIN",
              refType: "sale",
              refId: created.id,
            },
          });
        }
      } else {
        await tx.notification.create({
          data: {
            type: "PAYMENT_PENDING",
            title: "Payment pending",
            message: `Invoice ${number} is unpaid (Rs.${total.toFixed(2)}).`,
            roles: "ADMIN",
            refType: "sale",
            refId: created.id,
          },
        });
      }

      return created;
    });

    const final = await db.sale.findUnique({
      where: { id: sale.id },
      include: {
        items: true,
        payments: true,
        customer: { select: { id: true, name: true, phone: true } },
      },
    });
    return NextResponse.json({ sale: final, pendingApproval });
  } catch (e) {
    return serverError(e);
  }
}
