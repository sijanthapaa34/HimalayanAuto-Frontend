import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireAuth, isErr, badRequest, serverError } from "@/lib/server/auth";
import { nextNumber, notify } from "@/lib/server/utils";

function dayRange(date: string): { gte: Date; lt: Date } | null {
  const start = new Date(`${date}T00:00:00.000Z`);
  if (isNaN(start.getTime())) return null;
  const end = new Date(start.getTime() + 24 * 3600 * 1000);
  return { gte: start, lt: end };
}

const LIST_INCLUDE = {
  customer: { select: { id: true, name: true, phone: true } },
  motorcycle: { select: { id: true, brand: true, model: true, color: true, regNumber: true } },
  _count: { select: { parts: true } },
} satisfies Prisma.JobCardInclude;

// GET /api/jobcards — list with filters (all roles may read; sales sees job cards related to sales)
export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (isErr(auth)) return auth.error;
  try {
    const sp = req.nextUrl.searchParams;
    const search = sp.get("search")?.trim();
    const status = sp.get("status")?.trim();
    const technicianId = sp.get("technicianId")?.trim();
    const date = sp.get("date")?.trim();
    const generated = sp.get("generated")?.trim();

    const where: Prisma.JobCardWhereInput = {};
    if (search) {
      where.OR = [
        { number: { contains: search } },
        { bikeRegNumber: { contains: search } },
        { bikeChassis: { contains: search } },
        { customer: { is: { name: { contains: search } } } },
      ];
    }
    if (status) where.status = status;
    if (technicianId) where.technicianId = technicianId;
    if (date) {
      const range = dayRange(date);
      if (range) where.date = range;
    }
    if (generated === "1") where.generated = true;
    if (generated === "0") where.generated = false;

    const items = await db.jobCard.findMany({
      where,
      include: LIST_INCLUDE,
      orderBy: { date: "desc" },
    });
    return NextResponse.json({ items });
  } catch (e) {
    return serverError(e);
  }
}

// POST /api/jobcards — create a job card
export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN", "SERVICE"]);
  if (isErr(auth)) return auth.error;
  try {
    const body = await req.json();
    const {
      customerId,
      motorcycleId,
      bike,
      odometer,
      serviceType,
      complaints,
      technicianId,
      date,
      appointmentId,
      notes,
    } = body as {
      customerId?: string;
      motorcycleId?: string | null;
      bike?: {
        brand?: string;
        model?: string;
        color?: string;
        regNumber?: string;
        chassis?: string;
        engine?: string;
      };
      odometer?: number | string | null;
      serviceType?: string;
      complaints?: string[];
      technicianId?: string | null;
      date?: string;
      appointmentId?: string | null;
      notes?: string;
    };

    if (!customerId) return badRequest("Customer is required");
    const customer = await db.customer.findUnique({ where: { id: customerId } });
    if (!customer) return badRequest("Customer not found");

    // Validate linked appointment before anything else
    let appointment: { id: string; motorcycleId: string | null; serviceType: string; complaints: string | null } | null =
      null;
    if (appointmentId) {
      const appt = await db.serviceAppointment.findUnique({ where: { id: appointmentId } });
      if (!appt) return badRequest("Appointment not found");
      if (appointmentId && appt.jobCardId) return badRequest("Appointment already has a job card");
      appointment = appt;
    }

    // Resolve motorcycle — explicit param, else fall back to the appointment's bike
    let motoId: string | null = motorcycleId ?? null;
    if (!motoId && appointment?.motorcycleId) motoId = appointment.motorcycleId;

    let bikeData: {
      bikeBrand: string | null;
      bikeModel: string | null;
      bikeColor: string | null;
      bikeRegNumber: string | null;
      bikeChassis: string | null;
      bikeEngine: string | null;
    };
    if (motoId) {
      const moto = await db.motorcycle.findUnique({ where: { id: motoId } });
      if (!moto) return badRequest("Motorcycle not found");
      bikeData = {
        bikeBrand: moto.brand,
        bikeModel: moto.model,
        bikeColor: moto.color,
        bikeRegNumber: moto.regNumber,
        bikeChassis: moto.vin,
        bikeEngine: moto.engineNumber,
      };
    } else {
      bikeData = {
        bikeBrand: bike?.brand?.trim() || null,
        bikeModel: bike?.model?.trim() || null,
        bikeColor: bike?.color?.trim() || null,
        bikeRegNumber: bike?.regNumber?.trim() || null,
        bikeChassis: bike?.chassis?.trim() || null,
        bikeEngine: bike?.engine?.trim() || null,
      };
    }

    // Technician name resolution
    let technicianName: string | null = null;
    if (technicianId) {
      const tech = await db.user.findUnique({ where: { id: technicianId } });
      if (!tech) return badRequest("Technician not found");
      technicianName = tech.name;
    }

    // Complaints — from body, or fall back to the appointment's complaints
    let complaintList: string[] = Array.isArray(complaints)
      ? complaints.map((c) => String(c).trim()).filter(Boolean)
      : [];
    if (complaintList.length === 0 && appointment?.complaints) complaintList = [appointment.complaints];

    const odometerNum =
      odometer === undefined || odometer === null || odometer === ""
        ? null
        : Number(odometer);

    const number = await nextNumber("JC");
    const jobCard = await db.jobCard.create({
      data: {
        number,
        customerId,
        motorcycleId: motoId,
        ...bikeData,
        appointmentId: appointmentId ?? null,
        date: date ? new Date(date) : new Date(),
        odometer: odometerNum !== null && Number.isFinite(odometerNum) ? Math.trunc(odometerNum) : null,
        serviceType: serviceType || appointment?.serviceType || "GENERAL_SERVICE",
        technicianId: technicianId ?? null,
        technicianName,
        complaints: JSON.stringify(complaintList),
        notes: typeof notes === "string" && notes.trim() ? notes.trim() : null,
        status: "OPEN",
      },
    });

    if (appointmentId) {
      await db.serviceAppointment.update({
        where: { id: appointmentId },
        data: { status: "CONFIRMED", jobCardId: jobCard.id },
      });
    }

    await notify({
      type: "NEW_JOB_CARD",
      title: "New job card",
      message: `Job card ${number} created for ${customer.name}`,
      roles: ["ADMIN", "SERVICE"],
      refType: "JOBCARD",
      refId: jobCard.id,
    });

    const full = await db.jobCard.findUnique({ where: { id: jobCard.id }, include: LIST_INCLUDE });
    return NextResponse.json({ jobCard: full ?? jobCard });
  } catch (e) {
    return serverError(e);
  }
}
