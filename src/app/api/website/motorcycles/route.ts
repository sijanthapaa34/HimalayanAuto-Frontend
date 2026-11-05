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
  websiteHeroImage: true,
  websiteTagline: true,
  websiteOverview: true,
  websiteDesignGallery: true,
  websiteEngineSpecs: true,
  websiteFeatures: true,
  websiteLifestyleImages: true,
  websiteColors: true,
  websiteTechSpecs: true,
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

/** Clean a single text field. Returns the trimmed string or null. */
function parseText(value: unknown, maxLen: number, label: string): { text: string | null; error: string | null } {
  if (value === null) return { text: null, error: null };
  if (typeof value !== "string") return { text: null, error: `${label} must be text` };
  const trimmed = value.trim();
  if (trimmed.length > maxLen) return { text: null, error: `${label} must be at most ${maxLen} characters` };
  return { text: trimmed || null, error: null };
}

interface EngineSpecRow { label: string; value: string }
interface FeatureRow { title: string; description: string }
interface ColorRow { name: string; hex: string; image?: string }
interface TechSpecRow { group: string; label: string; value: string }

function isRecord(x: unknown): x is Record<string, unknown> {
  return !!x && typeof x === "object" && !Array.isArray(x);
}

/** Validate {label, value} rows (engine & performance specs). */
function parseSpecRows(value: unknown, max: number, label: string): { rows: EngineSpecRow[]; error: string | null } {
  if (!Array.isArray(value)) return { rows: [], error: `${label} must be an array` };
  if (value.length > max) return { rows: [], error: `A maximum of ${max} ${label} rows is allowed` };
  const rows: EngineSpecRow[] = [];
  for (const item of value) {
    if (!isRecord(item) || typeof item.label !== "string" || typeof item.value !== "string") {
      return { rows: [], error: `Each ${label} row needs a label and a value` };
    }
    const l = item.label.trim();
    const v = item.value.trim();
    if (!l || !v) return { rows: [], error: `${label} rows cannot be empty` };
    if (l.length > 60 || v.length > 120) return { rows: [], error: `${label} rows are too long` };
    rows.push({ label: l, value: v });
  }
  return { rows, error: null };
}

/** Validate {title, description} feature cards. */
function parseFeatureRows(value: unknown): { rows: FeatureRow[]; error: string | null } {
  if (!Array.isArray(value)) return { rows: [], error: "websiteFeatures must be an array" };
  if (value.length > 12) return { rows: [], error: "A maximum of 12 features is allowed" };
  const rows: FeatureRow[] = [];
  for (const item of value) {
    if (!isRecord(item) || typeof item.title !== "string" || typeof item.description !== "string") {
      return { rows: [], error: "Each feature needs a title and a description" };
    }
    const t = item.title.trim();
    const d = item.description.trim();
    if (!t || !d) return { rows: [], error: "Feature titles and descriptions cannot be empty" };
    if (t.length > 80 || d.length > 300) return { rows: [], error: "Feature text is too long (title ≤ 80, description ≤ 300)" };
    rows.push({ title: t, description: d });
  }
  return { rows, error: null };
}

/** Validate {name, hex, image?} color options. */
function parseColorRows(value: unknown): { rows: ColorRow[]; error: string | null } {
  if (!Array.isArray(value)) return { rows: [], error: "websiteColors must be an array" };
  if (value.length > 10) return { rows: [], error: "A maximum of 10 colors is allowed" };
  const rows: ColorRow[] = [];
  for (const item of value) {
    if (!isRecord(item) || typeof item.name !== "string" || typeof item.hex !== "string") {
      return { rows: [], error: "Each color needs a name and a hex value" };
    }
    const name = item.name.trim();
    const hex = item.hex.trim();
    if (!name || !hex) return { rows: [], error: "Color names and hex values cannot be empty" };
    if (name.length > 40) return { rows: [], error: "Color names must be at most 40 characters" };
    if (!/^#[0-9a-fA-F]{3,8}$/.test(hex)) return { rows: [], error: `"${hex}" is not a valid hex color (use #RRGGBB)` };
    let image: string | undefined;
    if (item.image != null) {
      if (typeof item.image !== "string" || !item.image.trim()) return { rows: [], error: "Color image must be a URL" };
      const trimmed = item.image.trim();
      if (trimmed.length > 500) return { rows: [], error: "Color image URL must be at most 500 characters" };
      image = trimmed;
    }
    rows.push(image ? { name, hex, image } : { name, hex });
  }
  return { rows, error: null };
}

/** Validate {group, label, value} technical spec rows. */
function parseTechSpecRows(value: unknown): { rows: TechSpecRow[]; error: string | null } {
  if (!Array.isArray(value)) return { rows: [], error: "websiteTechSpecs must be an array" };
  if (value.length > 40) return { rows: [], error: "A maximum of 40 technical spec rows is allowed" };
  const rows: TechSpecRow[] = [];
  for (const item of value) {
    if (
      !isRecord(item) ||
      typeof item.group !== "string" ||
      typeof item.label !== "string" ||
      typeof item.value !== "string"
    ) {
      return { rows: [], error: "Each technical spec row needs a group, label and value" };
    }
    const g = item.group.trim();
    const l = item.label.trim();
    const v = item.value.trim();
    if (!g || !l || !v) return { rows: [], error: "Technical spec rows cannot be empty" };
    if (g.length > 40 || l.length > 60 || v.length > 120) return { rows: [], error: "Technical spec rows are too long" };
    rows.push({ group: g, label: l, value: v });
  }
  return { rows, error: null };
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

    // ----- Website detail page sections -----
    if (body.websiteHeroImage !== undefined) {
      const parsed = parseText(body.websiteHeroImage, 500, "websiteHeroImage");
      if (parsed.error) return badRequest(parsed.error);
      data.websiteHeroImage = parsed.text;
    }
    if (body.websiteTagline !== undefined) {
      const parsed = parseText(body.websiteTagline, 200, "websiteTagline");
      if (parsed.error) return badRequest(parsed.error);
      data.websiteTagline = parsed.text;
    }
    if (body.websiteOverview !== undefined) {
      const parsed = parseText(body.websiteOverview, 4000, "websiteOverview");
      if (parsed.error) return badRequest(parsed.error);
      data.websiteOverview = parsed.text;
    }
    if (body.websiteDesignGallery !== undefined) {
      const parsed = parseImages(body.websiteDesignGallery);
      if (parsed.images === null) return badRequest(parsed.error.replace("websiteImages", "websiteDesignGallery"));
      data.websiteDesignGallery = JSON.stringify(parsed.images);
    }
    if (body.websiteEngineSpecs !== undefined) {
      const parsed = parseSpecRows(body.websiteEngineSpecs, 16, "engine spec");
      if (parsed.error) return badRequest(parsed.error);
      data.websiteEngineSpecs = JSON.stringify(parsed.rows);
    }
    if (body.websiteFeatures !== undefined) {
      const parsed = parseFeatureRows(body.websiteFeatures);
      if (parsed.error) return badRequest(parsed.error);
      data.websiteFeatures = JSON.stringify(parsed.rows);
    }
    if (body.websiteLifestyleImages !== undefined) {
      const parsed = parseImages(body.websiteLifestyleImages);
      if (parsed.images === null) return badRequest(parsed.error.replace("websiteImages", "websiteLifestyleImages"));
      data.websiteLifestyleImages = JSON.stringify(parsed.images);
    }
    if (body.websiteColors !== undefined) {
      const parsed = parseColorRows(body.websiteColors);
      if (parsed.error) return badRequest(parsed.error);
      data.websiteColors = JSON.stringify(parsed.rows);
    }
    if (body.websiteTechSpecs !== undefined) {
      const parsed = parseTechSpecRows(body.websiteTechSpecs);
      if (parsed.error) return badRequest(parsed.error);
      data.websiteTechSpecs = JSON.stringify(parsed.rows);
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
