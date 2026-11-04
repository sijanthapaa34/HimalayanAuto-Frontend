import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth, isErr, badRequest, notFound, forbidden, serverError } from "@/lib/server/auth";
import { nextNumber, recordMovement } from "@/lib/server/utils";

// GET /api/movements — stock movement ledger (ADMIN, SERVICE view anyway)
// Query: search (product name/sku/reference), type, productId, limit (default 200)
export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (isErr(auth)) return auth.error;
  try {
    const sp = req.nextUrl.searchParams;
    const search = sp.get("search")?.trim();
    const type = sp.get("type")?.trim();
    const productId = sp.get("productId")?.trim();
    const limit = Math.min(1000, Math.max(1, Number(sp.get("limit")) || 200));

    const AND: Record<string, unknown>[] = [];
    if (search) {
      AND.push({
        OR: [
          { product: { is: { name: { contains: search } } } },
          { product: { is: { sku: { contains: search } } } },
          { reference: { contains: search } },
          { reason: { contains: search } },
        ],
      });
    }
    if (type) AND.push({ type });
    if (productId) AND.push({ productId });

    const items = await db.inventoryMovement.findMany({
      where: AND.length > 0 ? { AND } : undefined,
      orderBy: { createdAt: "desc" },
      take: limit,
      include: { product: { select: { id: true, name: true, sku: true, category: true } } },
    });
    return NextResponse.json({ items });
  } catch (e) {
    return serverError(e);
  }
}

// POST /api/movements — manual stock adjustment
// Allowed: ADMIN, SERVICE, or any user with explicit adjust_stock permission.
export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if (isErr(auth)) return auth.error;
  const { user } = auth;
  const allowed =
    user.role === "ADMIN" || user.role === "SERVICE" || user.permissions.includes("adjust_stock");
  if (!allowed) return forbidden("You do not have permission to adjust stock");

  try {
    const body = await req.json();
    const productId = String(body.productId ?? "");
    const quantity = Math.trunc(Number(body.quantity));
    const reason = typeof body.reason === "string" ? body.reason.trim() : "";

    if (!productId) return badRequest("Product is required");
    if (!isFinite(quantity) || quantity === 0) {
      return badRequest("Quantity must be a non-zero number (use negative to deduct)");
    }
    if (!reason) return badRequest("Reason is required for adjustments");

    const product = await db.product.findUnique({ where: { id: productId } });
    if (!product) return notFound("Product not found");
    if (product.stock + quantity < 0) {
      return badRequest("Adjustment would result in negative stock");
    }

    const reference = await nextNumber("ADJ");
    await recordMovement({
      productId,
      quantity,
      type: quantity > 0 ? "ADJUST_IN" : "ADJUST_OUT",
      reference,
      reason,
      userId: user.id,
      userName: user.name,
      applyStock: true,
    });

    const movement = await db.inventoryMovement.findFirst({
      where: { reference },
      include: { product: { select: { id: true, name: true, sku: true, category: true } } },
    });
    return NextResponse.json({ movement });
  } catch (e) {
    return serverError(e);
  }
}
