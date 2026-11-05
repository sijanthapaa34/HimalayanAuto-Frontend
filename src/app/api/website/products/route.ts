import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireAuth, isErr, badRequest, notFound, forbidden, serverError } from "@/lib/server/auth";
import { effectivePermissions } from "@/lib/permissions";

// Explicit select — website/public listing view (NO costPrice, NO supplier).
const PRODUCT_SELECT = {
  id: true,
  name: true,
  sku: true,
  category: true,
  subCategory: true,
  brand: true,
  unit: true,
  stock: true,
  minStock: true,
  status: true,
  sellingPrice: true,
  discountType: true,
  discountValue: true,
  createdAt: true,
  websiteVisible: true,
  websiteFeatured: true,
  websiteDescription: true,
  websiteImages: true,
  websitePrice: true,
};

/** Validate an array of image URLs. Returns the cleaned array or an error message. */
function parseImages(value: unknown): { images: string[]; error: null } | { images: null; error: string } {
  if (!Array.isArray(value)) return { images: null, error: "websiteImages must be an array of image URLs" };
  if (value.length > 8) return { images: null, error: "A maximum of 8 images is allowed" };
  const images: string[] = [];
  for (const img of value) {
    if (typeof img !== "string" || !img.trim()) {
      return { images: null, error: "Image URLs cannot be empty" };
    }
    const trimmed = img.trim();
    if (trimmed.length > 500) return { images: null, error: "Each image URL must be at most 500 characters" };
    images.push(trimmed);
  }
  return { images, error: null };
}

// GET /api/website/products — website visibility list with filters (ADMIN, SERVICE)
// Query: search (name/sku/brand), category (PART|ACCESSORY), visible=1|0
export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN", "SERVICE"]);
  if (isErr(auth)) return auth.error;
  try {
    const sp = req.nextUrl.searchParams;
    const search = sp.get("search")?.trim();
    const category = sp.get("category")?.trim();
    const visible = sp.get("visible");

    const AND: Record<string, unknown>[] = [];
    if (search) {
      AND.push({
        OR: [
          { name: { contains: search } },
          { sku: { contains: search } },
          { brand: { contains: search } },
        ],
      });
    }
    if (category === "PART" || category === "ACCESSORY") AND.push({ category });
    if (visible === "1") AND.push({ websiteVisible: true });
    if (visible === "0") AND.push({ websiteVisible: false });

    const items = await db.product.findMany({
      where: AND.length > 0 ? { AND } : undefined,
      orderBy: [{ websiteFeatured: "desc" }, { createdAt: "desc" }],
      select: PRODUCT_SELECT,
    });
    return NextResponse.json({ items });
  } catch (e) {
    return serverError(e);
  }
}

// PATCH /api/website/products — update website visibility/info fields (ADMIN, SERVICE)
// Non-admins need the effective website_visibility permission; only ADMIN may feature.
export async function PATCH(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN", "SERVICE"]);
  if (isErr(auth)) return auth.error;
  const { user } = auth;
  const isAdmin = user.role === "ADMIN";
  if (!isAdmin && !effectivePermissions(user).includes("website_visibility")) {
    return forbidden("You do not have permission to manage website listings");
  }

  try {
    const body = await req.json();
    const id = typeof body.id === "string" ? body.id.trim() : "";
    if (!id) return badRequest("Product id is required");

    if (body.websiteFeatured !== undefined && !isAdmin) {
      return forbidden("Only administrators can feature products on the homepage");
    }

    const existing = await db.product.findUnique({ where: { id } });
    if (!existing) return notFound("Product not found");

    const data: Prisma.ProductUncheckedUpdateInput = {};

    if (body.websiteVisible !== undefined) {
      if (typeof body.websiteVisible !== "boolean") {
        return badRequest("websiteVisible must be true or false");
      }
      data.websiteVisible = body.websiteVisible;
    }
    if (body.websiteFeatured !== undefined) {
      if (typeof body.websiteFeatured !== "boolean") {
        return badRequest("websiteFeatured must be true or false");
      }
      data.websiteFeatured = body.websiteFeatured;
    }
    if (body.websiteDescription !== undefined) {
      if (body.websiteDescription === null) {
        data.websiteDescription = null;
      } else {
        if (typeof body.websiteDescription !== "string") {
          return badRequest("websiteDescription must be text");
        }
        const desc = body.websiteDescription.trim();
        if (desc.length > 4000) return badRequest("websiteDescription must be at most 4000 characters");
        data.websiteDescription = desc || null;
      }
    }
    if (body.websiteImages !== undefined) {
      if (body.websiteImages === null) {
        data.websiteImages = JSON.stringify([]);
      } else {
        const parsed = parseImages(body.websiteImages);
        if (parsed.images === null) return badRequest(parsed.error);
        data.websiteImages = JSON.stringify(parsed.images);
      }
    }
    if (body.websitePrice !== undefined) {
      if (body.websitePrice === null || body.websitePrice === "") {
        data.websitePrice = null;
      } else {
        const n = Number(body.websitePrice);
        if (!isFinite(n) || n < 0) return badRequest("websitePrice must be a non-negative number");
        data.websitePrice = n;
      }
    }

    const product = await db.product.update({
      where: { id },
      data,
      select: PRODUCT_SELECT,
    });
    return NextResponse.json({ product });
  } catch (e) {
    return serverError(e);
  }
}
