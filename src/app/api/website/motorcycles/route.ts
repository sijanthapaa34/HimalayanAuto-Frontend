import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireAuth, isErr, badRequest, notFound, forbidden, serverError } from "@/lib/server/auth";
import { effectivePermissions } from "@/lib/permissions";

// Explicit select — NEVER expose costPrice, supplierId, notes or supplier here.
const MOTORCYCLE_SELECT = {
  id: true,
  brand: true,
  model: true,
  year: true,
  displacement: true,
  color: true,
  variant: true,
  vin: true,
  regNumber: true,
  status: true,
  sellingPrice: true,
  location: true,
  createdAt: true,
  websiteStatus: true,
  websiteFeatured: true,
  websiteDescription: true,
  websiteImages: true,
  websiteHighlights: true,
  websitePrice: true,
  websiteDiscountPercent: true,
  websitePublishedAt: true,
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

/** Validate an array of highlight strings. Returns the cleaned array or an error message. */
function parseHighlights(value: unknown): { highlights: string[]; error: null } | { highlights: null; error: string } {
  if (!Array.isArray(value)) return { highlights: null, error: "websiteHighlights must be an array of strings" };
  if (value.length > 10) return { highlights: null, error: "A maximum of 10 highlights is allowed" };
  const highlights: string[] = [];
  for (const h of value) {
    if (typeof h !== "string" || !h.trim()) {
      return { highlights: null, error: "Highlights cannot be empty" };
    }
    const trimmed = h.trim();
    if (trimmed.length > 120) return { highlights: null, error: "Each highlight must be at most 120 characters" };
    highlights.push(trimmed);
  }
  return { highlights, error: null };
}

// GET /api/website/motorcycles — website listings with filters (ADMIN, SERVICE)
// Query: search (brand/model/vin), status (PUBLISHED|UNPUBLISHED), featured=1
export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN", "SERVICE"]);
  if (isErr(auth)) return auth.error;
  try {
    const sp = req.nextUrl.searchParams;
    const search = sp.get("search")?.trim();
    const status = sp.get("status")?.trim();
    const featured = sp.get("featured") === "1";

    const AND: Record<string, unknown>[] = [];
    if (search) {
      AND.push({
        OR: [
          { brand: { contains: search } },
          { model: { contains: search } },
          { vin: { contains: search } },
        ],
      });
    }
    if (status === "PUBLISHED" || status === "UNPUBLISHED") AND.push({ websiteStatus: status });
    if (featured) AND.push({ websiteFeatured: true });

    const items = await db.motorcycle.findMany({
      where: AND.length > 0 ? { AND } : undefined,
      orderBy: [{ websiteFeatured: "desc" }, { createdAt: "desc" }],
      select: MOTORCYCLE_SELECT,
    });
    return NextResponse.json({ items });
  } catch (e) {
    return serverError(e);
  }
}

// PATCH /api/website/motorcycles — update website listing fields (ADMIN, SERVICE)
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
    if (!id) return badRequest("Motorcycle id is required");

    if (body.websiteFeatured !== undefined && !isAdmin) {
      return forbidden("Only administrators can feature motorcycles on the homepage");
    }

    const existing = await db.motorcycle.findUnique({ where: { id } });
    if (!existing) return notFound("Motorcycle not found");

    const data: Prisma.MotorcycleUncheckedUpdateInput = {};

    if (body.websiteStatus !== undefined) {
      if (body.websiteStatus !== "PUBLISHED" && body.websiteStatus !== "UNPUBLISHED") {
        return badRequest("websiteStatus must be PUBLISHED or UNPUBLISHED");
      }
      data.websiteStatus = body.websiteStatus;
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
    if (body.websiteHighlights !== undefined) {
      if (body.websiteHighlights === null) {
        data.websiteHighlights = JSON.stringify([]);
      } else {
        const parsed = parseHighlights(body.websiteHighlights);
        if (parsed.highlights === null) return badRequest(parsed.error);
        data.websiteHighlights = JSON.stringify(parsed.highlights);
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
    if (body.websiteDiscountPercent !== undefined) {
      const n = Number(body.websiteDiscountPercent);
      if (!isFinite(n) || n < 0 || n > 100) {
        return badRequest("websiteDiscountPercent must be between 0 and 100");
      }
      data.websiteDiscountPercent = n;
    }

    // Publish / unpublish bookkeeping: unpublishing also unfeatures the bike.
    if (data.websiteStatus === "PUBLISHED") {
      data.websitePublishedAt = new Date();
    } else if (data.websiteStatus === "UNPUBLISHED") {
      data.websitePublishedAt = null;
      data.websiteFeatured = false;
    }

    const motorcycle = await db.motorcycle.update({
      where: { id },
      data,
      select: MOTORCYCLE_SELECT,
    });
    return NextResponse.json({ motorcycle });
  } catch (e) {
    return serverError(e);
  }
}
