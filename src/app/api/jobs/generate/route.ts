import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth, isErr, serverError } from "@/lib/server/auth";
import { getSetting, nextNumber, notify } from "@/lib/server/utils";

const KTM_OFFSET_MIN = 5 * 60 + 45; // Asia/Kathmandu = UTC+5:45 (server runs in UTC)

/** Today's date (YYYY-MM-DD) in Kathmandu local time. */
function todayKtm(): string {
  return new Date(Date.now() + KTM_OFFSET_MIN * 60000).toISOString().slice(0, 10);
}

/** End of the Kathmandu day expressed as a UTC instant. */
function endOfTodayKtmUtc(): Date {
  const startUtcMs = Date.parse(`${todayKtm()}T00:00:00.000Z`);
  return new Date(startUtcMs + 24 * 3600 * 1000 - KTM_OFFSET_MIN * 60000);
}

function parseHhMm(value: string): { hours: number; minutes: number } {
  const [h, m] = value.split(":");
  const hours = parseInt(h, 10);
  const minutes = parseInt(m ?? "0", 10);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes) || hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    return { hours: 10, minutes: 0 }; // sensible fallback
  }
  return { hours, minutes };
}

/**
 * POST /api/jobs/generate — daily job card generation from appointments.
 * body: { mode: "auto" | "manual" }
 *
 * auto: honours settings jobcard_gen_enabled / jobcard_gen_time (Asia/Kathmandu)
 *       and the jobcard_gen_last_date guard; manual always runs.
 */
export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN", "SERVICE"]);
  if (isErr(auth)) return auth.error;
  try {
    const body = (await req.json().catch(() => ({}))) as { mode?: string };
    const mode = body.mode === "manual" ? "manual" : "auto";
    const today = todayKtm();

    if (mode === "auto") {
      const enabled = (await getSetting("jobcard_gen_enabled", "true")) === "true";
      if (!enabled) return NextResponse.json({ created: 0, skipped: "disabled" });

      const timeStr = await getSetting("jobcard_gen_time", "10:00");
      const { hours, minutes } = parseHhMm(timeStr);
      const ktmNow = new Date(Date.now() + KTM_OFFSET_MIN * 60000);
      const nowMinutes = ktmNow.getUTCHours() * 60 + ktmNow.getUTCMinutes();
      if (nowMinutes < hours * 60 + minutes) {
        return NextResponse.json({ created: 0, skipped: "before_time" });
      }

      const lastDate = await getSetting("jobcard_gen_last_date", "");
      if (lastDate === today) {
        return NextResponse.json({ created: 0, skipped: "already_generated" });
      }
    }

    // Candidates: open appointments scheduled for today or earlier (Kathmandu), without a job card
    const appointments = await db.serviceAppointment.findMany({
      where: {
        status: { in: ["SCHEDULED", "CONFIRMED"] },
        date: { lte: endOfTodayKtmUtc() },
        jobCardId: null,
      },
      include: { customer: { select: { name: true } }, motorcycle: true },
      orderBy: { date: "asc" },
    });

    // Dedup: skip appointments that already have a job card linked
    const existingLinks = await db.jobCard.findMany({
      where: { appointmentId: { in: appointments.map((a) => a.id) } },
      select: { appointmentId: true },
    });
    const usedAppointmentIds = new Set(existingLinks.map((l) => l.appointmentId));

    const created: { id: string; number: string; customerName: string }[] = [];
    for (const appt of appointments) {
      if (!appt.id || usedAppointmentIds.has(appt.id)) continue;

      // per-item double check right before insert (guards against races)
      const dupe = await db.jobCard.findFirst({ where: { appointmentId: appt.id }, select: { id: true } });
      if (dupe) continue;

      const moto = appt.motorcycle;
      const number = await nextNumber("JC");
      const jobCard = await db.jobCard.create({
        data: {
          number,
          customerId: appt.customerId,
          motorcycleId: appt.motorcycleId,
          bikeBrand: appt.bikeBrand || moto?.brand || null,
          bikeModel: appt.bikeModel || moto?.model || null,
          bikeColor: moto?.color ?? null,
          bikeRegNumber: appt.bikeRegNumber || moto?.regNumber || null,
          bikeChassis: moto?.vin ?? null,
          bikeEngine: moto?.engineNumber ?? null,
          appointmentId: appt.id,
          date: new Date(),
          serviceType: appt.serviceType || "GENERAL_SERVICE",
          complaints: JSON.stringify(appt.complaints ? [appt.complaints] : []),
          status: "OPEN",
          generated: true,
        },
      });
      await db.serviceAppointment.update({
        where: { id: appt.id },
        data: { jobCardId: jobCard.id }, // keep appointment status as-is
      });
      created.push({ id: jobCard.id, number: jobCard.number, customerName: appt.customer?.name ?? "" });
    }

    if (created.length > 0) {
      await notify({
        type: "NEW_JOB_CARD",
        title: "Daily job cards generated",
        message: `${created.length} job card(s) auto-generated from today's appointments.`,
        roles: ["ADMIN", "SERVICE"],
      });
    }

    if (mode === "auto") {
      await db.setting.upsert({
        where: { key: "jobcard_gen_last_date" },
        update: { value: today },
        create: { key: "jobcard_gen_last_date", value: today },
      });
    }

    return NextResponse.json({ created: created.length, jobCards: created });
  } catch (e) {
    return serverError(e);
  }
}
