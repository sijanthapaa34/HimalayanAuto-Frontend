import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireAuth, isErr, badRequest, notFound, serverError } from "@/lib/server/auth";

const INQUIRY_STATUSES = ["NEW", "CONTACTED", "TEST_SCHEDULED", "CONVERTED", "CLOSED"];

const INQUIRY_INCLUDE = {
  motorcycle: { select: { id: true, brand: true, model: true, color: true, year: true } },
  product: { select: { id: true, name: true, sku: true } },
};

// GET /api/website/inquiries — website inquiries with filters + global status counts (ADMIN, SERVICE)
// Query: status, type, search (name/phone/number)
export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN", "SERVICE"]);
  if (isErr(auth)) return auth.error;
  try {
    const sp = req.nextUrl.searchParams;
    const status = sp.get("status")?.trim();
    const type = sp.get("type")?.trim();
    const search = sp.get("search")?.trim();

    const AND: Record<string, unknown>[] = [];
    if (status) AND.push({ status });
    if (type) AND.push({ type });
    if (search) {
      AND.push({
        OR: [
          { name: { contains: search } },
          { phone: { contains: search } },
          { number: { contains: search } },
        ],
      });
    }

    const [items, grouped] = await Promise.all([
      db.websiteInquiry.findMany({
        where: AND.length > 0 ? { AND } : undefined,
        orderBy: { createdAt: "desc" },
        take: 200,
        include: INQUIRY_INCLUDE,
      }),
      db.websiteInquiry.groupBy({ by: ["status"], _count: { _all: true } }),
    ]);

    // Counts are global (ignore the filters above).
    const counts = { NEW: 0, CONTACTED: 0, TEST_SCHEDULED: 0, CONVERTED: 0, CLOSED: 0, total: 0 };
    for (const g of grouped) {
      if (g.status in counts) {
        counts[g.status as keyof typeof counts] = g._count._all;
      }
      counts.total += g._count._all;
    }

    return NextResponse.json({ items, counts });
  } catch (e) {
    return serverError(e);
  }
}

// PATCH /api/website/inquiries — update status / internal notes (ADMIN, SERVICE)
export async function PATCH(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN", "SERVICE"]);
  if (isErr(auth)) return auth.error;
  try {
    const body = await req.json();
    const id = typeof body.id === "string" ? body.id.trim() : "";
    if (!id) return badRequest("Inquiry id is required");

    const existing = await db.websiteInquiry.findUnique({ where: { id } });
    if (!existing) return notFound("Inquiry not found");

    const data: Prisma.WebsiteInquiryUncheckedUpdateInput = {};
    if (body.status !== undefined) {
      if (!INQUIRY_STATUSES.includes(body.status)) {
        return badRequest("Invalid status");
      }
      data.status = body.status;
    }
    if (body.internalNotes !== undefined) {
      if (body.internalNotes === null) {
        data.internalNotes = null;
      } else {
        if (typeof body.internalNotes !== "string") {
          return badRequest("internalNotes must be text");
        }
        const notes = body.internalNotes.trim();
        if (notes.length > 2000) return badRequest("internalNotes must be at most 2000 characters");
        data.internalNotes = notes || null;
      }
    }
    if (body.handledBy !== undefined) {
      if (body.handledBy === null) {
        data.handledBy = null;
      } else {
        if (typeof body.handledBy !== "string") return badRequest("handledBy must be text");
        data.handledBy = body.handledBy.trim() || null;
      }
    }
    // Changing status without an explicit handler claims the inquiry.
    if (body.status !== undefined && body.handledBy === undefined) {
      data.handledBy = auth.user.name;
    }

    const inquiry = await db.websiteInquiry.update({
      where: { id },
      data,
      include: INQUIRY_INCLUDE,
    });
    return NextResponse.json({ inquiry });
  } catch (e) {
    return serverError(e);
  }
}

// DELETE /api/website/inquiries?id= — delete an inquiry (ADMIN)
export async function DELETE(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN"]);
  if (isErr(auth)) return auth.error;
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return badRequest("Missing id");
    const existing = await db.websiteInquiry.findUnique({ where: { id } });
    if (!existing) return notFound("Inquiry not found");
    await db.websiteInquiry.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return serverError(e);
  }
}
