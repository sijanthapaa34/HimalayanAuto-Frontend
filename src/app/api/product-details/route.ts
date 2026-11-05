import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth, isErr, badRequest, notFound, forbidden, serverError } from "@/lib/server/auth";
import { recordMovement } from "@/lib/server/utils";

// GET /api/product-details?id= — product + supplier + last 50 movements
export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (isErr(auth)) return auth.error;
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return badRequest("Missing id");
    const product = await db.product.findUnique({
      where: { id },
      include: { supplier: true },
    });
    if (!product) return notFound("Product not found");
    const movements = await db.inventoryMovement.findMany({
      where: { productId: id },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    return NextResponse.json({ product, movements });
  } catch (e) {
    return serverError(e);
  }
}

// PATCH /api/product-details?id= — update product fields (ADMIN, SERVICE)
export async function PATCH(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN", "SERVICE"]);
  if (isErr(auth)) return auth.error;
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return badRequest("Missing id");
    const existing = await db.product.findUnique({ where: { id } });
    if (!existing) return notFound("Product not found");

    const body = await req.json();
    const data: Record<string, unknown> = {};

    if (body.name !== undefined) {
      const name = String(body.name).trim();
      if (!name) return badRequest("Name is required");
      data.name = name;
    }
    if (body.sku !== undefined) {
      const sku = String(body.sku).trim();
      if (!sku) return badRequest("SKU is required");
      data.sku = sku;
    }
    if (body.barcode !== undefined) data.barcode = body.barcode?.trim() || null;
    if (body.category !== undefined) {
      if (!["PART", "ACCESSORY"].includes(body.category)) return badRequest("Invalid category");
      data.category = body.category;
    }
    if (body.subCategory !== undefined) data.subCategory = body.subCategory?.trim() || null;
    if (body.brand !== undefined) data.brand = body.brand?.trim() || null;
    if (body.description !== undefined) data.description = body.description?.trim() || null;
    if (body.unit !== undefined) data.unit = body.unit?.trim() || "pcs";
    if (body.compatibleBrands !== undefined) {
      data.compatibleBrands = JSON.stringify(
        Array.isArray(body.compatibleBrands) ? body.compatibleBrands : []
      );
    }
    if (body.compatibleModels !== undefined) {
      data.compatibleModels = JSON.stringify(
        Array.isArray(body.compatibleModels) ? body.compatibleModels : []
      );
    }
    if (body.costPrice !== undefined) data.costPrice = Math.max(0, Number(body.costPrice) || 0);
    if (body.sellingPrice !== undefined) data.sellingPrice = Math.max(0, Number(body.sellingPrice) || 0);
    if (body.discountType !== undefined) {
      if (!["NONE", "PERCENT", "FIXED"].includes(body.discountType))
        return badRequest("Invalid discount type");
      data.discountType = body.discountType;
    }
    if (body.discountValue !== undefined)
      data.discountValue = Math.max(0, Number(body.discountValue) || 0);
    if (body.minSellingPrice !== undefined) {
      data.minSellingPrice =
        body.minSellingPrice === null || body.minSellingPrice === ""
          ? null
          : Math.max(0, Number(body.minSellingPrice) || 0);
    }
    if (body.minStock !== undefined) data.minStock = Math.max(0, Math.trunc(Number(body.minStock) || 0));
    if (body.location !== undefined) data.location = body.location?.trim() || null;
    if (body.status !== undefined) {
      if (!["ACTIVE", "DISCONTINUED", "ARCHIVED"].includes(body.status))
        return badRequest("Invalid status");
      data.status = body.status;
    }
    if (body.supplierId !== undefined) data.supplierId = body.supplierId || null;

    // ----- Website visibility fields (managed from inventory & website views) -----
    if (body.websiteVisible !== undefined) {
      if (typeof body.websiteVisible !== "boolean") return badRequest("websiteVisible must be true or false");
      data.websiteVisible = body.websiteVisible;
    }
    if (body.websiteDescription !== undefined) {
      data.websiteDescription = body.websiteDescription?.trim() || null;
    }
    if (body.websiteImages !== undefined) {
      const imgs = Array.isArray(body.websiteImages)
        ? body.websiteImages.filter((x: unknown) => typeof x === "string" && x.trim()).slice(0, 8)
        : [];
      data.websiteImages = JSON.stringify(imgs);
    }
    if (body.websitePrice !== undefined) {
      data.websitePrice =
        body.websitePrice === null || body.websitePrice === ""
          ? null
          : Math.max(0, Number(body.websitePrice) || 0);
    }

    let stockDelta = 0;
    if (body.stock !== undefined) {
      const target = Math.trunc(Number(body.stock));
      if (!isFinite(target) || target < 0) return badRequest("Invalid stock quantity");
      stockDelta = target - existing.stock;
    }

    let product;
    try {
      // Auto-rule: discontinued/archived products are hidden from the website.
      if (data.status === "DISCONTINUED" || data.status === "ARCHIVED") {
        data.websiteVisible = false;
      }
      product = await db.product.update({ where: { id }, data });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      if (msg.includes("Unique constraint")) return badRequest("SKU already exists");
      throw e;
    }

    if (stockDelta !== 0) {
      await recordMovement({
        productId: id,
        quantity: stockDelta,
        type: stockDelta > 0 ? "ADJUST_IN" : "ADJUST_OUT",
        reference: "MANUAL",
        reason: "Stock edited via product form",
        userId: auth.user.id,
        userName: auth.user.name,
        applyStock: true,
      });
    }

    const fresh = await db.product.findUnique({
      where: { id },
      include: { supplier: true },
    });
    return NextResponse.json({ product: fresh ?? product });
  } catch (e) {
    return serverError(e);
  }
}

// DELETE /api/product-details?id= — archive (soft delete), ADMIN only
export async function DELETE(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN"]);
  if (isErr(auth)) return auth.error;
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return badRequest("Missing id");
    const existing = await db.product.findUnique({ where: { id } });
    if (!existing) return notFound("Product not found");
    const product = await db.product.update({
      where: { id },
      data: { status: "ARCHIVED" },
    });
    return NextResponse.json({ product });
  } catch (e) {
    return serverError(e);
  }
}
