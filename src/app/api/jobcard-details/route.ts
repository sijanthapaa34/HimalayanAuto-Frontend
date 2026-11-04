import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireAuth, isErr, badRequest, notFound, serverError } from "@/lib/server/auth";
import { nextNumber, notify } from "@/lib/server/utils";
import { humanize, productFinalPrice } from "@/lib/format";
import { canViewCost } from "@/lib/permissions";
import type { ServerAuthUser } from "@/lib/server/auth";

/** Allowed status transitions. CANCELLED reachable from any non-delivered state. */
const TRANSITIONS: Record<string, string[]> = {
  OPEN: ["IN_PROGRESS", "CANCELLED"],
  IN_PROGRESS: ["WAITING_PARTS", "READY", "CANCELLED"],
  WAITING_PARTS: ["IN_PROGRESS", "READY", "CANCELLED"],
  READY: ["COMPLETED", "CANCELLED"],
  COMPLETED: ["DELIVERED", "CANCELLED"],
  DELIVERED: [],
  CANCELLED: [],
};

const FULL_INCLUDE = {
  customer: true,
  motorcycle: true,
  parts: {
    include: { product: { select: { id: true, name: true, sku: true, costPrice: true, stock: true } } },
    orderBy: { id: "asc" as const }, // JobCardPart has no createdAt; insertion order approximated by id
  },
  payments: { orderBy: { date: "asc" as const } },
} satisfies Prisma.JobCardInclude;

async function loadFull(id: string) {
  return db.jobCard.findUnique({ where: { id }, include: FULL_INCLUDE });
}

/**
 * Strip supplier cost prices from part rows for staff without view_cost
 * (Sales must never see cost, even in raw API responses).
 */
function sanitizeCost<T extends { parts: { product?: { costPrice: number } | null }[] }>(
  jobCard: T | null,
  user: ServerAuthUser
): T | null {
  if (!jobCard) return null;
  if (canViewCost(user)) return jobCard;
  return {
    ...jobCard,
    parts: jobCard.parts.map((p) => ({
      ...p,
      product: p.product ? { ...p.product, costPrice: 0 } : p.product,
    })),
  };
}

async function recomputeTotals(jobId: string) {
  const parts = await db.jobCardPart.findMany({ where: { jobId } });
  const job = await db.jobCard.findUnique({ where: { id: jobId }, select: { laborCharge: true } });
  const partsTotal = parts.reduce((sum, p) => sum + p.total, 0);
  const total = partsTotal + (job?.laborCharge ?? 0);
  await db.jobCard.update({ where: { id: jobId }, data: { partsTotal, total } });
}

/** Error carrying an HTTP-safe message out of a transaction. */
class TxError extends Error {}

/**
 * Deduct reserved parts for a completing job inside a transaction.
 * Mirrors recordMovement() (movement row + stock delta) but on the tx client
 * so a failure rolls back everything atomically.
 */
async function deductPartsInTx(
  tx: Prisma.TransactionClient,
  job: { id: string; number: string; appointmentId: string | null },
  parts: { id: string; productId: string; name: string; quantity: number }[],
  user: ServerAuthUser
) {
  for (const part of parts) {
    const product = await tx.product.findUnique({ where: { id: part.productId } });
    if (!product) throw new TxError(`Product "${part.name}" no longer exists in the catalog`);
    if (product.stock < part.quantity) {
      throw new TxError(`Insufficient stock for ${product.name}: have ${product.stock}`);
    }
    // movement row (SERVICE_USE) + stock delta — same shape as recordMovement()
    await tx.inventoryMovement.create({
      data: {
        productId: part.productId,
        quantity: -part.quantity,
        type: "SERVICE_USE",
        reference: job.number,
        reason: "Parts used in service",
        userId: user.id,
        userName: user.name,
      },
    });
    await tx.product.update({
      where: { id: part.productId },
      data: { stock: { decrement: part.quantity } },
    });
    await tx.jobCardPart.update({ where: { id: part.id }, data: { deducted: true } });
  }
}

// GET /api/jobcard-details?id= — full job card with customer, motorcycle, parts, payments
export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (isErr(auth)) return auth.error;
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return badRequest("id is required");
    const jobCard = await loadFull(id);
    if (!jobCard) return notFound("Job card not found");
    return NextResponse.json({ jobCard: sanitizeCost(jobCard, auth.user) });
  } catch (e) {
    return serverError(e);
  }
}

// PATCH /api/jobcard-details?id= — update editable fields / advance status
export async function PATCH(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN", "SERVICE"]);
  if (isErr(auth)) return auth.error;
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return badRequest("id is required");
    const body = await req.json();
    const existing = await db.jobCard.findUnique({
      where: { id },
      include: { parts: true, customer: { select: { name: true } } },
    });
    if (!existing) return notFound("Job card not found");

    const data: Prisma.JobCardUpdateInput = {};

    // ---- scalar fields ----
    if (typeof body.diagnosis === "string") data.diagnosis = body.diagnosis;
    if (typeof body.laborDesc === "string") data.laborDesc = body.laborDesc;
    if (body.laborCharge !== undefined) {
      const v = Number(body.laborCharge);
      if (!Number.isFinite(v) || v < 0) return badRequest("Invalid labor charge");
      data.laborCharge = v;
    }
    if (body.timeSpent !== undefined) {
      if (body.timeSpent === null || body.timeSpent === "") data.timeSpent = null;
      else {
        const v = Number(body.timeSpent);
        if (!Number.isFinite(v) || v < 0) return badRequest("Invalid time spent");
        data.timeSpent = v;
      }
    }
    if (body.odometer !== undefined) {
      if (body.odometer === null || body.odometer === "") data.odometer = null;
      else {
        const v = Number(body.odometer);
        if (!Number.isInteger(v) || v < 0) return badRequest("Invalid odometer reading");
        data.odometer = v;
      }
    }
    if (typeof body.notes === "string") data.notes = body.notes;
    if (typeof body.internalNotes === "string") data.internalNotes = body.internalNotes;
    if (body.warrantyClaim !== undefined) data.warrantyClaim = Boolean(body.warrantyClaim);
    if (Array.isArray(body.complaints)) {
      data.complaints = JSON.stringify(body.complaints.map((c: unknown) => String(c).trim()).filter(Boolean));
    }
    if (Array.isArray(body.workPerformed)) {
      data.workPerformed = JSON.stringify(
        body.workPerformed.map((w: unknown) => String(w).trim()).filter(Boolean)
      );
    }
    if (body.technicianId !== undefined && body.technicianId !== null && body.technicianId !== "") {
      const tech = await db.user.findUnique({ where: { id: String(body.technicianId) } });
      if (!tech) return badRequest("Technician not found");
      data.technicianId = tech.id;
      data.technicianName = tech.name;
    }
    if (data.laborCharge !== undefined) {
      // labor changed → recompute grand total (parts unchanged at this point)
      data.total = existing.partsTotal + (data.laborCharge as number);
    }

    // ---- status transition ----
    const newStatus = typeof body.status === "string" && body.status !== existing.status ? body.status : undefined;
    if (newStatus) {
      const allowed = TRANSITIONS[existing.status] ?? [];
      if (!allowed.includes(newStatus)) {
        return badRequest(
          `Cannot change status from ${humanize(existing.status)} to ${humanize(newStatus)}`
        );
      }
      data.status = newStatus;
      if (newStatus === "COMPLETED") data.completedAt = new Date();
      if (newStatus === "DELIVERED") data.deliveredAt = new Date();
    }

    const completing = newStatus === "COMPLETED";
    const toDeduct = completing
      ? existing.parts.filter((p) => !p.deducted && p.productId)
      : [];

    // Single atomic write: field updates + completion + part deduction + appointment sync
    await db.$transaction(async (tx) => {
      if (Object.keys(data).length > 0) {
        await tx.jobCard.update({ where: { id }, data });
      }
      if (completing) {
        await deductPartsInTx(
          tx,
          { id: existing.id, number: existing.number, appointmentId: existing.appointmentId },
          toDeduct.map((p) => ({
            id: p.id,
            productId: p.productId as string,
            name: p.name,
            quantity: p.quantity,
          })),
          auth.user
        );
        if (existing.appointmentId) {
          await tx.serviceAppointment.updateMany({
            where: { id: existing.appointmentId },
            data: { status: "COMPLETED" },
          });
        }
      }
    });

    if (completing) {
      await notify({
        type: "SERVICE_COMPLETED",
        title: "Service completed",
        message: `Job card ${existing.number} completed for ${existing.customer?.name ?? "customer"}. Parts deducted from stock.`,
        roles: ["ADMIN", "SERVICE"],
        refType: "JOBCARD",
        refId: id,
      });
    }

    const jobCard = await loadFull(id);
    return NextResponse.json({ jobCard: sanitizeCost(jobCard, auth.user) });
  } catch (e) {
    if (e instanceof TxError) {
      // Stock/roll-back failures surface as client errors naming the product
      return badRequest(e.message);
    }
    return serverError(e);
  }
}

// POST /api/jobcard-details?id= — sub-actions: add-part | remove-part | record-payment | cancel
export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN", "SERVICE"]);
  if (isErr(auth)) return auth.error;
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return badRequest("id is required");
    const body = await req.json();
    const action = String(body.action ?? "");
    const job = await db.jobCard.findUnique({ where: { id }, include: { parts: true } });
    if (!job) return notFound("Job card not found");

    if (action === "add-part") {
      if (["COMPLETED", "DELIVERED", "CANCELLED"].includes(job.status)) {
        return badRequest("Parts cannot be added to a completed or cancelled job");
      }
      const productId = String(body.productId ?? "");
      const qty = Number(body.quantity);
      if (!productId) return badRequest("Product is required");
      if (!Number.isInteger(qty) || qty < 1) return badRequest("Quantity must be at least 1");
      const product = await db.product.findUnique({ where: { id: productId } });
      if (!product) return badRequest("Product not found");
      if (product.status !== "ACTIVE") return badRequest(`${product.name} is not an active product`);
      if (product.stock < qty) {
        return badRequest(`Insufficient stock for ${product.name}: have ${product.stock}`);
      }
      const unitPrice = productFinalPrice(product);
      await db.jobCardPart.create({
        data: {
          jobId: id,
          productId,
          name: product.name,
          sku: product.sku,
          quantity: qty,
          unitPrice,
          total: Math.round(unitPrice * qty * 100) / 100,
          deducted: false,
        },
      });
      await recomputeTotals(id);
      return NextResponse.json({ jobCard: sanitizeCost(await loadFull(id), auth.user) });
    }

    if (action === "remove-part") {
      if (["COMPLETED", "DELIVERED"].includes(job.status)) {
        return badRequest("Parts cannot be removed after the job is completed");
      }
      const partId = String(body.partId ?? "");
      const part = await db.jobCardPart.findUnique({ where: { id: partId } });
      if (!part || part.jobId !== id) return badRequest("Part not found on this job card");
      await db.jobCardPart.delete({ where: { id: partId } });
      await recomputeTotals(id);
      return NextResponse.json({ jobCard: sanitizeCost(await loadFull(id), auth.user) });
    }

    if (action === "record-payment") {
      const amount = Number(body.amount);
      const method = String(body.method ?? "CASH");
      const reference = typeof body.reference === "string" && body.reference.trim() ? body.reference.trim() : null;
      if (!Number.isFinite(amount) || amount <= 0) return badRequest("Payment amount must be greater than zero");
      const due = job.total - job.paidAmount;
      if (amount > due + 0.001) {
        return badRequest(`Amount exceeds balance due (Rs. ${due.toFixed(2)})`);
      }
      const number = await nextNumber("PAY");
      const payment = await db.payment.create({
        data: {
          number,
          jobCardId: id,
          amount,
          method,
          reference,
          userId: auth.user.id,
          userName: auth.user.name,
        },
      });
      await db.jobCard.update({ where: { id }, data: { paidAmount: { increment: amount } } });
      return NextResponse.json({ payment, jobCard: await loadFull(id) });
    }

    if (action === "cancel") {
      if (job.status === "DELIVERED") return badRequest("Delivered jobs cannot be cancelled");
      if (job.status === "CANCELLED") return badRequest("Job is already cancelled");
      await db.jobCard.update({ where: { id }, data: { status: "CANCELLED" } });
      if (job.appointmentId) {
        await db.serviceAppointment.updateMany({
          where: { id: job.appointmentId },
          data: { status: "SCHEDULED" },
        });
      }
      return NextResponse.json({ jobCard: sanitizeCost(await loadFull(id), auth.user) });
    }

    return badRequest(`Unknown action "${action}"`);
  } catch (e) {
    return serverError(e);
  }
}
