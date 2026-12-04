
"use client";

// Purchase order creation and inventory receipt workflow.

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth, useNav } from "@/lib/store";
import { formatNPR, formatDate } from "@/lib/format";
import type {
  Purchase,
  PurchaseItem,
  Product,
  Motorcycle,
  SupplierSummary,
  PurchaseOrderRecord,
} from "@/lib/types";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  ShoppingCart,
  PackageCheck,
} from "lucide-react";
import { toast } from "sonner";

type PurchaseDetailItem = Omit<PurchaseItem, "product" | "motorcycle"> & {
  product: Product | null;
  motorcycle: Motorcycle | null;
};

type PurchaseDetail = Omit<Purchase, "supplier" | "items" | "payments"> & {
  supplier: SupplierSummary | null;
  items: PurchaseDetailItem[];
  paidAmount: number;
  subtotal: number;
  taxAmount: number;
};

function toPurchaseDetail(order: PurchaseOrderRecord): PurchaseDetail {
  const invoiceMatch = order.notes?.match(/(?:^|\n)Supplier invoice: ([^\n]+)/);
  const notes = order.notes?.replace(/(?:^|\n)Supplier invoice: [^\n]+/, "").trim();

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
    total: order.grandTotal,
    invoiceNumber: invoiceMatch?.[1],
    notes: notes || null,
    items: order.items.map((item) => ({
      id: item.id,
      purchaseId: order.id,
      productId: item.inventoryItemId,
      product: null,
      motorcycleId: item.isMotorcycle ? item.variantId : null,
      motorcycle: null,
      description: `${item.itemName ?? item.description}${item.itemSku ? ` · ${item.itemSku}` : ""}`,
      quantity: item.qty,
      receivedQty: item.qtyReceived,
      costPrice: item.unitCost,
      sellingPrice: 0,
      discount: 0,
      total: item.lineTotal,
    })),
    paidAmount: order.paidAmount,
    userName: order.createdByName,

    createdAt: order.createdAt,
  };
}

// ================= Receive dialog =================

interface ReceiveTarget {
  itemId: string;
  label: string;
  remaining: number;
}

function ReceiveDialog({
  open,
  target,
  purchaseNumber,
  onOpenChange,
  onReceived,
}: {
  open: boolean;
  target: ReceiveTarget | null;
  purchaseNumber: string;
  onOpenChange: (open: boolean) => void;
  onReceived: (received: Record<string, number>) => Promise<void>;
}) {
  const [qty, setQty] = useState(target ? String(target.remaining) : "");
  const [saving, setSaving] = useState(false);

  async function submit() {
    if (!target) return;

    const n = Math.trunc(Number(qty));

    if (!isFinite(n) || n < 1) {
      return toast.error("Enter a valid quantity");
    }

    if (n > target.remaining) {
      return toast.error(`Only ${target.remaining} remaining to receive`);
    }

    setSaving(true);

    try {
      await onReceived({ [target.itemId]: n });
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to receive items");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="text-base">Receive Stock</DialogTitle>
        </DialogHeader>

        {target && (
          <div className="space-y-3">
            <div className="rounded-md border bg-slate-50 px-2.5 py-2 text-xs">
              <p className="font-medium text-slate-800">{target.label}</p>
              <p className="text-[11px] text-muted-foreground">
                {purchaseNumber} · {target.remaining} remaining
              </p>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Receive quantity *</Label>
              <Input
                type="number"
                min="1"
                max={target.remaining}
                className="h-8 text-sm"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
              />
            </div>

            <p className="text-[11px] text-muted-foreground">
              The ordered cost price is applied to inventory when the stock is received.
            </p>
          </div>
        )}

        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            size="sm"
            className="h-8 text-xs"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            Cancel
          </Button>

          <Button
            size="sm"
            className="h-8 text-xs"
            onClick={submit}
            disabled={saving}
          >
            {saving ? "Receiving..." : "Receive"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ================= Existing purchase view =================

export function PurchaseDetailsView({
  params,
}: {
  params: Record<string, string>;
}) {
  const navigate = useNav((s) => s.navigate);
  const user = useAuth((s) => s.user);
  const qc = useQueryClient();

  const isNew = params.id === "new";

  const [receiveTarget, setReceiveTarget] = useState<ReceiveTarget | null>(null);
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [busy, setBusy] = useState(false);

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
  const canManage = user?.role === "ADMIN" || user?.role === "SERVICE";

  const paidTotal = purchase?.paidAmount ?? 0;
  const due = purchase ? Math.max(0, purchase.total - paidTotal) : 0;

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
        const entries = Object.entries(received).filter(([, qty]) => qty > 0);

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
      qc.invalidateQueries({ queryKey: ["purchase", params.id] });
      qc.invalidateQueries({ queryKey: ["purchases"] });
      qc.invalidateQueries({ queryKey: ["inventory"] });
      qc.invalidateQueries({ queryKey: ["products"] });
      qc.invalidateQueries({ queryKey: ["movements"] });
    }
  }

  async function receiveItems(received: Record<string, number>) {
    await patchAction({ action: "receive", received });
    toast.success("Stock updated");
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
        e instanceof Error ? e.message : "Failed to receive items"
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
        e instanceof Error ? e.message : "Failed to complete purchase"
      );
    } finally {
      setBusy(false);
    }
  }

  async function changePurchaseStatus(action: "approve" | "order", message: string) {
    setBusy(true);
    try {
      await patchAction({ action });
      toast.success(message);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update purchase status");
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

  return (
    <div>
      <PageHeader
        title={purchase.number}
        description={`${purchase.supplier?.name ?? "No supplier"} · ${formatDate(purchase.date)}${
          purchase.invoiceNumber ? ` · Invoice ${purchase.invoiceNumber}` : ""
        }`}
        onBack={() => navigate("purchases")}
        actions={
          <>
            <StatusBadge value={purchase.status} />
            <StatusBadge value={purchase.paymentStatus} />

            {canManage && ["DRAFT", "SUBMITTED"].includes(purchase.status) && (
              <Button
                size="sm"
                className="h-8 text-xs"
                onClick={() => void changePurchaseStatus("approve", "Purchase order approved")}
                disabled={busy}
              >
                Approve
              </Button>
            )}

            {canManage && purchase.status === "APPROVED" && (
              <Button
                size="sm"
                className="h-8 text-xs"
                onClick={() => void changePurchaseStatus("order", "Purchase order placed")}
                disabled={busy}
              >
                Place Order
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

            {canManage && purchase.status === "RECEIVED" && (
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                onClick={markCompleted}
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
        <Card className="border shadow-none">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Supplier</CardTitle>
          </CardHeader>
          <CardContent className="text-xs space-y-1.5">
            <p className="font-medium text-slate-800 text-sm">
              {purchase.supplier?.name ?? "—"}
            </p>

            {purchase.supplier?.phone && (
              <p className="font-mono">+977 {purchase.supplier.phone}</p>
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

        <Card className="border shadow-none">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Order Summary</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
            <div>
              <p className="text-[11px] text-muted-foreground">Date</p>
              <p className="font-medium">{formatDate(purchase.date)}</p>
            </div>

            <div>
              <p className="text-[11px] text-muted-foreground">Recorded by</p>
              <p className="font-medium">{purchase.userName ?? "—"}</p>
            </div>

            <div>
  <p className="text-[11px] text-muted-foreground">Subtotal</p>
  <p className="font-medium">
    {formatNPR(purchase.subtotal)}
  </p>
</div>

<div>
  <p className="text-[11px] text-muted-foreground">Tax</p>
  <p className="font-medium">
    {formatNPR(purchase.taxAmount)}
  </p>
</div>

<div>
  <p className="text-[11px] text-muted-foreground">Grand Total</p>
  <p className="font-semibold">
    {formatNPR(purchase.total)}
  </p>
</div>

            <div>
              <p className="text-[11px] text-muted-foreground">Paid</p>
              <p className="font-medium text-emerald-700">
                {formatNPR(paidTotal)}
              </p>
            </div>

            <div>
              <p className="text-[11px] text-muted-foreground">Due</p>
              <p
                className={
                  "font-medium " +
                  (due > 0 ? "text-red-600" : "text-emerald-700")
                }
              >
                {formatNPR(due)}
              </p>
            </div>

            <div>
              <p className="text-[11px] text-muted-foreground">Payment</p>
              <StatusBadge value={purchase.paymentStatus} />
            </div>
          </CardContent>
        </Card>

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
              <p className="text-muted-foreground">No notes.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="rounded-md border bg-white overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="bg-slate-50/80">
              <TableHead className="text-xs">Item</TableHead>
              <TableHead className="text-xs text-center">Ordered</TableHead>
              <TableHead className="text-xs text-center">Received</TableHead>
              <TableHead className="text-xs text-right">Unit Cost</TableHead>
              <TableHead className="text-xs text-right">Line Total</TableHead>
              <TableHead className="text-xs text-right" />
            </TableRow>
          </TableHeader>

          <TableBody>
            {purchase.items.map((item) => {
              const rem = remaining(item);

              const label =
                item.product?.name ??
                (item.motorcycle
                  ? `${item.motorcycle.brandName} ${item.motorcycle.modelName} ${item.motorcycle.year}`
                  : item.description ?? "Item");

              const sub =
                item.product?.sku ??
                (item.motorcycle ? `VIN ${item.motorcycle.vin}` : "");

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

                  <TableCell className="text-right text-xs">
                    {formatNPR(item.costPrice)}
                  </TableCell>

                  <TableCell className="text-right text-xs font-medium">
                    {formatNPR(item.total)}
                  </TableCell>

                  <TableCell className="text-right">
                    {rem > 0 &&
                      !["CANCELLED", "CLOSED"].includes(purchase.status) && (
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
                  </TableCell>
                </TableRow>
              );
            })}

            <TableRow className="bg-slate-50/80">
              <TableCell colSpan={4} className="text-xs text-right">
                Subtotal
              </TableCell>
              <TableCell className="text-right text-xs font-medium">
                {formatNPR(purchase.subtotal)}
              </TableCell>
              <TableCell />
            </TableRow>

            <TableRow className="bg-slate-50/80">
              <TableCell colSpan={4} className="text-xs text-right">
                Tax
              </TableCell>
              <TableCell className="text-right text-xs font-medium">
                {formatNPR(purchase.taxAmount)}
              </TableCell>
              <TableCell />
            </TableRow>

            <TableRow className="bg-slate-50/80">
              <TableCell colSpan={4} className="text-xs font-semibold text-right">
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

      {receiveOpen && receiveTarget && (
        <ReceiveDialog
          open
          target={receiveTarget}
          purchaseNumber={purchase.number}
          onOpenChange={setReceiveOpen}
          onReceived={receiveItems}
        />
      )}
    </div>
  );
}
