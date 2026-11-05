import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth, isErr, badRequest, serverError } from "@/lib/server/auth";

// GET /api/motorcycles — list individual motorcycle units (all roles; clients hide cost by role)
// Query: search (brand/model/vin/engineNumber/regNumber), status, brand
export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (isErr(auth)) return auth.error;
  try {
    const sp = req.nextUrl.searchParams;
    const search = sp.get("search")?.trim();
    const status = sp.get("status")?.trim();
    const brand = sp.get("brand")?.trim();

    const AND: Record<string, unknown>[] = [];
    if (search) {
      AND.push({
        OR: [
          { brand: { contains: search } },
          { model: { contains: search } },
          { vin: { contains: search } },
          { engineNumber: { contains: search } },
          { regNumber: { contains: search } },
        ],
      });
    }
    if (status) AND.push({ status });
    if (brand) AND.push({ brand });

    const items = await db.motorcycle.findMany({
      where: AND.length > 0 ? { AND } : undefined,
      orderBy: { createdAt: "desc" },
      include: { supplier: { select: { id: true, name: true } } },
    });
    return NextResponse.json({ items });
  } catch (e) {
    return serverError(e);
  }
}

// POST /api/motorcycles — create an individual unit (ADMIN, SERVICE)
export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN", "SERVICE"]);
  if (isErr(auth)) return auth.error;
  try {
    const body = await req.json();
    const required = ["brand", "model", "color", "vin", "engineNumber"] as const;
    for (const f of required) {
      if (!body[f] || !String(body[f]).trim()) {
        return badRequest(`${f === "vin" ? "VIN/chassis" : f === "engineNumber" ? "Engine number" : f.charAt(0).toUpperCase() + f.slice(1)} is required`);
      }
    }
    const year = Number(body.year);
    if (!isFinite(year) || year < 1990 || year > 2100) return badRequest("A valid year is required");

    const num = (v: unknown) => {
      const n = Number(v);
      return isFinite(n) ? n : 0;
    };

    // ----- Website listing fields (optional, set from the inventory form) -----
    const cleanImages: string[] = Array.isArray(body.websiteImages)
      ? body.websiteImages.filter((x: unknown) => typeof x === "string" && x.trim()).slice(0, 8)
      : [];
    const cleanHighlights: string[] = Array.isArray(body.websiteHighlights)
      ? body.websiteHighlights.filter((x: unknown) => typeof x === "string" && x.trim()).slice(0, 10)
      : [];
    const status = ["IN_TRANSIT", "IN_STOCK", "RESERVED", "SOLD", "DELIVERED", "UNDER_INSPECTION", "UNAVAILABLE"].includes(body.status)
      ? body.status
      : "IN_STOCK";
    // Auto-rule: sold/delivered units can never go live; otherwise honor the requested state.
    const wantsPublish = body.websiteStatus === "PUBLISHED";
    const canPublish = wantsPublish && status !== "SOLD" && status !== "DELIVERED";
    const discountPct = Math.min(100, Math.max(0, num(body.websiteDiscountPercent)));

    let motorcycle;
    try {
      motorcycle = await db.motorcycle.create({
        data: {
          brand: String(body.brand).trim(),
          model: String(body.model).trim(),
          year: Math.trunc(year),
          displacement: body.displacement ? Math.trunc(Number(body.displacement)) || null : null,
          color: String(body.color).trim(),
          variant: body.variant?.trim() || null,
          vin: String(body.vin).trim(),
          engineNumber: String(body.engineNumber).trim(),
          regNumber: body.regNumber?.trim() || null,
          description: body.description?.trim() || null,
          costPrice: num(body.costPrice),
          sellingPrice: num(body.sellingPrice),
          discount: Math.max(0, num(body.discount)),
          status,
          location: body.location?.trim() || null,
          warranty: body.warranty?.trim() || null,
          supplierId: body.supplierId || null,
          purchaseDate: body.purchaseDate ? new Date(body.purchaseDate) : null,
          notes: body.notes?.trim() || null,
          websiteStatus: canPublish ? "PUBLISHED" : "UNPUBLISHED",
          websitePublishedAt: canPublish ? new Date() : null,
          websiteDescription: body.websiteDescription?.trim() || null,
          websiteImages: JSON.stringify(cleanImages),
          websiteHighlights: JSON.stringify(cleanHighlights),
          websiteDiscountPercent: discountPct,
        },
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      if (msg.includes("Unique constraint")) {
        return badRequest("VIN or Engine number already exists");
      }
      throw e;
    }

    return NextResponse.json({ motorcycle });
  } catch (e) {
    return serverError(e);
  }
}
