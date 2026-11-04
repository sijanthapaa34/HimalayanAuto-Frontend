import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireAuth, isErr, badRequest, notFound, serverError } from "@/lib/server/auth";
import { nextNumber } from "@/lib/server/utils";

const APPOINTMENT_STATUSES = ["SCHEDULED", "CONFIRMED", "COMPLETED", "CANCELLED", "NO_SHOW"];

const APPT_INCLUDE = {
  customer: { select: { id: true, name: true, phone: true } },
  motorcycle: {
    select: { id: true, brand: true, model: true, year: true, color: true, regNumber: true, vin: true, engineNumber: true },
  },
} satisfies Prisma.ServiceAppointmentInclude;

function dayRange(date: string): { gte: Date; lt: Date } | null {
  const start = new Date(`${date}T00:00:00.000Z`);
  if (isNaN(start.getTime())) return null;
  const end = new Date(start.getTime() + 24 * 3600 * 1000);
  return { gte: start, lt: end };
}

// GET /api/appointments — list with filters (?id= for a single appointment)
export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN", "SERVICE"]);
  if (isErr(auth)) return auth.error;
  try {
    const sp = req.nextUrl.searchParams;
    const id = sp.get("id")?.trim();
    if (id) {
      const appointment = await db.serviceAppointment.findUnique({
        where: { id },
        include: APPT_INCLUDE,
      });
      if (!appointment) return notFound("Appointment not found");
      return NextResponse.json({ appointment });
    }

    const date = sp.get("date")?.trim();
    const from = sp.get("from")?.trim();
    const to = sp.get("to")?.trim();
    const status = sp.get("status")?.trim();
    const search = sp.get("search")?.trim();

    const where: Prisma.ServiceAppointmentWhereInput = {};
    if (date) {
      const range = dayRange(date);
      if (range) where.date = range;
    } else if (from || to) {
      where.date = {};
      if (from) {
        const f = new Date(`${from}T00:00:00.000Z`);
        if (!isNaN(f.getTime())) where.date.gte = f;
      }
      if (to) {
        const range = dayRange(to);
        if (range) where.date.lt = range.lt;
      }
    }
    if (status) where.status = status;
    if (search) {
      where.OR = [
        { number: { contains: search } },
        { bikeRegNumber: { contains: search } },
        { customer: { is: { OR: [{ name: { contains: search } }, { phone: { contains: search } }] } } },
      ];
    }

    const items = await db.serviceAppointment.findMany({
      where,
      include: APPT_INCLUDE,
      orderBy: { date: "asc" },
    });
    return NextResponse.json({ items });
  } catch (e) {
    return serverError(e);
  }
}

// POST /api/appointments — schedule a service appointment
export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN", "SERVICE"]);
  if (isErr(auth)) return auth.error;
  try {
    const body = await req.json();
    const {
      customerId,
      motorcycleId,
      bikeRegNumber,
      bikeBrand,
      bikeModel,
      date,
      timeSlot,
      serviceType,
      complaints,
      notes,
    } = body as {
      customerId?: string;
      motorcycleId?: string | null;
      bikeRegNumber?: string;
      bikeBrand?: string;
      bikeModel?: string;
      date?: string;
      timeSlot?: string;
      serviceType?: string;
      complaints?: string;
      notes?: string;
    };

    if (!customerId) return badRequest("Customer is required");
    const customer = await db.customer.findUnique({ where: { id: customerId } });
    if (!customer) return badRequest("Customer not found");
    if (!date) return badRequest("Date is required");
    const parsedDate = new Date(date);
    if (isNaN(parsedDate.getTime())) return badRequest("Invalid date");

    const number = await nextNumber("APPT");
    const appointment = await db.serviceAppointment.create({
      data: {
        number,
        customerId,
        motorcycleId: motorcycleId ?? null,
        bikeRegNumber: bikeRegNumber?.trim() || null,
        bikeBrand: bikeBrand?.trim() || null,
        bikeModel: bikeModel?.trim() || null,
        date: parsedDate,
        timeSlot: timeSlot?.trim() || null,
        serviceType: serviceType || "GENERAL_SERVICE",
        complaints: complaints?.trim() || null,
        notes: notes?.trim() || null,
        status: "SCHEDULED",
      },
    });
    return NextResponse.json({ appointment });
  } catch (e) {
    return serverError(e);
  }
}

// PATCH /api/appointments?id= — update status / editable fields
export async function PATCH(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN", "SERVICE"]);
  if (isErr(auth)) return auth.error;
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return badRequest("id is required");
    const body = await req.json();
    const existing = await db.serviceAppointment.findUnique({ where: { id } });
    if (!existing) return notFound("Appointment not found");

    const data: Prisma.ServiceAppointmentUncheckedUpdateInput = {};
    if (typeof body.status === "string") {
      if (!APPOINTMENT_STATUSES.includes(body.status)) return badRequest("Invalid appointment status");
      data.status = body.status;
    }
    if (body.date !== undefined && body.date !== null && body.date !== "") {
      const d = new Date(String(body.date));
      if (isNaN(d.getTime())) return badRequest("Invalid date");
      data.date = d;
    }
    if (body.timeSlot !== undefined) data.timeSlot = body.timeSlot ? String(body.timeSlot).trim() : null;
    if (typeof body.serviceType === "string") data.serviceType = body.serviceType;
    if (body.complaints !== undefined) data.complaints = body.complaints ? String(body.complaints).trim() : null;
    if (body.notes !== undefined) data.notes = body.notes ? String(body.notes).trim() : null;
    if (body.bikeRegNumber !== undefined) data.bikeRegNumber = body.bikeRegNumber ? String(body.bikeRegNumber).trim() : null;
    if (body.bikeBrand !== undefined) data.bikeBrand = body.bikeBrand ? String(body.bikeBrand).trim() : null;
    if (body.bikeModel !== undefined) data.bikeModel = body.bikeModel ? String(body.bikeModel).trim() : null;
    if (body.motorcycleId !== undefined) data.motorcycleId = body.motorcycleId || null;

    const appointment = await db.serviceAppointment.update({
      where: { id },
      data,
      include: APPT_INCLUDE,
    });
    return NextResponse.json({ appointment });
  } catch (e) {
    return serverError(e);
  }
}
