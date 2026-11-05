import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth, isErr, badRequest, serverError } from "@/lib/server/auth";
import { recordMovement } from "@/lib/server/utils";

// GET /api/products — list parts & accessories
// Query: search, category (PART|ACCESSORY), brand, status, supplierId, lowStock=1, inStockOnly=1
export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (isErr(auth)) return auth.error;
  try {
    const sp = req.nextUrl.searchParams;
    const search = sp.get("search")?.trim();
    const category = sp.get("category")?.trim();
    const brand = sp.get("brand")?.trim();
    const status = sp.get("status")?.trim();
    const supplierId = sp.get("supplierId")?.trim();
    const lowStock = sp.get("lowStock") === "1";
    const inStockOnly = sp.get("inStockOnly") === "1";

    const AND: Record<string, unknown>[] = [];
    if (search) {
      AND.push({
        OR: [
          { name: { contains: search } },
          { sku: { contains: search } },
          { barcode: { contains: search } },
        ],
      });
    }
    if (category) AND.push({ category });
    if (brand) AND.push({ brand });
    if (status) AND.push({ status });
    if (supplierId) AND.push({ supplierId });
    if (lowStock) AND.push({ stock: { lte: db.product.fields.minStock } });
    if (inStockOnly) AND.push({ stock: { gt: 0 } });

    const items = await db.product.findMany({
      where: AND.length > 0 ? { AND } : undefined,
      orderBy: { name: "asc" },
      include: { supplier: { select: { id: true, name: true } } },
    });
    return NextResponse.json({ items });
  } catch (e) {
    return serverError(e);
  }
}

// POST /api/products — create a product (ADMIN, SERVICE)
export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN", "SERVICE"]);
  if (isErr(auth)) return auth.error;
  try {
    const body = await req.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const sku = typeof body.sku === "string" ? body.sku.trim() : "";
    if (!name || !sku) return badRequest("Name and SKU are required");

    const num = (v: unknown, d = 0) => {
      const n = Number(v);
      return isFinite(n) ? n : d;
    };
    const category = body.category === "ACCESSORY" ? "ACCESSORY" : "PART";
    const initialStock = Math.max(0, Math.trunc(num(body.stock, 0)));

    // ----- Website visibility fields (optional, set from the inventory form) -----
    const cleanImages: string[] = Array.isArray(body.websiteImages)
      ? body.websiteImages.filter((x: unknown) => typeof x === "string" && x.trim()).slice(0, 8)
      : [];
    const status = ["ACTIVE", "DISCONTINUED", "ARCHIVED"].includes(body.status) ? body.status : "ACTIVE";
    // Auto-rule: only active products can appear on the website.
    const websiteVisible = body.websiteVisible === true && status === "ACTIVE";

    let product;
    try {
      product = await db.product.create({
        data: {
          name,
          sku,
          barcode: body.barcode?.trim() || null,
          category,
          subCategory: body.subCategory?.trim() || null,
          brand: body.brand?.trim() || null,
          description: body.description?.trim() || null,
          unit: body.unit?.trim() || "pcs",
          compatibleBrands: JSON.stringify(
            Array.isArray(body.compatibleBrands) ? body.compatibleBrands : []
          ),
          compatibleModels: JSON.stringify(
            Array.isArray(body.compatibleModels) ? body.compatibleModels : []
          ),
          costPrice: num(body.costPrice),
          sellingPrice: num(body.sellingPrice),
          discountType: ["NONE", "PERCENT", "FIXED"].includes(body.discountType)
            ? body.discountType
            : "NONE",
          discountValue: Math.max(0, num(body.discountValue)),
          minSellingPrice: body.minSellingPrice === null || body.minSellingPrice === "" || body.minSellingPrice === undefined
            ? null
            : num(body.minSellingPrice),
          stock: 0, // applied via movement below to keep ledger complete
          minStock: Math.max(0, Math.trunc(num(body.minStock, 5))),
          location: body.location?.trim() || null,
          status,
          supplierId: body.supplierId || null,
          websiteVisible,
          websiteDescription: body.websiteDescription?.trim() || null,
          websiteImages: JSON.stringify(cleanImages),
        },
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      if (msg.includes("Unique constraint") && msg.toLowerCase().includes("sku")) {
        return badRequest("SKU already exists");
      }
      if (msg.includes("Unique constraint")) {
        return badRequest("SKU already exists");
      }
      throw e;
    }

    if (initialStock > 0) {
      await recordMovement({
        productId: product.id,
        quantity: initialStock,
        type: "ADJUST_IN",
        reference: "OPENING",
        reason: "Opening stock",
        userId: auth.user.id,
        userName: auth.user.name,
        applyStock: true,
      });
    }

    const fresh = await db.product.findUnique({
      where: { id: product.id },
      include: { supplier: { select: { id: true, name: true } } },
    });
    return NextResponse.json({ product: fresh ?? product });
  } catch (e) {
    return serverError(e);
  }
}
