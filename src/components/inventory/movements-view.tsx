"use client";

// Stock movement ledger + manual stock adjustment dialog.

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { formatDateTime, humanize } from "@/lib/format";
import type { InventoryMovement, Product } from "@/lib/types";
import { DataTable } from "@/components/shared/data-table";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  ArrowDownToLine,
  ArrowUpFromLine,
  SlidersHorizontal,
} from "lucide-react";
import { toast } from "sonner";
import { ProductPicker } from "./product-picker";

const MOVEMENT_TYPES = [
  "PURCHASE_IN",
  "SALE_OUT",
  "SERVICE_USE",
  "ADJUST_IN",
  "ADJUST_OUT",
  "RETURN_IN",
];

function typeBadge(type: string) {
  const incoming = type.endsWith("_IN");
  return (
    <span
      className={
        "inline-flex items-center gap-1 rounded border px-1.5 py-0 text-[11px] font-medium whitespace-nowrap " +
        (incoming
          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
          : "border-red-200 bg-red-50 text-red-700")
      }
    >
      {incoming ? <ArrowDownToLine className="h-3 w-3" /> : <ArrowUpFromLine className="h-3 w-3" />}
      {humanize(type)}
    </span>
  );
}

// ============ Stock adjustment dialog ============

export function StockAdjustDialog({
  open,
  onOpenChange,
  product,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  product?: Product | null;
  onSaved?: () => void;
}) {
  const qc = useQueryClient();
  const [selected, setSelected] = useState<Product | null>(null);
  const [qty, setQty] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  // reset when opened
  useMemo(() => {
    if (open) {
      setSelected(product ?? null);
      setQty("");
      setReason("");
    }
  }, [open, product?.id]);

  const active = product ?? selected;
  const n = Math.trunc(Number(qty));
  const validQty = qty !== "" && isFinite(n) && n !== 0;
  const resulting = active ? active.stock + (validQty ? n : 0) : null;
  const wouldGoNegative = resulting !== null && resulting < 0;

  async function submit() {
    if (!active) return toast.error("Select a product first");
    if (!validQty) return toast.error("Enter a non-zero quantity (negative to deduct)");
    if (!reason.trim()) return toast.error("Reason is required for adjustments");
    if (wouldGoNegative) return toast.error("Adjustment would result in negative stock");

    setSaving(true);
    try {
      await api.post("/api/movements", {
        productId: active.id,
        quantity: n,
        reason: reason.trim(),
      });
      toast.success(`Stock adjusted: ${n > 0 ? "+" : ""}${n} ${active.unit} for ${active.name}`);
      qc.invalidateQueries({ queryKey: ["movements"] });
      qc.invalidateQueries({ queryKey: ["products"] });
      qc.invalidateQueries({ queryKey: ["product"] });
      onOpenChange(false);
      onSaved?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to adjust stock");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base">Stock Adjustment</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label className="text-xs">Product *</Label>
            {product ? (
              <div className="rounded-md border bg-slate-50 px-2.5 py-2">
                <p className="text-xs font-medium text-slate-800">{product.name}</p>
                <p className="font-mono text-[11px] text-muted-foreground">
                  {product.sku} · current stock: {product.stock} {product.unit}
                </p>
              </div>
            ) : (
              <ProductPicker value={selected} onChange={setSelected} />
            )}
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Quantity *</Label>
            <Input
              type="number"
              className="h-8 text-sm"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              placeholder="e.g. 5 to add, -3 to deduct"
            />
            {active && validQty && (
              <p className={"text-[11px] " + (wouldGoNegative ? "text-red-600" : "text-muted-foreground")}>
                {active.stock} → {resulting} {active.unit}
                {wouldGoNegative ? " — cannot go negative" : ""}
              </p>
            )}
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Reason *</Label>
            <Input
              className="h-8 text-sm"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Damaged units, cycle count correction"
            />
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button size="sm" className="h-8 text-xs" onClick={submit} disabled={saving || !active}>
            {saving ? "Saving..." : "Apply adjustment"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ============ Movements view ============

export function MovementsView() {
  const [typeFilter, setTypeFilter] = useState("all");
  const [adjustOpen, setAdjustOpen] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["movements"],
    queryFn: () => api.get<{ items: InventoryMovement[] }>("/api/movements?limit=500"),
  });

  const items = useMemo(
    () => (data?.items ?? []).filter((m) => typeFilter === "all" || m.type === typeFilter),
    [data, typeFilter]
  );

  return (
    <div>
      <PageHeader
        title="Stock Movements"
        description="Complete audit trail of every stock change — purchases, sales, service use and adjustments"
        actions={
          <Button size="sm" className="h-8 text-xs" onClick={() => setAdjustOpen(true)}>
            <SlidersHorizontal className="h-3.5 w-3.5 mr-1.5" /> Stock Adjustment
          </Button>
        }
      />

      <DataTable
        columns={[
          { key: "createdAt", header: "Date", render: (m) => <span className="text-xs whitespace-nowrap">{formatDateTime(m.createdAt)}</span> },
          {
            key: "product",
            header: "Product",
            render: (m) => (
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-800 truncate max-w-56">{m.product?.name ?? "—"}</p>
                {m.product && <p className="font-mono text-[11px] text-muted-foreground">{m.product.sku}</p>}
              </div>
            ),
          },
          { key: "type", header: "Type", render: (m) => typeBadge(m.type) },
          {
            key: "quantity",
            header: "Qty",
            className: "text-right",
            render: (m) => (
              <span className={"text-sm font-semibold tabular-nums " + (m.quantity > 0 ? "text-emerald-600" : "text-red-600")}>
                {m.quantity > 0 ? "+" : ""}
                {m.quantity}
              </span>
            ),
          },
          { key: "reference", header: "Reference", render: (m) => <span className="font-mono text-xs">{m.reference ?? "—"}</span> },
          { key: "userName", header: "User", render: (m) => <span className="text-xs">{m.userName ?? "—"}</span> },
          { key: "reason", header: "Reason", render: (m) => <span className="text-xs text-muted-foreground">{m.reason ?? "—"}</span> },
        ]}
        rows={items}
        loading={isLoading}
        searchable
        searchPlaceholder="Search product, reference or reason..."
        pageSize={15}
        emptyMessage="No stock movements recorded yet"
        emptyAction={
          <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setAdjustOpen(true)}>
            <SlidersHorizontal className="h-3.5 w-3.5 mr-1.5" /> Record an adjustment
          </Button>
        }
        toolbar={
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="h-8 w-44 text-xs"><SelectValue placeholder="Type" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs">All movement types</SelectItem>
              {MOVEMENT_TYPES.map((t) => (
                <SelectItem key={t} value={t} className="text-xs">{humanize(t)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />

      <StockAdjustDialog open={adjustOpen} onOpenChange={setAdjustOpen} />
    </div>
  );
}
