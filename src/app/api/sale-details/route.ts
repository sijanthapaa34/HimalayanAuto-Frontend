import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireAuth, isErr, badRequest, notFound, forbidden, serverError } from "@/lib/server/auth";
import { notify } from "@/lib/server/utils";

type Tx = Prisma.TransactionClient;

/** Transaction-scoped number generator (mirrors shared nextNumber). */
async function nextNumberTx(tx: Tx, prefix: string, width = 4): Promise<string> {
  const key = `seq:${prefix}`;
  const c = await tx.counter.upsert({
    where: { key },
    update: { value: { increment: 1 } },
    create: { key, value: 1 },
  });
  return `${prefix}-${String(c.value).padStart(width, "0")}`;
}

/** Transaction-scoped inventory movement (mirrors shared recordMovement). */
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

const SALE_INCLUDE = {
  customer: true,
  items: {
    include: {
      product: { select: { id: true, name: true, sku: true, costPrice: true } },
      motorcycle: {
        select: { id: true, brand: true, model: true, year: true, vin: true, color: true },
      },
    },
  },
  payments: { orderBy: { date: "asc" as const } },
};

// GET /api/sale-details?id= — full invoice
export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (isErr(auth)) return auth.error;
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return badRequest("id is required");
    const sale = await db.sale.findUnique({ where: { id }, include: SALE_INCLUDE });
    if (!sale) return notFound("Invoice not found");
    return NextResponse.json({ sale });
  } catch (e) {
    return serverError(e);
  }
}

// PATCH /api/sale-details?id= — actions: approve | reject | cancel | record-payment
export async function PATCH(req: NextRequest) {
  const auth = await requireAuth(req);
  if (isErr(auth)) return auth.error;
  const user = auth.user;
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return badRequest("id is required");
    const body = await req.json();
    const action = String(body.action ?? "");

    const sale = await db.sale.findUnique({ where: { id }, include: { items: true } });
    if (!sale) return notFound("Invoice not found");

    // ---------------- APPROVE (ADMIN) ----------------
    if (action === "approve") {
      if (user.role !== "ADMIN") return forbidden("Only admins can approve discounts");
      if (sale.status !== "PENDING_APPROVAL")
        return badRequest("Only pending-approval sales can be approved");

      // Re-validate availability before deducting anything
      for (const it of sale.items) {
        if (it.productId) {
          const p = await db.product.findUnique({ where: { id: it.productId } });
          if (!p) return badRequest(`Product for item "${it.name}" no longer exists`);
          if (p.stock < it.quantity)
            return badRequest(`Insufficient stock for ${p.name} (available: ${p.stock})`);
        } else if (it.motorcycleId) {
          const m = await db.motorcycle.findUnique({ where: { id: it.motorcycleId } });
          if (!m || m.status !== "IN_STOCK")
            return badRequest(
              `Motorcycle ${m ? `${m.brand} ${m.model}` : it.name} is not available for sale`
            );
        }
      }

      const updated = await db.$transaction(async (tx) => {
        for (const it of sale.items) {
          if (it.productId) {
            await movementTx(tx, {
              productId: it.productId,
              quantity: -it.quantity,
              type: "SALE_OUT",
              reference: sale.number,
              reason: "Sold to customer",
              userId: user.id,
              userName: user.name,
            });
          } else if (it.motorcycleId) {
            await tx.motorcycle.update({
              where: { id: it.motorcycleId },
              data: { status: "SOLD", soldDate: new Date() },
            });
            if (sale.customerId) {
              await tx.vehicleOwnership.create({
                data: {
                  motorcycleId: it.motorcycleId,
                  customerId: sale.customerId,
                  startDate: new Date(),
                  notes: `Sold via invoice ${sale.number}`,
                },
              });
            }
          }
        }

        let paidAmount = sale.paidAmount;
        let paymentStatus = sale.paymentStatus;
        const amountPaid = Math.max(0, Number(body.amountPaid ?? 0) || 0);
        if (amountPaid > 0) {
          const paid = Math.min(amountPaid, sale.total);
          const payNumber = await nextNumberTx(tx, "PAY");
          await tx.payment.create({
            data: {
              number: payNumber,
              saleId: sale.id,
              amount: paid,
              method: body.paymentMethod ? String(body.paymentMethod) : "CASH",
              userId: user.id,
              userName: user.name,
            },
          });
          paidAmount = paid;
          paymentStatus = paid >= sale.total ? "PAID" : paid > 0 ? "PARTIALLY_PAID" : "UNPAID";
        }

        const s = await tx.sale.update({
          where: { id: sale.id },
          data: {
            status: "COMPLETED",
            discountApprovedBy: user.name,
            paidAmount,
            paymentStatus,
          },
          include: SALE_INCLUDE,
        });

        await tx.notification.create({
          data: {
            type: "NEW_SALE",
            title: "Sale approved",
            message: `${user.name} approved invoice ${sale.number} (Rs.${sale.total.toFixed(2)}). Stock deducted.`,
            roles: "ADMIN,SALES",
            refType: "sale",
            refId: sale.id,
          },
        });
        return s;
      });

      return NextResponse.json({ sale: updated });
    }

    // ---------------- REJECT (ADMIN) ----------------
    if (action === "reject") {
      if (user.role !== "ADMIN") return forbidden("Only admins can reject discount requests");
      if (sale.status !== "PENDING_APPROVAL")
        return badRequest("Only pending-approval sales can be rejected");
      const updated = await db.sale.update({
        where: { id: sale.id },
        data: { status: "CANCELLED" },
        include: SALE_INCLUDE,
      });
      await notify({
        type: "NEW_SALE",
        title: "Sale rejected",
        message: `${user.name} rejected the discount request on invoice draft ${sale.number}. No stock was touched.`,
        roles: ["ADMIN", "SALES"],
        refType: "sale",
        refId: sale.id,
      });
      return NextResponse.json({ sale: updated });
    }

    // ---------------- CANCEL (ADMIN, restores stock) ----------------
    if (action === "cancel") {
      if (user.role !== "ADMIN") return forbidden("Only admins can cancel invoices");
      if (sale.status !== "COMPLETED")
        return badRequest("Only completed invoices can be cancelled");

      const updated = await db.$transaction(async (tx) => {
        for (const it of sale.items) {
          if (it.productId) {
            await movementTx(tx, {
              productId: it.productId,
              quantity: it.quantity, // restore
              type: "RETURN_IN",
              reference: sale.number,
              reason: "Sale cancelled",
              userId: user.id,
              userName: user.name,
            });
          } else if (it.motorcycleId) {
            await tx.motorcycle.update({
              where: { id: it.motorcycleId },
              data: { status: "IN_STOCK", soldDate: null },
            });
            // Best-effort: remove the VehicleOwnership created by this sale
            const ownerships = await tx.vehicleOwnership.findMany({
              where: { motorcycleId: it.motorcycleId },
            });
            for (const o of ownerships) {
              const byNotes = !!o.notes && o.notes.includes(sale.number);
              const byDate =
                !!sale.customerId &&
                o.customerId === sale.customerId &&
                Math.abs(o.startDate.getTime() - sale.date.getTime()) < 60_000;
              if (byNotes || byDate) {
                await tx.vehicleOwnership.delete({ where: { id: o.id } });
              }
            }
          }
        }
        const s = await tx.sale.update({
          where: { id: sale.id },
          data: { status: "CANCELLED" },
          include: SALE_INCLUDE,
        });
        await tx.notification.create({
          data: {
            type: "NEW_SALE",
            title: "Invoice cancelled",
            message: `${user.name} cancelled invoice ${sale.number}. Stock has been restored.`,
            roles: "ADMIN,SALES",
            refType: "sale",
            refId: sale.id,
          },
        });
        return s;
      });

      return NextResponse.json({ sale: updated });
    }

    // ---------------- RECORD PAYMENT (ADMIN, SALES) ----------------
    if (action === "record-payment") {
      if (user.role !== "ADMIN" && user.role !== "SALES")
        return forbidden("You do not have permission to record payments");
      if (sale.status !== "COMPLETED")
        return badRequest("Payments can only be recorded on completed invoices");

      const amount = Number(body.amount);
      if (!Number.isFinite(amount) || amount <= 0)
        return badRequest("Amount must be greater than 0");
      const balance = sale.total - sale.paidAmount;
      if (amount > balance + 0.001) return badRequest("Payment exceeds balance due");
      const method = body.method ? String(body.method) : "CASH";

      const payment = await db.$transaction(async (tx) => {
        const payNumber = await nextNumberTx(tx, "PAY");
        const p = await tx.payment.create({
          data: {
            number: payNumber,
            saleId: sale.id,
            amount,
            method,
            reference: body.reference ? String(body.reference) : null,
            userId: user.id,
            userName: user.name,
          },
        });
        const paidAmount = sale.paidAmount + amount;
        const paymentStatus = paidAmount >= sale.total - 0.001 ? "PAID" : "PARTIALLY_PAID";
        await tx.sale.update({ where: { id: sale.id }, data: { paidAmount, paymentStatus } });
        if (paymentStatus === "PAID") {
          await tx.notification.create({
            data: {
              type: "PAYMENT_VERIFIED",
              title: "Invoice fully paid",
              message: `Invoice ${sale.number} has been fully paid (Rs.${sale.total.toFixed(2)}).`,
              roles: "ADMIN",
              refType: "sale",
              refId: sale.id,
            },
          });
        }
        return p;
      });

      return NextResponse.json({ payment });
    }

    return badRequest(`Unknown action "${action}"`);
  } catch (e) {
    return serverError(e);
  }
}
