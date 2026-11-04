import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth, isErr, badRequest, serverError } from "@/lib/server/auth";
import { nextNumber } from "@/lib/server/utils";

// GET /api/purchases — list purchase orders (ADMIN, SERVICE)
// Query: search (number/invoiceNumber), status
export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN", "SERVICE"]);
  if (isErr(auth)) return auth.error;
  try {
    const search = req.nextUrl.searchParams.get("search")?.trim();
    const status = req.nextUrl.searchParams.get("status")?.trim();

    const AND: Record<string, unknown>[] = [];
    if (search) {
      AND.push({
        OR: [
          { number: { contains: search } },
          { invoiceNumber: { contains: search } },
        ],
      });
    }
    if (status) AND.push({ status });

    const items = await db.purchase.findMany({
      where: AND.length > 0 ? { AND } : undefined,
      orderBy: { date: "desc" },
      include: {
        supplier: { select: { id: true, name: true } },
        _count: { select: { items: true } },
      },
    });
    return NextResponse.json({ items });
  } catch (e) {
    return serverError(e);
  }
}

// POST /api/purchases — create a purchase order (ADMIN, SERVICE)
// Body: { supplierId, date?, invoiceNumber?, notes?, items: [{ productId?|motorcycleId?, quantity, costPrice, sellingPrice, discount? }] }
export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN", "SERVICE"]);
  if (isErr(auth)) return auth.error;
  try {
    const body = await req.json();
    const rawItems: Array<Record<string, unknown>> = Array.isArray(body.items) ? body.items : [];
    if (rawItems.length === 0) return badRequest("At least one item is required");

    // Resolve snapshot descriptions + validate
    const resolved: {
      productId: string | null;
      motorcycleId: string | null;
      description: string | null;
      quantity: number;
      costPrice: number;
      sellingPrice: number;
      discount: number;
      total: number;
    }[] = [];

    for (const it of rawItems) {
      const quantity = Math.trunc(Number(it.quantity));
      if (!isFinite(quantity) || quantity < 1) {
        return badRequest("Each item needs a quantity of at least 1");
      }
      const costPrice = Number(it.costPrice);
      if (!isFinite(costPrice) || costPrice < 0) {
        return badRequest("Each item needs a valid cost price");
      }
      const sellingPrice = Number(it.sellingPrice);
      const discount = Math.max(0, Number(it.discount) || 0);

      let productId: string | null = null;
      let motorcycleId: string | null = null;
      let description: string | null = null;

      if (it.productId) {
        const p = await db.product.findUnique({ where: { id: String(it.productId) } });
        if (!p) return badRequest("Selected product no longer exists");
        if (p.status === "ARCHIVED") return badRequest(`Product "${p.name}" is archived`);
        productId = p.id;
        description = `${p.name} (${p.sku})`;
      } else if (it.motorcycleId) {
        const m = await db.motorcycle.findUnique({ where: { id: String(it.motorcycleId) } });
        if (!m) return badRequest("Selected motorcycle no longer exists");
        motorcycleId = m.id;
        description = `${m.brand} ${m.model} ${m.year} — VIN ${m.vin}`;
      } else {
        return badRequest("Each item must reference a product or motorcycle");
      }

      resolved.push({
        productId,
        motorcycleId,
        description,
        quantity,
        costPrice,
        sellingPrice: isFinite(sellingPrice) ? sellingPrice : 0,
        discount,
        total: Math.round(quantity * costPrice * 100) / 100,
      });
    }

    const total = Math.round(resolved.reduce((s, r) => s + r.total, 0) * 100) / 100;
    const number = await nextNumber("PUR");

    const purchase = await db.purchase.create({
      data: {
        number,
        supplierId: body.supplierId || null,
        date: body.date ? new Date(body.date) : new Date(),
        invoiceNumber: body.invoiceNumber?.trim() || null,
        status: "PENDING",
        paymentStatus: "UNPAID",
        total,
        notes: body.notes?.trim() || null,
        userId: auth.user.id,
        userName: auth.user.name,
        items: {
          create: resolved.map((r) => ({
            productId: r.productId,
            motorcycleId: r.motorcycleId,
            description: r.description,
            quantity: r.quantity,
            costPrice: r.costPrice,
            sellingPrice: r.sellingPrice,
            discount: r.discount,
            total: r.total,
          })),
        },
      },
      include: { items: true },
    });

    return NextResponse.json({ purchase });
  } catch (e) {
    return serverError(e);
  }
}
