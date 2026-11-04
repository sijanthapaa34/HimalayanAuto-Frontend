import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth, isErr, badRequest, notFound, serverError } from "@/lib/server/auth";
import { nextNumber, notify, recordMovement } from "@/lib/server/utils";

async function loadPurchase(id: string) {
  return db.purchase.findUnique({
    where: { id },
    include: {
      supplier: true,
      items: { include: { product: true, motorcycle: true }, orderBy: { id: "asc" } },
      payments: { orderBy: { date: "desc" } },
    },
  });
}

// GET /api/purchase-details?id= — purchase + supplier + items
export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN", "SERVICE"]);
  if (isErr(auth)) return auth.error;
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return badRequest("Missing id");
    const purchase = await loadPurchase(id);
    if (!purchase) return notFound("Purchase not found");
    return NextResponse.json({ purchase });
  } catch (e) {
    return serverError(e);
  }
}

// PATCH /api/purchase-details?id= — actions: receive | cancel | record-payment (ADMIN, SERVICE)
export async function PATCH(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN", "SERVICE"]);
  if (isErr(auth)) return auth.error;
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return badRequest("Missing id");
    const purchase = await db.purchase.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!purchase) return notFound("Purchase not found");

    const body = await req.json();
    const action = body.action as string;

    // ---------- RECEIVE ----------
    if (action === "receive") {
      if (purchase.status === "CANCELLED") {
        return badRequest("This purchase was cancelled");
      }
      if (purchase.status === "COMPLETED") {
        return badRequest("This purchase is already completed");
      }
      const received: Record<string, unknown> = body.received ?? {};
      const prices: Record<string, Record<string, unknown>> = body.prices ?? {};
      const itemIds = purchase.items.map((i) => i.id);
      const requested = Object.keys(received).filter((k) => {
        const v = received[k];
        return v !== undefined && v !== null && v !== "";
      });

      if (requested.length === 0) {
        // Allow marking an already fully-received purchase as COMPLETED
        const current = await db.purchaseItem.findMany({ where: { purchaseId: id } });
        const fully = current.length > 0 && current.every((i) => i.receivedQty >= i.quantity);
        if (body.complete === true && fully && purchase.status !== "COMPLETED") {
          await db.purchase.update({ where: { id }, data: { status: "COMPLETED" } });
          const updated = await loadPurchase(id);
          return NextResponse.json({ purchase: updated });
        }
        return badRequest("Nothing to receive");
      }
      for (const itemId of requested) {
        if (!itemIds.includes(itemId)) return badRequest("Unknown purchase item");
      }

      let appliedAny = false;

      for (const item of purchase.items) {
        const raw = received[item.id];
        if (raw === undefined || raw === null || raw === "") continue;
        const qty = Math.trunc(Number(raw));
        if (!isFinite(qty) || qty < 0) {
          return badRequest("Received quantity must be zero or more");
        }
        // Idempotent: only apply the delta beyond what is already received
        const remaining = item.quantity - item.receivedQty;
        const add = Math.max(0, Math.min(qty, remaining));
        if (add === 0) continue;
        appliedAny = true;

        if (item.productId) {
          await recordMovement({
            productId: item.productId,
            quantity: add,
            type: "PURCHASE_IN",
            reference: purchase.number,
            reason: `Received against ${purchase.number}`,
            userId: auth.user.id,
            userName: auth.user.name,
            applyStock: true,
          });
        }
        if (item.motorcycleId) {
          const m = await db.motorcycle.findUnique({ where: { id: item.motorcycleId } });
          if (m) {
            await db.motorcycle.update({
              where: { id: m.id },
              data: {
                status: "IN_STOCK",
                purchaseDate: m.purchaseDate ?? purchase.date,
                supplierId: m.supplierId ?? purchase.supplierId,
                ...(prices[item.id]?.costPrice !== undefined
                  ? { costPrice: Math.max(0, Number(prices[item.id].costPrice) || 0) }
                  : {}),
                ...(prices[item.id]?.sellingPrice !== undefined
                  ? { sellingPrice: Math.max(0, Number(prices[item.id].sellingPrice) || 0) }
                  : {}),
              },
            });
          }
        }
        if (item.productId && prices[item.id]) {
          const pUpdate: Record<string, unknown> = {};
          if (prices[item.id].costPrice !== undefined) {
            pUpdate.costPrice = Math.max(0, Number(prices[item.id].costPrice) || 0);
          }
          if (prices[item.id].sellingPrice !== undefined) {
            pUpdate.sellingPrice = Math.max(0, Number(prices[item.id].sellingPrice) || 0);
          }
          if (Object.keys(pUpdate).length > 0) {
            await db.product.update({ where: { id: item.productId }, data: pUpdate });
          }
        }
        await db.purchaseItem.update({
          where: { id: item.id },
          data: { receivedQty: { increment: add } },
        });
      }

      // Recompute status
      const items = await db.purchaseItem.findMany({ where: { purchaseId: id } });
      const allReceived = items.every((i) => i.receivedQty >= i.quantity);
      const anyReceived = items.some((i) => i.receivedQty > 0);
      let newStatus: string;
      if (allReceived) {
        newStatus = body.complete === true ? "COMPLETED" : "RECEIVED";
      } else if (anyReceived) {
        newStatus = "PARTIALLY_RECEIVED";
      } else {
        newStatus = "PENDING";
      }

      await db.purchase.update({ where: { id }, data: { status: newStatus } });

      if (appliedAny) {
        await notify({
          type: "PURCHASE_RECEIVED",
          title: "Purchase items received",
          message: `${auth.user.name} received stock against ${purchase.number}${
            allReceived ? " — fully received" : " — partially received"
          }`,
          roles: ["ADMIN", "SERVICE"],
          refType: "purchase",
          refId: purchase.id,
        });
      }

      const updated = await loadPurchase(id);
      return NextResponse.json({ purchase: updated });
    }

    // ---------- CANCEL ----------
    if (action === "cancel") {
      const items = await db.purchaseItem.findMany({ where: { purchaseId: id } });
      const allReceived = items.length > 0 && items.every((i) => i.receivedQty >= i.quantity);
      if (allReceived || ["RECEIVED", "COMPLETED"].includes(purchase.status)) {
        return badRequest("Cannot cancel a purchase that has been fully received");
      }
      if (purchase.status === "CANCELLED") {
        const already = await loadPurchase(id);
        return NextResponse.json({ purchase: already });
      }
      await db.purchase.update({ where: { id }, data: { status: "CANCELLED" } });
      await notify({
        type: "PAYMENT_PENDING",
        title: "Purchase cancelled",
        message: `${auth.user.name} cancelled purchase ${purchase.number}`,
        roles: ["ADMIN", "SERVICE"],
        refType: "purchase",
        refId: purchase.id,
      });
      const updated = await loadPurchase(id);
      return NextResponse.json({ purchase: updated });
    }

    // ---------- RECORD PAYMENT ----------
    if (action === "record-payment") {
      const amount = Number(body.amount);
      if (!isFinite(amount) || amount <= 0) {
        return badRequest("Payment amount must be greater than zero");
      }
      const METHODS = ["CASH", "BANK_TRANSFER", "CARD", "QR_WALLET"];
      if (!METHODS.includes(body.method)) {
        return badRequest("Invalid payment method");
      }
      const number = await nextNumber("PAY");
      await db.payment.create({
        data: {
          number,
          purchaseId: purchase.id,
          amount: Math.round(amount * 100) / 100,
          method: body.method,
          reference: body.reference?.trim() || null,
          userId: auth.user.id,
          userName: auth.user.name,
        },
      });
      const paidTotal = await db.payment.aggregate({
        where: { purchaseId: purchase.id },
        _sum: { amount: true },
      });
      const paid = paidTotal._sum.amount ?? 0;
      const paymentStatus = paid >= purchase.total ? "PAID" : "PARTIALLY_PAID";
      await db.purchase.update({ where: { id }, data: { paymentStatus } });

      const updated = await loadPurchase(id);
      return NextResponse.json({ purchase: updated });
    }

    return badRequest("Unknown action");
  } catch (e) {
    return serverError(e);
  }
}
