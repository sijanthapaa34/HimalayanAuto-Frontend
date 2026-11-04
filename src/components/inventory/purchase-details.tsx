"use client";

// Purchase order details — full-page create form, receiving workflow and payments.

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, qs } from "@/lib/api";
import { useNav } from "@/lib/store";
import { formatNPR, formatDate, formatDateTime, todayISO } from "@/lib/format";
import type { Purchase, PurchaseItem, Product, Motorcycle, Supplier, Payment } from "@/lib/types";
import { PAYMENT_METHODS } from "@/lib/types";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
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
  Banknote,
  Trash2,
  Plus,
  Bike,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { humanize } from "@/lib/format";
import { ProductPicker } from "./product-picker";

type PurchaseDetailItem = Omit<PurchaseItem, "product" | "motorcycle"> & {
  product: Product | null;
  motorcycle: Motorcycle | null;
};

type PurchaseDetail = Omit<Purchase, "supplier" | "items" | "payments"> & {
  supplier: Supplier | null;
  items: PurchaseDetailItem[];
  payments: Payment[];
};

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
  sellingPrice: string;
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
    queryFn: () => api.get<{ items: Supplier[] }>("/api/suppliers"),
  });
  const bikesQ = useQuery({
    queryKey: ["motorcycles", "IN_TRANSIT"],
    queryFn: () => api.get<{ items: Motorcycle[] }>(`/api/motorcycles${qs({ status: "IN_TRANSIT" })}`),
  });

  const addProductRow = () =>
    setDrafts((d) => [
      ...d,
      { key: nextKey(), kind: "product", productId: null, motorcycleId: null, label: "", sub: "", quantity: "1", costPrice: "", sellingPrice: "" },
    ]);

  const addMotorcycleRow = () =>
    setDrafts((d) => [
      ...d,
      { key: nextKey(), kind: "motorcycle", productId: null, motorcycleId: null, label: "", sub: "", quantity: "1", costPrice: "", sellingPrice: "" },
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
    if (readyItems.length === 0) {
      toast.error("Add at least one item (product or motorcycle)");
      return;
    }
    for (const it of drafts) {
      if (Number(it.quantity) < 1) {
        toast.error(`Quantity for "${it.label || "item"}" must be at least 1`);
        return;
      }
      if (it.costPrice === "" || isNaN(Number(it.costPrice)) || Number(it.costPrice) < 0) {
        toast.error(`Enter a valid cost price for "${it.label || "item"}"`);
        return;
      }
    }
    setSaving(true);
    try {
      const res = await api.post<{ purchase: Purchase }>("/api/purchases", {
        supplierId: supplierId || null,
        date,
        invoiceNumber: invoiceNumber || null,
        notes: notes || null,
        items: readyItems.map((it) => ({
          productId: it.kind === "product" ? it.productId : null,
          motorcycleId: it.kind === "motorcycle" ? it.motorcycleId : null,
          quantity: Number(it.quantity) || 0,
          costPrice: Number(it.costPrice) || 0,
          sellingPrice: Number(it.sellingPrice) || 0,
        })),
      });
      toast.success(`Purchase ${res.purchase.number} created`);
      qc.invalidateQueries({ queryKey: ["purchases"] });
      navigate("purchase-details", { id: res.purchase.id });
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
              <Select value={supplierId || "__none"} onValueChange={(v) => setSupplierId(v === "__none" ? "" : v)}>
                <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Select supplier" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none" className="text-xs">— None —</SelectItem>
                  {(suppliersQ.data?.items ?? []).map((s) => (
                    <SelectItem key={s.id} value={s.id} className="text-xs">{s.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Date</Label>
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
                <TableHead className="text-xs w-32">Selling price</TableHead>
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
                                  sellingPrice: Number(it.sellingPrice) || 0,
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
                              sellingPrice: it.sellingPrice || String(p.sellingPrice),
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
                            sellingPrice: it.sellingPrice || String(bike?.sellingPrice ?? ""),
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
                  <TableCell>
                    <Input type="number" min="0" className="h-8 text-sm" value={it.sellingPrice} onChange={(e) => patchDraft(it.key, { sellingPrice: e.target.value })} />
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
  costPrice: string;
  sellingPrice: string;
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
  onReceived: (received: Record<string, number>, prices: Record<string, { costPrice: number; sellingPrice: number }>) => Promise<void>;
}) {
  const [qty, setQty] = useState("");
  const [cost, setCost] = useState("");
  const [selling, setSelling] = useState("");
  const [saving, setSaving] = useState(false);

  useMemo(() => {
    if (open && target) {
      setQty(String(target.remaining));
      setCost(target.costPrice);
      setSelling(target.sellingPrice);
    }
  }, [open, target?.itemId]);

  async function submit() {
    if (!target) return;
    const n = Math.trunc(Number(qty));
    if (!isFinite(n) || n < 0) return toast.error("Enter a valid quantity");
    if (n > target.remaining) return toast.error(`Only ${target.remaining} remaining to receive`);
    setSaving(true);
    try {
      const prices: Record<string, { costPrice: number; sellingPrice: number }> = {};
      if (cost !== "" && Number(cost) !== Number(target.costPrice)) {
        prices[target.itemId] = { ...(prices[target.itemId] ?? {}), costPrice: Number(cost) };
      }
      if (selling !== "" && Number(selling) !== Number(target.sellingPrice)) {
        prices[target.itemId] = { ...(prices[target.itemId] ?? {}), sellingPrice: Number(selling) };
      }
      await onReceived({ [target.itemId]: n }, prices);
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
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Cost price (Rs.)</Label>
                <Input type="number" min="0" className="h-8 text-sm" value={cost} onChange={(e) => setCost(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Selling price (Rs.)</Label>
                <Input type="number" min="0" className="h-8 text-sm" value={selling} onChange={(e) => setSelling(e.target.value)} />
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Prices update the catalogue when changed. Stock is added the moment you confirm.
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

// ================= Payment dialog =================

function PaymentDialog({
  open,
  onOpenChange,
  due,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  due: number;
  onSubmit: (amount: number, method: string, reference: string) => Promise<void>;
}) {
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("CASH");
  const [reference, setReference] = useState("");
  const [saving, setSaving] = useState(false);

  useMemo(() => {
    if (open) {
      setAmount(due > 0 ? String(due) : "");
      setMethod("CASH");
      setReference("");
    }
  }, [open, due]);

  async function submit() {
    const n = Number(amount);
    if (!isFinite(n) || n <= 0) return toast.error("Enter a valid amount");
    setSaving(true);
    try {
      await onSubmit(n, method, reference);
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="text-base">Record Payment</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="rounded-md border bg-slate-50 px-2.5 py-2 text-xs flex justify-between">
            <span className="text-muted-foreground">Outstanding due</span>
            <span className="font-semibold">{formatNPR(due)}</span>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Amount (Rs.) *</Label>
            <Input type="number" min="0" className="h-8 text-sm" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Method *</Label>
            <Select value={method} onValueChange={setMethod}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {PAYMENT_METHODS.map((m) => (
                  <SelectItem key={m} value={m} className="text-xs">{humanize(m)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Reference</Label>
            <Input className="h-8 text-sm font-mono" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Cheque / txn number" />
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button size="sm" className="h-8 text-xs" onClick={submit} disabled={saving}>
            {saving ? "Saving..." : "Record payment"}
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
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["purchase", params.id],
    queryFn: () => api.get<{ purchase: PurchaseDetail }>(`/api/purchase-details?id=${params.id}`),
    enabled: !isNew && !!params.id,
  });

  const purchase = data?.purchase;

  const remaining = (item: PurchaseDetail["items"][number]) => item.quantity - item.receivedQty;
  const allReceived = !!purchase && purchase.items.length > 0 && purchase.items.every((i) => remaining(i) === 0);
  const canReceive =
    !!purchase && !allReceived && !["CANCELLED", "COMPLETED"].includes(purchase.status);
  const paidTotal = purchase?.payments?.reduce((s, p) => s + p.amount, 0) ?? 0;
  const due = purchase ? Math.max(0, purchase.total - paidTotal) : 0;

  async function patchAction(body: Record<string, unknown>) {
    const res = await api.patch<{ purchase: PurchaseDetail }>(`/api/purchase-details?id=${params.id}`, body);
    qc.invalidateQueries({ queryKey: ["purchase", params.id] });
    qc.invalidateQueries({ queryKey: ["purchases"] });
    qc.invalidateQueries({ queryKey: ["products"] });
    qc.invalidateQueries({ queryKey: ["motorcycles"] });
    qc.invalidateQueries({ queryKey: ["movements"] });
    return res.purchase;
  }

  async function receiveItems(
    received: Record<string, number>,
    prices: Record<string, { costPrice: number; sellingPrice: number }>
  ) {
    try {
      await patchAction({ action: "receive", received, prices: Object.keys(prices).length > 0 ? prices : undefined });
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
      await patchAction({ action: "receive", received: {}, complete: true });
      toast.success("Purchase marked as completed");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to complete purchase");
    } finally {
      setBusy(false);
    }
  }

  async function cancelPurchase() {
    try {
      await patchAction({ action: "cancel" });
      toast.success("Purchase cancelled");
      setCancelOpen(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to cancel purchase");
    }
  }

  async function recordPayment(amount: number, method: string, reference: string) {
    try {
      await patchAction({ action: "record-payment", amount, method, reference: reference || null });
      toast.success("Payment recorded");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to record payment");
      throw e;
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
                <PackageCheck className="h-3.5 w-3.5 mr-1.5" /> Mark Completed
              </Button>
            )}
            {purchase.status !== "CANCELLED" && (
              <Button size="sm" className="h-8 text-xs" onClick={() => setPaymentOpen(true)} disabled={due === 0 && paidTotal > 0}>
                <Banknote className="h-3.5 w-3.5 mr-1.5" /> Record Payment
              </Button>
            )}
            {canReceive && (
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs text-red-600 hover:text-red-700"
                onClick={() => setCancelOpen(true)}
              >
                <X className="h-3.5 w-3.5 mr-1.5" /> Cancel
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
          <CardHeader className="pb-2"><CardTitle className="text-sm">Payments & Notes</CardTitle></CardHeader>
          <CardContent className="text-xs space-y-2">
            {(purchase.payments ?? []).length === 0 ? (
              <p className="text-muted-foreground">No payments recorded.</p>
            ) : (
              <div className="max-h-24 overflow-y-auto space-y-1.5">
                {(purchase.payments ?? []).map((pay) => (
                  <div key={pay.id} className="flex items-center justify-between rounded border px-2 py-1">
                    <span className="font-mono text-[11px]">{pay.number}</span>
                    <span className="font-medium">{formatNPR(pay.amount)}</span>
                    <span className="text-[11px] text-muted-foreground">{humanize(pay.method)} · {formatDate(pay.date)}</span>
                  </div>
                ))}
              </div>
            )}
            {purchase.notes && (
              <div className="rounded bg-amber-50 border border-amber-200 p-2 text-slate-700">
                <span className="font-medium">Notes: </span>{purchase.notes}
              </div>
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
                    {rem > 0 && !["CANCELLED", "COMPLETED"].includes(purchase.status) && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 text-xs"
                        onClick={() => {
                          setReceiveTarget({
                            itemId: it.id,
                            label,
                            remaining: rem,
                            costPrice: String(it.costPrice),
                            sellingPrice: String(it.sellingPrice),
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

      <ReceiveDialog
        open={receiveOpen}
        target={receiveTarget}
        purchaseNumber={purchase.number}
        onOpenChange={setReceiveOpen}
        onReceived={receiveItems}
      />
      <PaymentDialog
        open={paymentOpen}
        onOpenChange={setPaymentOpen}
        due={due}
        onSubmit={recordPayment}
      />
      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title="Cancel this purchase?"
        description={`${purchase.number} will be marked cancelled. Items already received remain in stock.`}
        confirmLabel="Cancel purchase"
        destructive
        onConfirm={cancelPurchase}
      />
    </div>
  );
}
