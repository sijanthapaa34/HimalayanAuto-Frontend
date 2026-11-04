import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireAuth, isErr, badRequest, notFound, serverError } from "@/lib/server/auth";

type Tx = Prisma.TransactionClient;

/** Transaction-scoped number generator (mirrors shared nextNumber). */
async function nextNumberTx(tx: Tx, prefix: string, width = 4): Promise<string> {
  const key = `seq:${prefix}`;
  const c = await tx.counter.upsert({
    where: { key },
    update: { value: { increment: 1 } },
    create: { key, value: 1 },
  });
  return `${prefix}-${String(c.value).padStart(width, "0")}`;
}

// GET /api/payments — list payments with filters
export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (isErr(auth)) return auth.error;
  try {
    const sp = req.nextUrl.searchParams;
    const method = sp.get("method");
    const from = sp.get("from");
    const to = sp.get("to");
    const search = sp.get("search")?.trim();

    const where: Prisma.PaymentWhereInput = {};
    if (method && method !== "ALL") where.method = method;
    if (from || to) {
      where.date = {};
      if (from) where.date.gte = new Date(from);
      if (to) where.date.lte = new Date(`${to}T23:59:59.999`);
    }
    if (search) where.number = { contains: search };

    const items = await db.payment.findMany({
      where,
      orderBy: { date: "desc" },
      take: 300,
      include: {
        sale: { select: { id: true, number: true } },
        jobCard: { select: { id: true, number: true } },
        purchase: { select: { id: true, number: true } },
      },
    });
    return NextResponse.json({ items });
  } catch (e) {
    return serverError(e);
  }
}

// POST /api/payments — record a payment against an outstanding invoice or job card
export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN", "SALES", "SERVICE"]);
  if (isErr(auth)) return auth.error;
  const user = auth.user;
  try {
    const body = await req.json();
    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0) return badRequest("Amount must be greater than 0");
    const method = body.method ? String(body.method) : "CASH";
    const reference = body.reference ? String(body.reference) : null;

    // -------- Payment against a sale (invoice) --------
    if (body.saleId) {
      const sale = await db.sale.findUnique({ where: { id: String(body.saleId) } });
      if (!sale) return notFound("Invoice not found");
      if (sale.status !== "COMPLETED")
        return badRequest("Payments can only be recorded on completed invoices");
      const balance = sale.total - sale.paidAmount;
      if (amount > balance + 0.001) return badRequest("Payment exceeds balance due");

      const payment = await db.$transaction(async (tx) => {
        const payNumber = await nextNumberTx(tx, "PAY");
        const p = await tx.payment.create({
          data: {
            number: payNumber,
            saleId: sale.id,
            amount,
            method,
            reference,
            userId: user.id,
            userName: user.name,
          },
        });
        const paidAmount = sale.paidAmount + amount;
        const paymentStatus = paidAmount >= sale.total - 0.001 ? "PAID" : "PARTIALLY_PAID";
        await tx.sale.update({ where: { id: sale.id }, data: { paidAmount, paymentStatus } });
        if (paymentStatus === "PAID") {
          await tx.notification.create({
            data: {
              type: "PAYMENT_VERIFIED",
              title: "Invoice fully paid",
              message: `Invoice ${sale.number} has been fully paid (Rs.${sale.total.toFixed(2)}).`,
              roles: "ADMIN",
              refType: "sale",
              refId: sale.id,
            },
          });
        }
        return p;
      });
      return NextResponse.json({ payment });
    }

    // -------- Payment against a job card --------
    if (body.jobCardId) {
      const job = await db.jobCard.findUnique({ where: { id: String(body.jobCardId) } });
      if (!job) return notFound("Job card not found");
      if (job.status === "CANCELLED") return badRequest("Cannot record payment on a cancelled job card");
      const balance = job.total - job.paidAmount;
      if (amount > balance + 0.001) return badRequest("Payment exceeds balance due");

      const payment = await db.$transaction(async (tx) => {
        const payNumber = await nextNumberTx(tx, "PAY");
        const p = await tx.payment.create({
          data: {
            number: payNumber,
            jobCardId: job.id,
            amount,
            method,
            reference,
            userId: user.id,
            userName: user.name,
          },
        });
        await tx.jobCard.update({
          where: { id: job.id },
          data: { paidAmount: job.paidAmount + amount },
        });
        return p;
      });
      return NextResponse.json({ payment });
    }

    return badRequest("saleId or jobCardId is required");
  } catch (e) {
    return serverError(e);
  }
}
