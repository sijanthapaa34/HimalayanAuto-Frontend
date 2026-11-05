import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireAuth, isErr, badRequest, notFound, serverError } from "@/lib/server/auth";

const SECTION_PAGES = ["HOME", "ABOUT", "CONTACT", "SERVICES"] as const;
const KEY_PATTERN = /^[a-z0-9_-]{2,60}$/;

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

/** Validate page against the known section pages. */
function checkPage(value: unknown): { value: string; error: null } | { value: null; error: string } {
  if (typeof value !== "string" || !SECTION_PAGES.includes(value as (typeof SECTION_PAGES)[number])) {
    return { value: null, error: "Page must be one of HOME, ABOUT, CONTACT, SERVICES" };
  }
  return { value, error: null };
}

// GET /api/website/sections — list page sections (ADMIN)
// Query: page (HOME|ABOUT|CONTACT|SERVICES)
export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN"]);
  if (isErr(auth)) return auth.error;
  try {
    const page = req.nextUrl.searchParams.get("page")?.trim();
    const items = await db.websiteSection.findMany({
      where: page && (SECTION_PAGES as readonly string[]).includes(page) ? { page } : undefined,
      orderBy: [{ page: "asc" }, { sortOrder: "asc" }],
    });
    return NextResponse.json({ items });
  } catch (e) {
    return serverError(e);
  }
}

// POST /api/website/sections — create a page section (ADMIN)
export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN"]);
  if (isErr(auth)) return auth.error;
  try {
    const body = await req.json();
    const key = checkText(body.key, "Key", 60, true);
    if (key.value === null) return badRequest(key.error);
    if (!KEY_PATTERN.test(key.value)) {
      return badRequest("Key must be 2-60 characters: lowercase letters, numbers, hyphens or underscores");
    }
    const page = checkPage(body.page);
    if (page.value === null) return badRequest(page.error);
    const title = checkText(body.title, "Title", 120, true);
    if (title.value === null) return badRequest(title.error);
    const sectionBody = checkText(body.body, "Body", 5000);
    if (sectionBody.value === null) return badRequest(sectionBody.error);
    const imageUrl = checkText(body.imageUrl, "Image URL", 500);
    if (imageUrl.value === null) return badRequest(imageUrl.error);
    const ctaLabel = checkText(body.ctaLabel, "CTA label", 40);
    if (ctaLabel.value === null) return badRequest(ctaLabel.error);
    const ctaView = checkText(body.ctaView, "CTA view", 120);
    if (ctaView.value === null) return badRequest(ctaView.error);
    const sortOrder = checkSortOrder(body.sortOrder);
    if (sortOrder.value === null) return badRequest(sortOrder.error);
    const published = body.published === undefined ? true : body.published;
    if (typeof published !== "boolean") return badRequest("published must be true or false");

    let section;
    try {
      section = await db.websiteSection.create({
        data: {
          key: key.value,
          page: page.value,
          title: title.value,
          body: sectionBody.value || null,
          imageUrl: imageUrl.value || null,
          ctaLabel: ctaLabel.value || null,
          ctaView: ctaView.value || null,
          sortOrder: sortOrder.value,
          published,
          updatedBy: auth.user.name,
        },
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      if (msg.includes("Unique constraint")) {
        return badRequest("A section with this key already exists");
      }
      throw e;
    }
    return NextResponse.json({ section });
  } catch (e) {
    return serverError(e);
  }
}

// PATCH /api/website/sections — update a section (body: { id, ...fields except key }) (ADMIN)
export async function PATCH(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN"]);
  if (isErr(auth)) return auth.error;
  try {
    const body = await req.json();
    const id = typeof body.id === "string" ? body.id.trim() : "";
    if (!id) return badRequest("Section id is required");
    const existing = await db.websiteSection.findUnique({ where: { id } });
    if (!existing) return notFound("Section not found");

    // key is immutable — it is intentionally not updatable here.
    const data: Prisma.WebsiteSectionUncheckedUpdateInput = {};
    if (body.page !== undefined) {
      const page = checkPage(body.page);
      if (page.value === null) return badRequest(page.error);
      data.page = page.value;
    }
    if (body.title !== undefined) {
      const title = checkText(body.title, "Title", 120, true);
      if (title.value === null) return badRequest(title.error);
      data.title = title.value;
    }
    if (body.body !== undefined) {
      const sectionBody = checkText(body.body, "Body", 5000);
      if (sectionBody.value === null) return badRequest(sectionBody.error);
      data.body = sectionBody.value || null;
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
    if (body.published !== undefined) {
      if (typeof body.published !== "boolean") return badRequest("published must be true or false");
      data.published = body.published;
    }
    data.updatedBy = auth.user.name;

    const section = await db.websiteSection.update({ where: { id }, data });
    return NextResponse.json({ section });
  } catch (e) {
    return serverError(e);
  }
}

// DELETE /api/website/sections?id= — delete a section (ADMIN)
export async function DELETE(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN"]);
  if (isErr(auth)) return auth.error;
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return badRequest("Missing id");
    const existing = await db.websiteSection.findUnique({ where: { id } });
    if (!existing) return notFound("Section not found");
    await db.websiteSection.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return serverError(e);
  }
}
