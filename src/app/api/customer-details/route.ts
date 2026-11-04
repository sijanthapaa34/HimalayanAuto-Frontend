import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth, isErr, serverError, notFound } from "@/lib/server/auth";

// GET /api/customer-details?id=xxx — full customer profile with sales, job cards, motorcycles
export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (isErr(auth)) return auth.error;
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return notFound("Customer id required");
    const customer = await db.customer.findUnique({
      where: { id },
      include: {
        motorcycles: {
          include: { motorcycle: true },
          orderBy: { startDate: "desc" },
        },
        sales: {
          orderBy: { date: "desc" },
          include: { items: true, payments: true },
        },
        jobCards: {
          orderBy: { date: "desc" },
          include: { parts: true },
        },
        appointments: {
          orderBy: { date: "desc" },
          take: 10,
        },
      },
    });
    if (!customer) return notFound("Customer not found");
    return NextResponse.json({ customer });
  } catch (e) {
    return serverError(e);
  }
}

// PATCH /api/customer-details?id=xxx — update customer
export async function PATCH(req: NextRequest) {
  const auth = await requireAuth(req);
  if (isErr(auth)) return auth.error;
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return notFound("Customer id required");
    const body = await req.json();
    const { name, phone, email, address, province, district, municipality, ward, type, notes } = body;
    const customer = await db.customer.update({
      where: { id },
      data: { name, phone, email, address, province, district, municipality, ward, type, notes },
    });
    return NextResponse.json({ customer });
  } catch (e) {
    return serverError(e);
  }
}
