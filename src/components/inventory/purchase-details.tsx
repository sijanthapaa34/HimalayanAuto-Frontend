
"use client";

// Purchase order creation and inventory receipt workflow.

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth, useNav } from "@/lib/store";
import { formatNPR, formatDate } from "@/lib/format";
import type {
  PurchaseOrderRecord,
  PurchaseOrderStatus,
  PaymentStatus,
} from "@/lib/types";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ShoppingCart, PackageCheck } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { PurchaseFormDialog } from "./purchase-form";
import {
  ReceiveDialog as PurchaseReceiveDialog,
  RegisterBikeDialog,
} from "./purchase-action-dialogs";

interface PurchaseDetailItem {
  id: string;
  purchaseId: string;
  productId: string | null;
  isMotorcycle: boolean;
  description: string;
  itemSku: string | null;
  quantity: number;
  receivedQty: number;
  registeredCount: number;
  costPrice: number;
  total: number;
}

interface PurchaseDetail {
  id: string;
  number: string;
  supplierId: string;
  supplier: {
    id: string;
    name: string;
    phone: string;
    contactPerson?: string | null;
    address?: string | null;
    isActive: boolean;
  } | null;
  date: string;
  status: PurchaseOrderStatus;
  paymentStatus: PaymentStatus;
  subtotal: number;
  taxAmount: number;
  shippingCost: number;
  total: number;
  invoiceNumber: string | null;
  notes: string | null;
  paidAmount: number;
  userName?: string | null;
  createdAt: string;
  items: PurchaseDetailItem[];
}

function toPurchaseDetail(order: PurchaseOrderRecord): PurchaseDetail {
  const invoiceMatch = order.notes?.match(
    /(?:^|\n)Supplier invoice: ([^\n]+)/
  );

  const notes = order.notes
    ?.replace(/(?:^|\n)Supplier invoice: [^\n]+/, "")
    .trim();

  return {
    id: order.id,
    number: order.poNo,
    supplierId: order.supplierId,
    supplier: {
      id: order.supplierId,
      name: order.supplierName,
      phone: "",
      isActive: true,
    },
    date: order.expectedDelivery ?? order.poDate,
    status: order.status,
    paymentStatus: order.paymentStatus,
    subtotal: order.subtotal,
    taxAmount: order.taxAmount,
    shippingCost: order.shippingCost,
    total: order.grandTotal,
    invoiceNumber: invoiceMatch?.[1] ?? null,
    notes: notes || null,
    items: order.items.map((item) => ({
      id: item.id,
      purchaseId: order.id,
      productId: item.inventoryItemId ?? null,
      isMotorcycle: item.isMotorcycle === true || !!item.variantId,
      description: `${item.itemName ?? item.description}${
        item.itemSku ? ` · ${item.itemSku}` : ""
      }`,
      itemSku: item.itemSku ?? null,
      quantity: item.qty,
      receivedQty: item.qtyReceived,
      registeredCount: item.registeredCount ?? 0,
      costPrice: item.unitCost,
      total: item.lineTotal,
    })),
    paidAmount: order.paidAmount,
    userName: order.createdByName,
    createdAt: order.createdAt,
  };
}

interface ReceiveTarget {
  itemId: string;
  label: string;
  remaining: number;
}

// Allowed payment-status transitions.
const PAYMENT_STATUS_TRANSITIONS: Record<
  PaymentStatus,
  PaymentStatus[]
> = {
  UNPAID: ["PENDING", "PARTIAL", "CLEARED"],
  PENDING: ["PARTIAL", "CLEARED", "BOUNCED"],
  PARTIAL: ["PARTIAL", "CLEARED", "BOUNCED"],
  CLEARED: ["REFUNDED"],
  BOUNCED: ["PENDING", "UNPAID"],
  REFUNDED: [],
};

const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  UNPAID: "Unpaid",
  PENDING: "Pending",
  PARTIAL: "Partial",
  CLEARED: "Cleared",
  BOUNCED: "Bounced",
  REFUNDED: "Refunded",
};

// ================= Purchase Details View =================

export function PurchaseDetailsView({
  params,
}: {
  params: Record<string, string>;
}) {
  const navigate = useNav((s) => s.navigate);
  const user = useAuth((s) => s.user);
  const qc = useQueryClient();

  const isNew = params.id === "new";

  const [receiveTarget, setReceiveTarget] =
    useState<ReceiveTarget | null>(null);

  const [receiveOpen, setReceiveOpen] = useState(false);

  const [registerTarget, setRegisterTarget] = useState<{
    itemId: string;
    label: string;
    pending: number;
  } | null>(null);

  const [confirmAction, setConfirmAction] = useState<
    "approve" | "order" | "close" | null
  >(null);

  const [busy, setBusy] = useState(false);

  const [paymentStatusTarget, setPaymentStatusTarget] =
    useState<PaymentStatus | "">("");

  // Cumulative paid amount for PARTIAL payments.
  const [paymentAmount, setPaymentAmount] = useState("");

  // ADMIN and SERVICE can update payment status.
  const canUpdatePayment = ["ADMIN", "SERVICE"].includes(
    user?.role ?? ""
  );

  // Only ADMIN can manage purchase-order workflow actions.
  const canManage = user?.role === "ADMIN";

  const { data, isLoading } = useQuery({
    queryKey: ["purchase", params.id],
    queryFn: async () =>
      toPurchaseDetail(
        await api.get<PurchaseOrderRecord>(
          `/api/purchase-orders/${params.id}`
        )
      ),
    enabled: !isNew && !!params.id,
  });

  if (isNew) {
    return (
      <PurchaseFormDialog
        open
        onOpenChange={(open) => {
          if (!open) navigate("purchases");
        }}
        onCreated={(id) => navigate("purchase-details", { id })}
      />
    );
  }

  const purchase = data;

  const remaining = (item: PurchaseDetail["items"][number]) =>
    item.quantity - item.receivedQty;

  const allReceived =
    !!purchase &&
    purchase.items.length > 0 &&
    purchase.items.every((item) => remaining(item) === 0);

  const canReceive =
    !!purchase &&
    ["ORDERED", "PARTIAL_RECEIVED"].includes(purchase.status) &&
    !allReceived &&
    !["CLOSED", "CANCELLED"].includes(purchase.status);

  const paidTotal = purchase?.paidAmount ?? 0;

  const due = purchase
    ? Math.max(0, purchase.total - paidTotal)
    : 0;

  // Preview the due amount while entering a cumulative payment.
  const enteredPaymentAmount = Number(paymentAmount);

  const previewDue =
    purchase &&
    paymentAmount.trim() !== "" &&
    Number.isFinite(enteredPaymentAmount)
      ? Math.max(0, purchase.total - enteredPaymentAmount)
      : due;

  async function patchAction(body: Record<string, unknown>) {
    const action = body.action;

    try {
      let order = await api.get<PurchaseOrderRecord>(
        `/api/purchase-orders/${params.id}`
      );

      if (action === "approve") {
        order = await api.post<PurchaseOrderRecord>(
          `/api/purchase-orders/${params.id}/approve`,
          {}
        );
      } else if (action === "order") {
        order = await api.post<PurchaseOrderRecord>(
          `/api/purchase-orders/${params.id}/order`,
          {}
        );
      } else if (action === "receive") {
        const received = body.received as Record<string, number>;

        const entries = Object.entries(received).filter(
          ([, qty]) => qty > 0
        );

        for (const [poItemId, qtyReceived] of entries) {
          order = await api.post<PurchaseOrderRecord>(
            `/api/purchase-orders/${params.id}/receive`,
            {
              poItemId,
              qtyReceived,
            }
          );
        }
      } else if (action === "close") {
        order = await api.post<PurchaseOrderRecord>(
          `/api/purchase-orders/${params.id}/close`,
          {}
        );
      } else {
        throw new Error(
          "This purchase action is not supported by the purchase-order API"
        );
      }

      return toPurchaseDetail(order);
    } finally {
      await qc.refetchQueries({
        queryKey: ["purchase", params.id],
        exact: true,
      });

      await qc.invalidateQueries({
        queryKey: ["purchases"],
      });

      await qc.invalidateQueries({
        queryKey: ["inventory"],
      });

      await qc.invalidateQueries({
        queryKey: ["products"],
      });

      await qc.invalidateQueries({
        queryKey: ["movements"],
      });
    }
  }

  // Update payment status and cumulative paid amount.
  async function updatePaymentStatus() {
    if (!purchase || !paymentStatusTarget) return;

    const allowedTransitions =
      PAYMENT_STATUS_TRANSITIONS[purchase.paymentStatus];

    if (!allowedTransitions.includes(paymentStatusTarget)) {
      toast.error("This payment status transition is not allowed");
      return;
    }

    let paidAmount: number | undefined;

    // PARTIAL requires the cumulative amount paid so far.
    if (paymentStatusTarget === "PARTIAL") {
      if (paymentAmount.trim() === "") {
        toast.error("Enter the total amount paid so far");
        return;
      }

      paidAmount = Number(paymentAmount);

      if (!Number.isFinite(paidAmount) || paidAmount <= 0) {
        toast.error("Enter a valid payment amount");
        return;
      }

      if (paidAmount < purchase.paidAmount) {
        toast.error(
          "The cumulative paid amount cannot be less than the previously recorded amount"
        );
        return;
      }

      if (paidAmount >= purchase.total) {
        toast.error(
          "For full payment, select CLEARED instead"
        );
        return;
      }
    }

    setBusy(true);

    try {
      await api.patch<PurchaseOrderRecord>(
        `/api/purchase-orders/${params.id}/payment-status`,
        {
          paymentStatus: paymentStatusTarget,
          ...(paymentStatusTarget === "PARTIAL"
            ? { paidAmount }
            : {}),
        }
      );

      await qc.refetchQueries({
        queryKey: ["purchase", params.id],
        exact: true,
      });

      await qc.invalidateQueries({
        queryKey: ["purchases"],
      });

      const updatedStatus = paymentStatusTarget;

      setPaymentStatusTarget("");
      setPaymentAmount("");

      toast.success(
        updatedStatus === "CLEARED"
          ? "Payment fully cleared"
          : updatedStatus === "PARTIAL"
            ? "Partial payment amount updated"
            : `Payment status updated to ${
                PAYMENT_STATUS_LABELS[updatedStatus]
              }`
      );
    } catch (e) {
      toast.error(
        e instanceof Error
          ? e.message
          : "Failed to update payment status"
      );
    } finally {
      setBusy(false);
    }
  }

  async function receiveAll() {
    if (!purchase) return;

    const received: Record<string, number> = {};

    for (const item of purchase.items) {
      if (remaining(item) > 0) {
        received[item.id] = remaining(item);
      }
    }

    if (Object.keys(received).length === 0) return;

    setBusy(true);

    try {
      await patchAction({ action: "receive", received });
      toast.success("Stock updated — all items received");
    } catch (e) {
      toast.error(
        e instanceof Error
          ? e.message
          : "Failed to receive items"
      );
    } finally {
      setBusy(false);
    }
  }

  async function markCompleted() {
    setBusy(true);

    try {
      await patchAction({ action: "close" });
      toast.success("Purchase order closed");
    } catch (e) {
      toast.error(
        e instanceof Error
          ? e.message
          : "Failed to complete purchase"
      );
    } finally {
      setBusy(false);
    }
  }

  async function changePurchaseStatus(
    action: "approve" | "order",
    message: string
  ) {
    setBusy(true);

    try {
      await patchAction({ action });
      toast.success(message);
    } catch (e) {
      toast.error(
        e instanceof Error
          ? e.message
          : "Failed to update purchase status"
      );
    } finally {
      setBusy(false);
    }
  }

  if (isLoading) {
    return (
      <div className="p-6 text-sm text-muted-foreground">
        Loading purchase...
      </div>
    );
  }

  if (!purchase) {
    return (
      <EmptyState
        icon={ShoppingCart}
        title="Purchase not found"
        description="The requested purchase order does not exist."
        action={
          <Button
            size="sm"
            variant="outline"
            className="h-8 text-xs"
            onClick={() => navigate("purchases")}
          >
            Back to purchases
          </Button>
        }
      />
    );
  }

  const availablePaymentTransitions =
    PAYMENT_STATUS_TRANSITIONS[purchase.paymentStatus];

  return (
    <div>
      <PageHeader
        title={purchase.number}
        description={`${
          purchase.supplier?.name ?? "No supplier"
        } · ${formatDate(purchase.date)}${
          purchase.invoiceNumber
            ? ` · Invoice ${purchase.invoiceNumber}`
            : ""
        }`}
        onBack={() => navigate("purchases")}
        actions={
          <>
            <StatusBadge value={purchase.status} />
            <StatusBadge value={purchase.paymentStatus} />

            {canManage &&
              ["DRAFT", "SUBMITTED"].includes(purchase.status) && (
                <Button
                  size="sm"
                  className="h-8 text-xs"
                  onClick={() => setConfirmAction("approve")}
                  disabled={busy}
                >
                  Approve
                </Button>
              )}

            {canManage && purchase.status === "APPROVED" && (
              <Button
                size="sm"
                className="h-8 text-xs"
                onClick={() => setConfirmAction("order")}
                disabled={busy}
              >
                Mark as Ordered
              </Button>
            )}

            {canManage && canReceive && (
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                onClick={receiveAll}
                disabled={busy}
              >
                <PackageCheck className="h-3.5 w-3.5 mr-1.5" />
                Receive All
              </Button>
            )}

            {canManage &&
              ["RECEIVED", "PARTIAL_RECEIVED"].includes(
                purchase.status
              ) && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs"
                  onClick={() => setConfirmAction("close")}
                  disabled={busy}
                >
                  <PackageCheck className="h-3.5 w-3.5 mr-1.5" />
                  Close Order
                </Button>
              )}
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 mb-4">
        {/* Supplier */}
        <Card className="border shadow-none">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Supplier</CardTitle>
          </CardHeader>

          <CardContent className="text-xs space-y-1.5">
            <p className="font-medium text-slate-800 text-sm">
              {purchase.supplier?.name ?? "—"}
            </p>

            {purchase.supplier?.phone && (
              <p className="font-mono">
                +977 {purchase.supplier.phone}
              </p>
            )}

            {purchase.supplier?.contactPerson && (
              <p className="text-muted-foreground">
                Contact: {purchase.supplier.contactPerson}
              </p>
            )}

            {purchase.supplier?.address && (
              <p className="text-muted-foreground">
                {purchase.supplier.address}
              </p>
            )}
          </CardContent>
        </Card>

        {/* Order Summary */}
        <Card className="border shadow-none">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">
              Order Summary
            </CardTitle>
          </CardHeader>

          <CardContent className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
            <div>
              <p className="text-[11px] text-muted-foreground">
                Date
              </p>
              <p className="font-medium">
                {formatDate(purchase.date)}
              </p>
            </div>

            <div>
              <p className="text-[11px] text-muted-foreground">
                Recorded by
              </p>
              <p className="font-medium">
                {purchase.userName ?? "—"}
              </p>
            </div>

            <div>
              <p className="text-[11px] text-muted-foreground">
                Subtotal
              </p>
              <p className="font-medium">
                {formatNPR(purchase.subtotal)}
              </p>
            </div>

            <div>
              <p className="text-[11px] text-muted-foreground">
                Tax
              </p>
              <p className="font-medium">
                {formatNPR(purchase.taxAmount)}
              </p>
            </div>

            <div>
              <p className="text-[11px] text-muted-foreground">
                Shipping
              </p>
              <p className="font-medium">
                {formatNPR(purchase.shippingCost)}
              </p>
            </div>

            <div>
              <p className="text-[11px] text-muted-foreground">
                Grand Total
              </p>
              <p className="font-semibold">
                {formatNPR(purchase.total)}
              </p>
            </div>

            <div>
              <p className="text-[11px] text-muted-foreground">
                Paid
              </p>
              <p className="font-medium text-emerald-700">
                {formatNPR(paidTotal)}
              </p>
            </div>

            <div>
              <p className="text-[11px] text-muted-foreground">
                Due
              </p>
              <p
                className={
                  "font-medium " +
                  (due > 0
                    ? "text-red-600"
                    : "text-emerald-700")
                }
              >
                {formatNPR(due)}
              </p>
            </div>

            <div>
              <p className="text-[11px] text-muted-foreground">
                Payment
              </p>
              <StatusBadge value={purchase.paymentStatus} />
            </div>

            {/* Payment Status Update */}
            <div className="col-span-2 border-t pt-3 space-y-3">
              <p className="text-[11px] font-medium text-muted-foreground">
                Update payment status
              </p>

              {canUpdatePayment ? (
                availablePaymentTransitions.length > 0 ? (
                  <>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <select
                        value={paymentStatusTarget}
                        onChange={(e) => {
                          const selectedStatus =
                            e.target.value as PaymentStatus | "";

                          setPaymentStatusTarget(selectedStatus);

                          if (selectedStatus === "PARTIAL") {
                            setPaymentAmount(
                              purchase.paidAmount > 0
                                ? String(purchase.paidAmount)
                                : ""
                            );
                          } else {
                            setPaymentAmount("");
                          }
                        }}
                        disabled={busy}
                        className="h-8 flex-1 rounded-md border border-input bg-background px-2 text-xs outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <option value="">
                          Select new status
                        </option>

                        {availablePaymentTransitions.map(
                          (status) => (
                            <option
                              key={status}
                              value={status}
                            >
                              {PAYMENT_STATUS_LABELS[status]}
                            </option>
                          )
                        )}
                      </select>

                      <Button
                        size="sm"
                        className="h-8 text-xs"
                        disabled={
                          !paymentStatusTarget ||
                          busy ||
                          (paymentStatusTarget === "PARTIAL" &&
                            !paymentAmount.trim())
                        }
                        onClick={updatePaymentStatus}
                      >
                        {busy ? "Updating..." : "Update status"}
                      </Button>
                    </div>

                    {/* Cumulative partial payment input */}
                    {paymentStatusTarget === "PARTIAL" && (
                      <div className="space-y-3 rounded-md border bg-slate-50 p-3">
                        <div className="space-y-1.5">
                          <label
                            htmlFor="partial-payment-amount"
                            className="text-xs font-medium"
                          >
                            Total amount paid so far (NPR)
                          </label>

                          <input
                            id="partial-payment-amount"
                            type="number"
                            min={purchase.paidAmount}
                            max={purchase.total}
                            step="0.01"
                            value={paymentAmount}
                            onChange={(e) =>
                              setPaymentAmount(e.target.value)
                            }
                            placeholder="Enter cumulative paid amount"
                            disabled={busy}
                            className="h-9 w-full rounded-md border border-input bg-white px-3 text-sm outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                          />
                        </div>

                        <div className="flex justify-between text-xs">
                          <span className="text-muted-foreground">
                            Previously paid
                          </span>

                          <span className="font-medium">
                            {formatNPR(purchase.paidAmount)}
                          </span>
                        </div>

                        <div className="flex justify-between text-xs">
                          <span className="text-muted-foreground">
                            New total paid
                          </span>

                          <span className="font-semibold text-emerald-700">
                            {paymentAmount.trim() !== "" &&
                            Number.isFinite(enteredPaymentAmount) &&
                            enteredPaymentAmount >= 0
                              ? formatNPR(enteredPaymentAmount)
                              : "—"}
                          </span>
                        </div>

                        <div className="flex justify-between border-t pt-2 text-xs">
                          <span className="font-medium">
                            Remaining due
                          </span>

                          <span className="font-semibold text-red-600">
                            {formatNPR(previewDue)}
                          </span>
                        </div>

                        <p className="text-[11px] text-muted-foreground">
                          Enter the total amount paid to date,
                          including previous payments. Do not
                          enter only the latest payment.
                        </p>
                      </div>
                    )}

                    {paymentStatusTarget === "CLEARED" && (
                      <p className="text-[11px] text-emerald-700">
                        The entire outstanding amount will be
                        marked as paid. Paid amount will become{" "}
                        {formatNPR(purchase.total)}.
                      </p>
                    )}

                    <p className="text-[11px] text-muted-foreground">
                      Current status:{" "}
                      {PAYMENT_STATUS_LABELS[
                        purchase.paymentStatus
                      ]}
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    This payment is refunded. Further changes
                    require an explicit refund/reversal workflow.
                  </p>
                )
              ) : (
                <p className="text-xs text-muted-foreground">
                  Only ADMIN and SERVICE staff can update payment
                  status.
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Notes */}
        <Card className="border shadow-none">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Notes</CardTitle>
          </CardHeader>

          <CardContent className="text-xs space-y-2">
            {purchase.notes && (
              <div className="rounded bg-amber-50 border border-amber-200 p-2 text-slate-700">
                <span className="font-medium">Notes: </span>
                {purchase.notes}
              </div>
            )}

            {!purchase.notes && (
              <p className="text-muted-foreground">
                No notes.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Purchase Items */}
      <div className="rounded-md border bg-white overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="bg-slate-50/80">
              <TableHead className="text-xs">Item</TableHead>
              <TableHead className="text-xs text-center">
                Ordered
              </TableHead>
              <TableHead className="text-xs text-center">
                Received
              </TableHead>
              <TableHead className="text-xs text-center">
                Registered
              </TableHead>
              <TableHead className="text-xs text-center">
                Pending
              </TableHead>
              <TableHead className="text-xs text-right">
                Unit Cost
              </TableHead>
              <TableHead className="text-xs text-right">
                Line Total
              </TableHead>
              <TableHead className="text-xs text-right" />
            </TableRow>
          </TableHeader>

          <TableBody>
            {purchase.items.map((item) => {
              const rem = remaining(item);
              const label = item.description || "Item";
              const sub = item.itemSku;

              return (
                <TableRow key={item.id}>
                  <TableCell className="py-2">
                    <p className="text-xs font-medium text-slate-800">
                      {label}
                    </p>

                    {sub && (
                      <p className="font-mono text-[11px] text-muted-foreground">
                        {sub}
                      </p>
                    )}
                  </TableCell>

                  <TableCell className="text-center text-xs tabular-nums">
                    {item.quantity}
                  </TableCell>

                  <TableCell className="text-center text-xs tabular-nums">
                    <span
                      className={
                        rem === 0
                          ? "text-emerald-700 font-medium"
                          : "text-amber-700 font-medium"
                      }
                    >
                      {item.receivedQty}
                    </span>

                    {rem > 0 && (
                      <span className="text-[11px] text-muted-foreground">
                        {" "}· {rem} left
                      </span>
                    )}
                  </TableCell>

                  <TableCell className="text-center text-xs tabular-nums">
                    {item.isMotorcycle
                      ? item.registeredCount
                      : "—"}
                  </TableCell>

                  <TableCell className="text-center text-xs tabular-nums">
                    {item.isMotorcycle
                      ? Math.max(
                          0,
                          item.receivedQty - item.registeredCount
                        )
                      : "—"}
                  </TableCell>

                  <TableCell className="text-right text-xs">
                    {formatNPR(item.costPrice)}
                  </TableCell>

                  <TableCell className="text-right text-xs font-medium">
                    {formatNPR(item.total)}
                  </TableCell>

                  <TableCell className="text-right">
                    {canManage &&
                      rem > 0 &&
                      ["ORDERED", "PARTIAL_RECEIVED"].includes(
                        purchase.status
                      ) && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs"
                          onClick={() => {
                            setReceiveTarget({
                              itemId: item.id,
                              label,
                              remaining: rem,
                            });
                            setReceiveOpen(true);
                          }}
                        >
                          <PackageCheck className="h-3 w-3 mr-1" />
                          Receive
                        </Button>
                      )}

                    {canManage &&
                      item.isMotorcycle &&
                      item.receivedQty > item.registeredCount &&
                      [
                        "ORDERED",
                        "PARTIAL_RECEIVED",
                        "RECEIVED",
                      ].includes(purchase.status) && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs ml-1"
                          onClick={() =>
                            setRegisterTarget({
                              itemId: item.id,
                              label,
                              pending:
                                item.receivedQty -
                                item.registeredCount,
                            })
                          }
                        >
                          Register bike
                        </Button>
                      )}
                  </TableCell>
                </TableRow>
              );
            })}

            <TableRow className="bg-slate-50/80">
              <TableCell
                colSpan={7}
                className="text-xs text-right"
              >
                Subtotal
              </TableCell>
              <TableCell className="text-right text-xs font-medium">
                {formatNPR(purchase.subtotal)}
              </TableCell>
              <TableCell />
            </TableRow>

            <TableRow className="bg-slate-50/80">
              <TableCell
                colSpan={7}
                className="text-xs text-right"
              >
                Tax
              </TableCell>
              <TableCell className="text-right text-xs font-medium">
                {formatNPR(purchase.taxAmount)}
              </TableCell>
              <TableCell />
            </TableRow>

            <TableRow className="bg-slate-50/80">
              <TableCell
                colSpan={7}
                className="text-xs font-semibold text-right"
              >
                Grand Total
              </TableCell>
              <TableCell className="text-right text-sm font-semibold">
                {formatNPR(purchase.total)}
              </TableCell>
              <TableCell />
            </TableRow>
          </TableBody>
        </Table>
      </div>

      {/* Receive Dialog */}
      {receiveOpen && receiveTarget && (
        <PurchaseReceiveDialog
          open
          purchaseId={params.id}
          poItemId={receiveTarget.itemId}
          label={receiveTarget.label}
          remaining={receiveTarget.remaining}
          onOpenChange={setReceiveOpen}
          onReceived={async () => {
            await qc.refetchQueries({
              queryKey: ["purchase", params.id],
              exact: true,
            });

            await qc.invalidateQueries({
              queryKey: ["purchases"],
            });

            await qc.invalidateQueries({
              queryKey: ["inventory"],
            });

            await qc.invalidateQueries({
              queryKey: ["movements"],
            });
          }}
        />
      )}

      {/* Register Motorcycle Dialog */}
      {registerTarget && (
        <RegisterBikeDialog
          open
          purchaseId={params.id}
          poItemId={registerTarget.itemId}
          label={registerTarget.label}
          pending={registerTarget.pending}
          onOpenChange={(open) => {
            if (!open) setRegisterTarget(null);
          }}
          onRegistered={async () => {
            await qc.refetchQueries({
              queryKey: ["purchase", params.id],
              exact: true,
            });

            await qc.invalidateQueries({
              queryKey: ["purchases"],
            });

            await qc.invalidateQueries({
              queryKey: ["motorcycles"],
            });
          }}
        />
      )}

      {/* Purchase Action Confirmation */}
      <ConfirmDialog
        open={confirmAction !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmAction(null);
        }}
        title={
          confirmAction === "approve"
            ? "Approve this purchase order?"
            : confirmAction === "order"
              ? "Mark this purchase order as ordered?"
              : "Close this purchase order?"
        }
        description={
          confirmAction === "close" &&
          purchase.status === "PARTIAL_RECEIVED"
            ? "Closing a partial PO means the remaining units will not arrive."
            : undefined
        }
        confirmLabel={
          confirmAction === "approve"
            ? "Approve"
            : confirmAction === "order"
              ? "Mark as Ordered"
              : "Close Order"
        }
        destructive={confirmAction === "close"}
        loading={busy}
        onConfirm={() => {
          if (!confirmAction) return;

          setConfirmAction(null);

          if (confirmAction === "approve") {
            void changePurchaseStatus(
              "approve",
              "Purchase order approved"
            );
          }

          if (confirmAction === "order") {
            void changePurchaseStatus(
              "order",
              "Purchase order marked as ordered"
            );
          }

          if (confirmAction === "close") {
            void markCompleted();
          }
        }}
      />
    </div>
  );
}
