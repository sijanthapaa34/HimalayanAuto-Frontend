import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth, isErr, badRequest, notFound, serverError } from "@/lib/server/auth";

// GET /api/suppliers — list suppliers with purchase counts (ADMIN, SERVICE)
export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN", "SERVICE"]);
  if (isErr(auth)) return auth.error;
  try {
    const search = req.nextUrl.searchParams.get("search")?.trim();
    const items = await db.supplier.findMany({
      where: search
        ? {
            OR: [
              { name: { contains: search } },
              { company: { contains: search } },
              { phone: { contains: search } },
              { contactPerson: { contains: search } },
            ],
          }
        : undefined,
      orderBy: { name: "asc" },
      include: { _count: { select: { purchases: true } } },
    });
    return NextResponse.json({ items });
  } catch (e) {
    return serverError(e);
  }
}

// POST /api/suppliers — create supplier (ADMIN, SERVICE)
export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN", "SERVICE"]);
  if (isErr(auth)) return auth.error;
  try {
    const body = await req.json();
    if (!body.name?.trim() || !body.phone?.trim()) {
      return badRequest("Name and phone are required");
    }
    const supplier = await db.supplier.create({
      data: {
        name: body.name.trim(),
        company: body.company?.trim() || null,
        contactPerson: body.contactPerson?.trim() || null,
        phone: body.phone.trim(),
        email: body.email?.trim() || null,
        address: body.address?.trim() || null,
        category: body.category?.trim() || null,
        notes: body.notes?.trim() || null,
        status: ["ACTIVE", "INACTIVE"].includes(body.status) ? body.status : "ACTIVE",
      },
    });
    return NextResponse.json({ supplier });
  } catch (e) {
    return serverError(e);
  }
}

// PATCH /api/suppliers?id= — update supplier (ADMIN, SERVICE)
export async function PATCH(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN", "SERVICE"]);
  if (isErr(auth)) return auth.error;
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return badRequest("Missing id");
    const existing = await db.supplier.findUnique({ where: { id } });
    if (!existing) return notFound("Supplier not found");

    const body = await req.json();
    const data: Record<string, unknown> = {};
    if (body.name !== undefined) {
      if (!String(body.name).trim()) return badRequest("Name is required");
      data.name = String(body.name).trim();
    }
    if (body.phone !== undefined) {
      if (!String(body.phone).trim()) return badRequest("Phone is required");
      data.phone = String(body.phone).trim();
    }
    if (body.company !== undefined) data.company = body.company?.trim() || null;
    if (body.contactPerson !== undefined) data.contactPerson = body.contactPerson?.trim() || null;
    if (body.email !== undefined) data.email = body.email?.trim() || null;
    if (body.address !== undefined) data.address = body.address?.trim() || null;
    if (body.category !== undefined) data.category = body.category?.trim() || null;
    if (body.notes !== undefined) data.notes = body.notes?.trim() || null;
    if (body.status !== undefined) {
      if (!["ACTIVE", "INACTIVE"].includes(body.status)) return badRequest("Invalid status");
      data.status = body.status;
    }

    const supplier = await db.supplier.update({ where: { id }, data });
    return NextResponse.json({ supplier });
  } catch (e) {
    return serverError(e);
  }
}
