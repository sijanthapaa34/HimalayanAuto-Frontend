"use client";

// Purchase order creation and inventory receipt workflow.

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, qs } from "@/lib/api";
import { useNav } from "@/lib/store";
import { formatNPR, formatDate, todayISO } from "@/lib/format";
import type {
  Purchase,
  PurchaseItem,
  Product,
  Motorcycle,
  Supplier,
  PurchaseOrderRecord,
} from "@/lib/types";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ShoppingCart,
  PackageCheck,
  Trash2,
  Plus,
  Bike,
} from "lucide-react";
import { toast } from "sonner";
import { ProductPicker } from "./product-picker";

type PurchaseDetailItem = Omit<PurchaseItem, "product" | "motorcycle"> & {
  product: Product | null;
  motorcycle: Motorcycle | null;
};

type PurchaseDetail = Omit<Purchase, "supplier" | "items" | "payments"> & {
  supplier: Supplier | null;
  items: PurchaseDetailItem[];
  paidAmount: number;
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
      status: "ACTIVE",
    },
    date: order.expectedDelivery ?? order.poDate,
    status: order.status,
    paymentStatus:
      order.paidAmount >= order.grandTotal
        ? "PAID"
        : order.paidAmount > 0
          ? "PARTIAL"
          : "UNPAID",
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

// ================= New purchase form =================

interface DraftItem {
  key: string;
  kind: "product" | "motorcycle";
  productId: string | null;
  motorcycleId: string | null;
  label: string;
  sub: string;
  quantity: string;
  costPrice: string;
}

let draftKey = 0;
function nextKey() {
  draftKey += 1;
  return `item-${draftKey}`;
}

function PurchaseCreateForm() {
  const navigate = useNav((s) => s.navigate);
  const qc = useQueryClient();

  const [supplierId, setSupplierId] = useState("");
  const [date, setDate] = useState(todayISO());
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [notes, setNotes] = useState("");
  const [drafts, setDrafts] = useState<DraftItem[]>([]);
  const [saving, setSaving] = useState(false);

  const suppliersQ = useQuery({
    queryKey: ["suppliers"],
    queryFn: () => api.get<Array<Pick<Supplier, "id" | "name">>>("/api/suppliers"),
  });
  const bikesQ = useQuery({
    queryKey: ["motorcycles", "IN_TRANSIT"],
    queryFn: () => api.get<{ items: Motorcycle[] }>(`/api/motorcycles${qs({ status: "IN_TRANSIT" })}`),
  });

  const addProductRow = () =>
    setDrafts((d) => [
      ...d,
      { key: nextKey(), kind: "product", productId: null, motorcycleId: null, label: "", sub: "", quantity: "1", costPrice: "" },
    ]);

  const addMotorcycleRow = () =>
    setDrafts((d) => [
      ...d,
      { key: nextKey(), kind: "motorcycle", productId: null, motorcycleId: null, label: "", sub: "", quantity: "1", costPrice: "" },
    ]);

  const patchDraft = (key: string, patch: Partial<DraftItem>) =>
    setDrafts((d) => d.map((it) => (it.key === key ? { ...it, ...patch } : it)));

  const removeDraft = (key: string) => setDrafts((d) => d.filter((it) => it.key !== key));

  const grandTotal = useMemo(
    () =>
      drafts.reduce((s, it) => s + (Number(it.quantity) || 0) * (Number(it.costPrice) || 0), 0),
    [drafts]
  );

  const readyItems = drafts.filter(
    (it) => (it.kind === "product" && it.productId) || (it.kind === "motorcycle" && it.motorcycleId)
  );

  async function save() {
    if (!supplierId) {
      toast.error("Select a supplier");
      return;
    }
    if (readyItems.length === 0) {
      toast.error("Add at least one item (product or motorcycle)");
      return;
    }
    for (const it of drafts) {
      if (!Number.isInteger(Number(it.quantity)) || Number(it.quantity) < 1) {
        toast.error(`Quantity for "${it.label || "item"}" must be at least 1`);
        return;
      }
      if (it.costPrice === "" || isNaN(Number(it.costPrice)) || Number(it.costPrice) <= 0) {
        toast.error(`Enter a valid cost price for "${it.label || "item"}"`);
        return;
      }
    }
    setSaving(true);
    try {
      const order = await api.post<PurchaseOrderRecord>("/api/purchase-orders", {
        supplierId,
        expectedDelivery: date ? new Date(`${date}T00:00:00`).toISOString() : null,
        notes: [invoiceNumber ? `Supplier invoice: ${invoiceNumber}` : "", notes].filter(Boolean).join("\n") || null,
        items: readyItems.map((it) => ({
          inventoryItemId: it.kind === "product" ? it.productId : null,
          isMotorcycle: it.kind === "motorcycle",
          variantId: it.kind === "motorcycle" ? it.motorcycleId : null,
          description: it.label,
          qty: Number(it.quantity) || 0,
          unitCost: Number(it.costPrice) || 0,
        })),
      });
      toast.success(`Purchase ${order.poNo} created`);
      qc.invalidateQueries({ queryKey: ["purchases"] });
      navigate("purchase-details", { id: order.id });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to create purchase");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Record Purchase"
        description="Create a supplier order — stock is added when items are received"
        onBack={() => navigate("purchases")}
        actions={
          <>
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => navigate("purchases")} disabled={saving}>
              Cancel
            </Button>
            <Button size="sm" className="h-8 text-xs" onClick={save} disabled={saving}>
              <ShoppingCart className="h-3.5 w-3.5 mr-1.5" /> {saving ? "Saving..." : "Save Purchase"}
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 mb-4">
        <Card className="border shadow-none lg:col-span-2">
          <CardHeader className="pb-2"><CardTitle className="text-sm">Order Details</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Supplier</Label>
              <Select value={supplierId} onValueChange={setSupplierId}>
                <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Select supplier" /></SelectTrigger>
                <SelectContent>
                  {(suppliersQ.data ?? []).map((s) => (
                    <SelectItem key={s.id} value={s.id} className="text-xs">{s.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Expected delivery</Label>
              <Input type="date" className="h-8 text-sm" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Supplier invoice no.</Label>
              <Input className="h-8 text-sm font-mono" value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} placeholder="As printed on supplier bill" />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label className="text-xs">Notes</Label>
              <Textarea className="text-sm min-h-14" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Freight, terms, expected delivery..." />
            </div>
          </CardContent>
        </Card>
        <Card className="border shadow-none">
          <CardHeader className="pb-2"><CardTitle className="text-sm">Summary</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            <div className="flex justify-between"><span className="text-muted-foreground">Line items</span><span className="font-medium">{drafts.length}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Units ordered</span><span className="font-medium">{drafts.reduce((s, d) => s + (Number(d.quantity) || 0), 0)}</span></div>
            <Separator />
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Grand total</span>
              <span className="font-semibold">{formatNPR(grandTotal)}</span>
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" size="sm" className="h-8 text-xs flex-1" onClick={addProductRow}>
                <Plus className="h-3.5 w-3.5 mr-1" /> Product row
              </Button>
              <Button variant="outline" size="sm" className="h-8 text-xs flex-1" onClick={addMotorcycleRow}>
                <Bike className="h-3.5 w-3.5 mr-1" /> Motorcycle row
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {drafts.length === 0 ? (
        <EmptyState
          icon={ShoppingCart}
          title="No items yet"
          description="Add product rows for parts & accessories, or motorcycle rows for bikes in transit."
          action={
            <div className="flex gap-2">
              <Button size="sm" variant="outline" className="h-8 text-xs" onClick={addProductRow}>
                <Plus className="h-3.5 w-3.5 mr-1.5" /> Add product
              </Button>
              <Button size="sm" variant="outline" className="h-8 text-xs" onClick={addMotorcycleRow}>
                <Bike className="h-3.5 w-3.5 mr-1.5" /> Add motorcycle (in transit)
              </Button>
            </div>
          }
        />
      ) : (
        <div className="rounded-md border bg-white overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50/80">
                <TableHead className="text-xs">Item</TableHead>
                <TableHead className="text-xs w-20">Qty</TableHead>
                <TableHead className="text-xs w-32">Cost price</TableHead>
                <TableHead className="text-xs text-right w-28">Line total</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {drafts.map((it) => (
                <TableRow key={it.key}>
                  <TableCell className="py-2 min-w-64">
                    {it.kind === "product" ? (
                      <div className="w-72">
                        <ProductPicker
                          value={
                            it.productId
                              ? ({
                                  id: it.productId,
                                  name: it.label,
                                  sku: it.sub,
                                  stock: 0,
                                  unit: "pcs",
                                  costPrice: Number(it.costPrice) || 0,
                                } as Product)
                              : null
                          }
                          onChange={(p) => {
                            if (!p) {
                              patchDraft(it.key, { productId: null, label: "", sub: "" });
                              return;
                            }
                            patchDraft(it.key, {
                              productId: p.id,
                              label: p.name,
                              sub: p.sku,
                              costPrice: it.costPrice || String(p.costPrice),
                            });
                          }}
                        />
                      </div>
                    ) : (
                      <Select
                        value={it.motorcycleId ?? ""}
                        onValueChange={(id) => {
                          const bike = (bikesQ.data?.items ?? []).find((b) => b.id === id);
                          patchDraft(it.key, {
                            motorcycleId: id,
                            label: bike ? `${bike.brand} ${bike.model} ${bike.year}` : "",
                            sub: bike ? `VIN ${bike.vin}` : "",
                            costPrice: it.costPrice || String(bike?.costPrice ?? ""),
                            quantity: "1",
                          });
                        }}
                      >
                        <SelectTrigger className="h-9 text-xs w-72"><SelectValue placeholder="Select motorcycle in transit" /></SelectTrigger>
                        <SelectContent>
                          {(bikesQ.data?.items ?? []).length === 0 && (
                            <div className="px-3 py-2 text-xs text-muted-foreground">No motorcycles in transit</div>
                          )}
                          {(bikesQ.data?.items ?? []).map((b) => (
                            <SelectItem key={b.id} value={b.id} className="text-xs">
                              {b.brand} {b.model} {b.year} — {b.vin}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </TableCell>
                  <TableCell>
                    <Input
                      type="number"
                      min="1"
                      className="h-8 text-sm"
                      value={it.quantity}
                      disabled={it.kind === "motorcycle"}
                      onChange={(e) => patchDraft(it.key, { quantity: e.target.value })}
                    />
                  </TableCell>
                  <TableCell>
                    <Input type="number" min="0" className="h-8 text-sm" value={it.costPrice} onChange={(e) => patchDraft(it.key, { costPrice: e.target.value })} />
                  </TableCell>
                  <TableCell className="text-right text-xs font-medium">
                    {formatNPR((Number(it.quantity) || 0) * (Number(it.costPrice) || 0))}
                  </TableCell>
                  <TableCell>
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => removeDraft(it.key)} aria-label="Remove row">
                      <Trash2 className="h-3.5 w-3.5 text-red-500" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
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
  onOpenChange: (o: boolean) => void;
  onReceived: (received: Record<string, number>) => Promise<void>;
}) {
  const [qty, setQty] = useState(target ? String(target.remaining) : "");
  const [saving, setSaving] = useState(false);

  async function submit() {
    if (!target) return;
    const n = Math.trunc(Number(qty));
    if (!isFinite(n) || n < 1) return toast.error("Enter a valid quantity");
    if (n > target.remaining) return toast.error(`Only ${target.remaining} remaining to receive`);
    setSaving(true);
    try {
      await onReceived({ [target.itemId]: n });
      onOpenChange(false);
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
              <Input type="number" min="0" max={target.remaining} className="h-8 text-sm" value={qty} onChange={(e) => setQty(e.target.value)} />
            </div>
            <p className="text-[11px] text-muted-foreground">
              The ordered cost price is applied to inventory when the stock is received.
            </p>
          </div>
        )}
        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button size="sm" className="h-8 text-xs" onClick={submit} disabled={saving}>
            {saving ? "Receiving..." : "Receive"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ================= Existing purchase view =================

export function PurchaseDetailsView({ params }: { params: Record<string, string> }) {
  const navigate = useNav((s) => s.navigate);
  const qc = useQueryClient();

  const isNew = params.id === "new";
  const [receiveTarget, setReceiveTarget] = useState<ReceiveTarget | null>(null);
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["purchase", params.id],
    queryFn: async () => toPurchaseDetail(await api.get<PurchaseOrderRecord>(`/api/purchase-orders/${params.id}`)),
    enabled: !isNew && !!params.id,
  });

  const purchase = data;

  const remaining = (item: PurchaseDetail["items"][number]) => item.quantity - item.receivedQty;
  const allReceived = !!purchase && purchase.items.length > 0 && purchase.items.every((i) => remaining(i) === 0);
  const canReceive =
    !!purchase && !allReceived && !["CANCELLED", "CLOSED"].includes(purchase.status);
  const paidTotal = purchase?.paidAmount ?? 0;
  const due = purchase ? Math.max(0, purchase.total - paidTotal) : 0;

  async function patchAction(body: Record<string, unknown>) {
    const action = body.action;
    let order = await api.get<PurchaseOrderRecord>(`/api/purchase-orders/${params.id}`);
    if (action === "receive") {
      const received = body.received as Record<string, number>;
      const entries = Object.entries(received).filter(([, qty]) => qty > 0);
      for (const [poItemId, qtyReceived] of entries) {
        order = await api.post<PurchaseOrderRecord>(`/api/purchase-orders/${params.id}/receive`, {
          poItemId,
          qtyReceived,
        });
      }
    } else if (action === "close") {
      order = await api.post<PurchaseOrderRecord>(`/api/purchase-orders/${params.id}/close`, {});
    } else {
      throw new Error("This purchase action is not supported by the purchase-order API");
    }
    qc.invalidateQueries({ queryKey: ["purchase", params.id] });
    qc.invalidateQueries({ queryKey: ["purchases"] });
    qc.invalidateQueries({ queryKey: ["inventory"] });
    qc.invalidateQueries({ queryKey: ["products"] });
    qc.invalidateQueries({ queryKey: ["movements"] });
    return toPurchaseDetail(order);
  }

  async function receiveItems(
    received: Record<string, number>
  ) {
    try {
      await patchAction({ action: "receive", received });
      toast.success("Stock updated");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to receive items");
      throw e;
    }
  }

  async function receiveAll() {
    if (!purchase) return;
    const received: Record<string, number> = {};
    for (const it of purchase.items) {
      if (remaining(it) > 0) received[it.id] = remaining(it);
    }
    if (Object.keys(received).length === 0) return;
    setBusy(true);
    try {
      await patchAction({ action: "receive", received });
      toast.success("Stock updated — all items received");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to receive items");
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
      toast.error(e instanceof Error ? e.message : "Failed to complete purchase");
    } finally {
      setBusy(false);
    }
  }

  if (isNew) return <PurchaseCreateForm />;

  if (isLoading) {
    return <div className="p-6 text-sm text-muted-foreground">Loading purchase...</div>;
  }
  if (!purchase) {
    return (
      <EmptyState
        icon={ShoppingCart}
        title="Purchase not found"
        description="The requested purchase order does not exist."
        action={
          <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => navigate("purchases")}>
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
            {canReceive && (
              <Button variant="outline" size="sm" className="h-8 text-xs" onClick={receiveAll} disabled={busy}>
                <PackageCheck className="h-3.5 w-3.5 mr-1.5" /> Receive All
              </Button>
            )}
            {purchase.status === "RECEIVED" && (
              <Button variant="outline" size="sm" className="h-8 text-xs" onClick={markCompleted} disabled={busy}>
                <PackageCheck className="h-3.5 w-3.5 mr-1.5" /> Close Order
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 mb-4">
        <Card className="border shadow-none">
          <CardHeader className="pb-2"><CardTitle className="text-sm">Supplier</CardTitle></CardHeader>
          <CardContent className="text-xs space-y-1.5">
            <p className="font-medium text-slate-800 text-sm">{purchase.supplier?.name ?? "—"}</p>
            {purchase.supplier?.phone && <p className="font-mono">+977 {purchase.supplier.phone}</p>}
            {purchase.supplier?.contactPerson && <p className="text-muted-foreground">Contact: {purchase.supplier.contactPerson}</p>}
            {purchase.supplier?.address && <p className="text-muted-foreground">{purchase.supplier.address}</p>}
          </CardContent>
        </Card>
        <Card className="border shadow-none">
          <CardHeader className="pb-2"><CardTitle className="text-sm">Order Summary</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
            <div><p className="text-[11px] text-muted-foreground">Date</p><p className="font-medium">{formatDate(purchase.date)}</p></div>
            <div><p className="text-[11px] text-muted-foreground">Recorded by</p><p className="font-medium">{purchase.userName ?? "—"}</p></div>
            <div><p className="text-[11px] text-muted-foreground">Total</p><p className="font-semibold">{formatNPR(purchase.total)}</p></div>
            <div><p className="text-[11px] text-muted-foreground">Paid</p><p className="font-medium text-emerald-700">{formatNPR(paidTotal)}</p></div>
            <div><p className="text-[11px] text-muted-foreground">Due</p><p className={"font-medium " + (due > 0 ? "text-red-600" : "text-emerald-700")}>{formatNPR(due)}</p></div>
            <div><p className="text-[11px] text-muted-foreground">Payment</p><StatusBadge value={purchase.paymentStatus} /></div>
          </CardContent>
        </Card>
        <Card className="border shadow-none">
          <CardHeader className="pb-2"><CardTitle className="text-sm">Notes</CardTitle></CardHeader>
          <CardContent className="text-xs space-y-2">
            {purchase.notes && (
              <div className="rounded bg-amber-50 border border-amber-200 p-2 text-slate-700">
                <span className="font-medium">Notes: </span>{purchase.notes}
              </div>
            )}
            {!purchase.notes && <p className="text-muted-foreground">No notes.</p>}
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
            {purchase.items.map((it) => {
              const rem = remaining(it);
              const label =
                it.product?.name ??
                (it.motorcycle ? `${it.motorcycle.brand} ${it.motorcycle.model} ${it.motorcycle.year}` : it.description ?? "Item");
              const sub = it.product?.sku ?? (it.motorcycle ? `VIN ${it.motorcycle.vin}` : "");
              return (
                <TableRow key={it.id}>
                  <TableCell className="py-2">
                    <p className="text-xs font-medium text-slate-800">{label}</p>
                    {sub && <p className="font-mono text-[11px] text-muted-foreground">{sub}</p>}
                  </TableCell>
                  <TableCell className="text-center text-xs tabular-nums">{it.quantity}</TableCell>
                  <TableCell className="text-center text-xs tabular-nums">
                    <span className={rem === 0 ? "text-emerald-700 font-medium" : "text-amber-700 font-medium"}>
                      {it.receivedQty}
                    </span>
                    {rem > 0 && <span className="text-[11px] text-muted-foreground"> · {rem} left</span>}
                  </TableCell>
                  <TableCell className="text-right text-xs">{formatNPR(it.costPrice)}</TableCell>
                  <TableCell className="text-right text-xs font-medium">{formatNPR(it.total)}</TableCell>
                  <TableCell className="text-right">
                    {rem > 0 && !["CANCELLED", "CLOSED"].includes(purchase.status) && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 text-xs"
                        onClick={() => {
                          setReceiveTarget({
                            itemId: it.id,
                            label,
                            remaining: rem,
                          });
                          setReceiveOpen(true);
                        }}
                      >
                        <PackageCheck className="h-3 w-3 mr-1" /> Receive
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
            <TableRow className="bg-slate-50/80">
              <TableCell colSpan={4} className="text-xs font-semibold text-right">Grand Total</TableCell>
              <TableCell className="text-right text-sm font-semibold">{formatNPR(purchase.total)}</TableCell>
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
