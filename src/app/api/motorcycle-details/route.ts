import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth, isErr, badRequest, notFound, forbidden, serverError } from "@/lib/server/auth";

const MOTORCYCLE_STATUSES = [
  "IN_TRANSIT",
  "IN_STOCK",
  "RESERVED",
  "SOLD",
  "DELIVERED",
  "UNDER_INSPECTION",
  "UNAVAILABLE",
];

// GET /api/motorcycle-details?id= — full vehicle profile with history
export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (isErr(auth)) return auth.error;
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return badRequest("Missing id");
    const motorcycle = await db.motorcycle.findUnique({
      where: { id },
      include: { supplier: true },
    });
    if (!motorcycle) return notFound("Motorcycle not found");

    const ownerships = await db.vehicleOwnership.findMany({
      where: { motorcycleId: id },
      orderBy: { startDate: "desc" },
      include: { customer: true },
    });
    const jobCards = await db.jobCard.findMany({
      where: { motorcycleId: id },
      orderBy: { date: "desc" },
      include: { customer: true, parts: true },
    });
    const saleItems = await db.saleItem.findMany({
      where: { motorcycleId: id },
      include: {
        sale: { select: { id: true, number: true, date: true, status: true, paymentStatus: true } },
      },
      orderBy: { id: "asc" },
    });

    return NextResponse.json({ motorcycle, ownerships, jobCards, saleItems });
  } catch (e) {
    return serverError(e);
  }
}

// PATCH /api/motorcycle-details?id= — update fields
// ADMIN & SERVICE: all fields. SALES: status-only changes.
export async function PATCH(req: NextRequest) {
  const auth = await requireAuth(req);
  if (isErr(auth)) return auth.error;
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return badRequest("Missing id");
    const existing = await db.motorcycle.findUnique({ where: { id } });
    if (!existing) return notFound("Motorcycle not found");

    const body = await req.json();
    const isStatusOnly =
      Object.keys(body).length > 0 && Object.keys(body).every((k) => k === "status");

    if (auth.user.role === "SALES") {
      if (!isStatusOnly) return forbidden("Sales staff can only update motorcycle status");
    } else if (!["ADMIN", "SERVICE"].includes(auth.user.role)) {
      return forbidden();
    }

    const data: Record<string, unknown> = {};

    if (body.status !== undefined) {
      if (!MOTORCYCLE_STATUSES.includes(body.status)) {
        return badRequest(
          `Invalid status. Allowed: ${MOTORCYCLE_STATUSES.join(", ")}`
        );
      }
      data.status = body.status;
    }

    if (auth.user.role === "ADMIN" || auth.user.role === "SERVICE") {
      if (body.brand !== undefined) {
        const brand = String(body.brand).trim();
        if (!brand) return badRequest("Brand is required");
        data.brand = brand;
      }
      if (body.model !== undefined) {
        const model = String(body.model).trim();
        if (!model) return badRequest("Model is required");
        data.model = model;
      }
      if (body.year !== undefined) {
        const year = Number(body.year);
        if (!isFinite(year) || year < 1990 || year > 2100) return badRequest("Invalid year");
        data.year = Math.trunc(year);
      }
      if (body.color !== undefined) {
        const color = String(body.color).trim();
        if (!color) return badRequest("Color is required");
        data.color = color;
      }
      if (body.displacement !== undefined) {
        data.displacement = body.displacement ? Math.trunc(Number(body.displacement)) || null : null;
      }
      if (body.variant !== undefined) data.variant = body.variant?.trim() || null;
      if (body.vin !== undefined) {
        const vin = String(body.vin).trim();
        if (!vin) return badRequest("VIN/chassis is required");
        data.vin = vin;
      }
      if (body.engineNumber !== undefined) {
        const engine = String(body.engineNumber).trim();
        if (!engine) return badRequest("Engine number is required");
        data.engineNumber = engine;
      }
      if (body.regNumber !== undefined) data.regNumber = body.regNumber?.trim() || null;
      if (body.description !== undefined) data.description = body.description?.trim() || null;
      if (body.costPrice !== undefined) data.costPrice = Math.max(0, Number(body.costPrice) || 0);
      if (body.sellingPrice !== undefined) data.sellingPrice = Math.max(0, Number(body.sellingPrice) || 0);
      if (body.discount !== undefined) data.discount = Math.max(0, Number(body.discount) || 0);
      if (body.location !== undefined) data.location = body.location?.trim() || null;
      if (body.warranty !== undefined) data.warranty = body.warranty?.trim() || null;
      if (body.supplierId !== undefined) data.supplierId = body.supplierId || null;
      if (body.purchaseDate !== undefined) {
        data.purchaseDate = body.purchaseDate ? new Date(body.purchaseDate) : null;
      }
      if (body.notes !== undefined) data.notes = body.notes?.trim() || null;
      // ----- Website listing fields (managed from inventory & website views) -----
      if (body.websiteStatus !== undefined) {
        if (body.websiteStatus !== "PUBLISHED" && body.websiteStatus !== "UNPUBLISHED") {
          return badRequest("websiteStatus must be PUBLISHED or UNPUBLISHED");
        }
        data.websiteStatus = body.websiteStatus;
        data.websitePublishedAt = body.websiteStatus === "PUBLISHED" ? new Date() : null;
        if (body.websiteStatus === "UNPUBLISHED") data.websiteFeatured = false;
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
      if (body.websiteHighlights !== undefined) {
        const hs = Array.isArray(body.websiteHighlights)
          ? body.websiteHighlights.filter((x: unknown) => typeof x === "string" && x.trim()).slice(0, 10)
          : [];
        data.websiteHighlights = JSON.stringify(hs);
      }
      if (body.websitePrice !== undefined) {
        data.websitePrice =
          body.websitePrice === null || body.websitePrice === ""
            ? null
            : Math.max(0, Number(body.websitePrice) || 0);
      }
      if (body.websiteDiscountPercent !== undefined) {
        data.websiteDiscountPercent = Math.min(100, Math.max(0, Number(body.websiteDiscountPercent) || 0));
      }
    }

    // Auto-sync: a sold/delivered unit is never shown as available on the website.
    // Applies to any role that can change status (incl. SALES status-only updates).
    if (data.status === "SOLD" || data.status === "DELIVERED") {
      if (existing.websiteStatus === "PUBLISHED") {
        data.websiteStatus = "UNPUBLISHED";
        data.websitePublishedAt = null;
        data.websiteFeatured = false;
      }
    }

    try {
      const motorcycle = await db.motorcycle.update({ where: { id }, data });
      return NextResponse.json({ motorcycle });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      if (msg.includes("Unique constraint")) {
        return badRequest("VIN or Engine number already exists");
      }
      throw e;
    }
  } catch (e) {
    return serverError(e);
  }
}
