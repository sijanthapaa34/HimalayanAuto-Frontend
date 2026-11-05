import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireAuth, isErr, badRequest, notFound, serverError } from "@/lib/server/auth";

/** Validate an optional text field. Returns the trimmed value or an error message. */
function checkText(
  value: unknown,
  label: string,
  max: number,
  required = false
): { value: string; error: null } | { value: null; error: string } {
  if (value === undefined || value === null) {
    return required ? { value: null, error: `${label} is required` } : { value: "", error: null };
  }
  if (typeof value !== "string") return { value: null, error: `${label} must be text` };
  const trimmed = value.trim();
  if (required && !trimmed) return { value: null, error: `${label} is required` };
  if (trimmed.length > max) return { value: null, error: `${label} must be at most ${max} characters` };
  return { value: trimmed, error: null };
}

/** Validate sortOrder — non-negative integer, defaults to 0 when not provided. */
function checkSortOrder(value: unknown): { value: number; error: null } | { value: null; error: string } {
  if (value === undefined || value === null || value === "") return { value: 0, error: null };
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0) {
    return { value: null, error: "Sort order must be a non-negative integer" };
  }
  return { value: n, error: null };
}

// GET /api/website/banners — list homepage banners (ADMIN)
export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN"]);
  if (isErr(auth)) return auth.error;
  try {
    const items = await db.websiteBanner.findMany({
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });
    return NextResponse.json({ items });
  } catch (e) {
    return serverError(e);
  }
}

// POST /api/website/banners — create a banner (ADMIN)
export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN"]);
  if (isErr(auth)) return auth.error;
  try {
    const body = await req.json();
    const title = checkText(body.title, "Title", 120, true);
    if (title.value === null) return badRequest(title.error);
    const subtitle = checkText(body.subtitle, "Subtitle", 240);
    if (subtitle.value === null) return badRequest(subtitle.error);
    const imageUrl = checkText(body.imageUrl, "Image URL", 500);
    if (imageUrl.value === null) return badRequest(imageUrl.error);
    const ctaLabel = checkText(body.ctaLabel, "CTA label", 40);
    if (ctaLabel.value === null) return badRequest(ctaLabel.error);
    const ctaView = checkText(body.ctaView, "CTA view", 120);
    if (ctaView.value === null) return badRequest(ctaView.error);
    const sortOrder = checkSortOrder(body.sortOrder);
    if (sortOrder.value === null) return badRequest(sortOrder.error);
    const active = body.active === undefined ? true : body.active;
    if (typeof active !== "boolean") return badRequest("active must be true or false");

    const banner = await db.websiteBanner.create({
      data: {
        title: title.value,
        subtitle: subtitle.value || null,
        imageUrl: imageUrl.value || null,
        ctaLabel: ctaLabel.value || null,
        ctaView: ctaView.value || null,
        sortOrder: sortOrder.value,
        active,
      },
    });
    return NextResponse.json({ banner });
  } catch (e) {
    return serverError(e);
  }
}

// PATCH /api/website/banners — update a banner (body: { id, ...fields }) (ADMIN)
export async function PATCH(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN"]);
  if (isErr(auth)) return auth.error;
  try {
    const body = await req.json();
    const id = typeof body.id === "string" ? body.id.trim() : "";
    if (!id) return badRequest("Banner id is required");
    const existing = await db.websiteBanner.findUnique({ where: { id } });
    if (!existing) return notFound("Banner not found");

    const data: Prisma.WebsiteBannerUncheckedUpdateInput = {};
    if (body.title !== undefined) {
      const title = checkText(body.title, "Title", 120, true);
      if (title.value === null) return badRequest(title.error);
      data.title = title.value;
    }
    if (body.subtitle !== undefined) {
      const subtitle = checkText(body.subtitle, "Subtitle", 240);
      if (subtitle.value === null) return badRequest(subtitle.error);
      data.subtitle = subtitle.value || null;
    }
    if (body.imageUrl !== undefined) {
      const imageUrl = checkText(body.imageUrl, "Image URL", 500);
      if (imageUrl.value === null) return badRequest(imageUrl.error);
      data.imageUrl = imageUrl.value || null;
    }
    if (body.ctaLabel !== undefined) {
      const ctaLabel = checkText(body.ctaLabel, "CTA label", 40);
      if (ctaLabel.value === null) return badRequest(ctaLabel.error);
      data.ctaLabel = ctaLabel.value || null;
    }
    if (body.ctaView !== undefined) {
      const ctaView = checkText(body.ctaView, "CTA view", 120);
      if (ctaView.value === null) return badRequest(ctaView.error);
      data.ctaView = ctaView.value || null;
    }
    if (body.sortOrder !== undefined) {
      const sortOrder = checkSortOrder(body.sortOrder);
      if (sortOrder.value === null) return badRequest(sortOrder.error);
      data.sortOrder = sortOrder.value;
    }
    if (body.active !== undefined) {
      if (typeof body.active !== "boolean") return badRequest("active must be true or false");
      data.active = body.active;
    }

    const banner = await db.websiteBanner.update({ where: { id }, data });
    return NextResponse.json({ banner });
  } catch (e) {
    return serverError(e);
  }
}

// DELETE /api/website/banners?id= — delete a banner (ADMIN)
export async function DELETE(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN"]);
  if (isErr(auth)) return auth.error;
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return badRequest("Missing id");
    const existing = await db.websiteBanner.findUnique({ where: { id } });
    if (!existing) return notFound("Banner not found");
    await db.websiteBanner.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return serverError(e);
  }
}
