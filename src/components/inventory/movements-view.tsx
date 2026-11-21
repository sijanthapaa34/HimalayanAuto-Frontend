"use client";

// Stock movement ledger + manual stock adjustment dialog.

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, qs } from "@/lib/api";
import { formatDateTime, formatNPR, humanize } from "@/lib/format";
import type { CreateStockMovementRequest, Product, StockMovement, StockMovementType } from "@/lib/types";
import { pageItems, pageTotal, type PagedList } from "@/lib/pagination";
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
  ArrowLeftRight,
  ArrowDownToLine,
  ArrowUpFromLine,
  SlidersHorizontal,
} from "lucide-react";
import { toast } from "sonner";
import { ProductPicker } from "./product-picker";

const MOVEMENT_TYPES: StockMovementType[] = [
  "RECEIVE",
  "SALE",
  "ISSUE",
  "ADJUST",
  "DAMAGE",
  "TRANSFER",
  "RETURN",
];

const PAGE_SIZE = 20;

function typeBadge(type: StockMovementType, qtyDelta: number) {
  const incoming = qtyDelta > 0;
  const outgoing = qtyDelta < 0;
  return (
    <span
      className={
        "inline-flex items-center gap-1 rounded border px-1.5 py-0 text-[11px] font-medium whitespace-nowrap " +
        (incoming
          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
          : outgoing
            ? "border-red-200 bg-red-50 text-red-700"
            : "border-slate-200 bg-slate-50 text-slate-600")
      }
    >
      {incoming ? (
        <ArrowDownToLine className="h-3 w-3" />
      ) : outgoing ? (
        <ArrowUpFromLine className="h-3 w-3" />
      ) : (
        <ArrowLeftRight className="h-3 w-3" />
      )}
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
  const [selected, setSelected] = useState<Product | null>(product ?? null);
  const [qty, setQty] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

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

    const request: CreateStockMovementRequest = {
      itemId: active.id,
      movementType: "ADJUST",
      qtyDelta: n,
      reason: reason.trim(),
    };

    setSaving(true);
    try {
      await api.post("/api/stock-movements", request);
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
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");

  const { data, isLoading, isError: listFailed, error: listError } = useQuery({
    queryKey: ["movements", page, typeFilter, search],
    queryFn: () =>
    api.get<PagedList<StockMovement>>(
      `/api/stock-movements${qs({
        type: typeFilter === "all" ? undefined : typeFilter,
          search: search.trim(),
          page,
          size: PAGE_SIZE,
        })}`
      ),
  });

  const items = pageItems(data);
  const totalItems = pageTotal(data);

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

      {listFailed && (
        <p role="alert" className="mb-3 text-xs text-red-600">
          Could not load stock movements{listError instanceof Error ? `: ${listError.message}` : "."}
        </p>
      )}

      <DataTable
        columns={[
          { key: "createdAt", header: "Date", render: (m) => <span className="text-xs whitespace-nowrap">{formatDateTime(m.createdAt)}</span> },
          {
            key: "item",
            header: "Item",
            render: (m) => (
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-800 truncate max-w-56">{m.itemName}</p>
                <p className="font-mono text-[11px] text-muted-foreground">{m.itemSku}</p>
              </div>
            ),
          },
          { key: "movementType", header: "Type", render: (m) => typeBadge(m.movementType, m.qtyDelta) },
          {
            key: "qtyDelta",
            header: "Qty",
            className: "text-right",
            render: (m) => (
              <span className={"text-sm font-semibold tabular-nums " + (m.qtyDelta > 0 ? "text-emerald-600" : m.qtyDelta < 0 ? "text-red-600" : "text-slate-600")}>
                {m.qtyDelta > 0 ? "+" : ""}
                {m.qtyDelta}
              </span>
            ),
          },
          { key: "qtyAfter", header: "Stock", className: "text-right", render: (m) => <span className="text-xs tabular-nums">{m.qtyAfter}</span> },
          { key: "reference", header: "Reference", render: (m) => <span className="font-mono text-xs">{m.refDisplay ?? m.refType ?? "—"}</span> },
          { key: "userName", header: "User", render: (m) => <span className="text-xs">{m.userName ?? "—"}</span> },
          { key: "unitCost", header: "Unit cost", className: "text-right", render: (m) => <span className="text-xs tabular-nums">{m.unitCost == null ? "—" : formatNPR(m.unitCost)}</span> },
          { key: "reason", header: "Reason", render: (m) => <span className="text-xs text-muted-foreground">{m.reason ?? "—"}</span> },
        ]}
        rows={items}
        loading={isLoading}
        searchable
        searchValue={search}
        onSearchChange={(value) => { setSearch(value); setPage(0); }}
        searchPlaceholder="Search product, reference or reason..."
        pageSize={PAGE_SIZE}
        serverPagination={{ page, pageSize: PAGE_SIZE, totalItems, onPageChange: setPage }}
        emptyMessage={
          totalItems === 0 && (search.trim() !== "" || typeFilter !== "all")
            ? "No movements match the current filters"
            : "No stock movements recorded yet"
        }
        emptyAction={
          <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setAdjustOpen(true)}>
            <SlidersHorizontal className="h-3.5 w-3.5 mr-1.5" /> Record an adjustment
          </Button>
        }
        toolbar={
          <Select value={typeFilter} onValueChange={(value) => { setTypeFilter(value); setPage(0); }}>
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

      {adjustOpen && <StockAdjustDialog open onOpenChange={setAdjustOpen} />}
    </div>
  );
}
