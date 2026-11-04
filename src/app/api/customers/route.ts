import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth, isErr, serverError } from "@/lib/server/auth";
import { nextNumber } from "@/lib/server/utils";

// GET /api/customers?search=&limit=  — list customers
export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (isErr(auth)) return auth.error;
  try {
    const search = req.nextUrl.searchParams.get("search")?.trim();
    const limit = Number(req.nextUrl.searchParams.get("limit") ?? 0);
    const where = search
      ? {
          OR: [
            { name: { contains: search } },
            { phone: { contains: search } },
            { email: { contains: search } },
          ],
        }
      : {};
    const customers = await db.customer.findMany({
      where,
      orderBy: { createdAt: "desc" },
      ...(limit > 0 ? { take: limit } : {}),
      include: {
        _count: { select: { sales: true, jobCards: true, motorcycles: true } },
      },
    });
    return NextResponse.json({ items: customers });
  } catch (e) {
    return serverError(e);
  }
}

// POST /api/customers — create customer
export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if (isErr(auth)) return auth.error;
  try {
    const body = await req.json();
    const { name, phone, email, address, province, district, municipality, ward, type, notes } = body;
    if (!name || !phone) {
      return NextResponse.json({ error: "Name and phone are required" }, { status: 400 });
    }
    const customer = await db.customer.create({
      data: { name, phone, email, address, province, district, municipality, ward, type: type ?? "INDIVIDUAL", notes },
    });
    return NextResponse.json({ customer });
  } catch (e) {
    return serverError(e);
  }
}
