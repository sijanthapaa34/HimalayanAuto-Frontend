"use client";

// Supplier directory (ADMIN/SERVICE).

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, qs } from "@/lib/api";
import { humanize } from "@/lib/format";
import type { Supplier } from "@/lib/types";
import { pageItems, pageTotal, type PagedList } from "@/lib/pagination";
import { DataTable } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import { Truck, CheckCircle2, PauseCircle, PackagePlus, Pencil, UserPlus } from "lucide-react";
import { toast } from "sonner";

interface SupplierRow extends Supplier {
  _count?: { purchases: number };
}

const SUPPLIER_CATEGORIES = ["MOTORCYCLE", "PARTS", "ACCESSORIES", "OIL", "GENERAL"];
const PAGE_SIZE = 12;

interface SupplierStatistics {
  total: number;
  active: number;
  inactive: number;
  purchaseOrders: number;
}

export function SupplierFormDialog({
  open,
  supplier,
  onOpenChange,
}: {
  open: boolean;
  supplier: SupplierRow | null;
  onOpenChange: (o: boolean) => void;
}) {
  const qc = useQueryClient();
  const [form, setForm] = useState<Partial<SupplierRow>>({});
  const [saving, setSaving] = useState(false);

  useMemo(() => {
    if (open) setForm(supplier ?? { status: "ACTIVE" });
  }, [open, supplier?.id]);

  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function save() {
    if (!form.name?.trim() || !form.phone?.trim()) {
      toast.error("Name and phone are required");
      return;
    }
    setSaving(true);
    try {
      if (supplier) {
        await api.patch(`/api/suppliers?id=${supplier.id}`, form);
        toast.success("Supplier updated");
      } else {
        await api.post("/api/suppliers", form);
        toast.success("Supplier created");
      }
      qc.invalidateQueries({ queryKey: ["suppliers"] });
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save supplier");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base">{supplier ? "Edit Supplier" : "Add Supplier"}</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2 space-y-1">
            <Label className="text-xs">Name *</Label>
            <Input className="h-8 text-sm" value={form.name ?? ""} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Himalayan Auto Distributors" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Company</Label>
            <Input className="h-8 text-sm" value={form.company ?? ""} onChange={(e) => set("company", e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Contact person</Label>
            <Input className="h-8 text-sm" value={form.contactPerson ?? ""} onChange={(e) => set("contactPerson", e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Phone *</Label>
            <Input className="h-8 text-sm font-mono" value={form.phone ?? ""} onChange={(e) => set("phone", e.target.value)} placeholder="98XXXXXXXX" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Email</Label>
            <Input className="h-8 text-sm" value={form.email ?? ""} onChange={(e) => set("email", e.target.value)} />
          </div>
          <div className="col-span-2 space-y-1">
            <Label className="text-xs">Address</Label>
            <Input className="h-8 text-sm" value={form.address ?? ""} onChange={(e) => set("address", e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Category</Label>
            <Select value={form.category ?? "__none"} onValueChange={(v) => set("category", v === "__none" ? "" : v)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Select" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__none" className="text-xs">— None —</SelectItem>
                {SUPPLIER_CATEGORIES.map((c) => (
                  <SelectItem key={c} value={c} className="text-xs">{humanize(c)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Status</Label>
            <Select value={form.status ?? "ACTIVE"} onValueChange={(v) => set("status", v)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ACTIVE" className="text-xs">Active</SelectItem>
                <SelectItem value="INACTIVE" className="text-xs">Inactive</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="col-span-2 space-y-1">
            <Label className="text-xs">Notes</Label>
            <Textarea className="text-sm min-h-14" value={form.notes ?? ""} onChange={(e) => set("notes", e.target.value)} placeholder="Payment terms, lead times..." />
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button size="sm" className="h-8 text-xs" onClick={save} disabled={saving}>
            {saving ? "Saving..." : supplier ? "Save changes" : "Create supplier"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function SuppliersView() {
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<SupplierRow | null>(null);
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");

  const { data, isLoading, isError: listFailed, error: listError } = useQuery({
    queryKey: ["suppliers", "page", page, search],
    queryFn: () =>
      api.get<PagedList<SupplierRow>>(
        `/api/suppliers${qs({ search: search.trim(), page, size: PAGE_SIZE })}`
      ),
  });

  const { data: stats, isError: statsFailed, error: statsError } = useQuery({
    queryKey: ["suppliers", "statistics"],
    queryFn: () => api.get<SupplierStatistics>("/api/suppliers/statistics"),
  });

  const items = pageItems(data);
  const totalItems = pageTotal(data);

  return (
    <div>
      <PageHeader
        title="Suppliers"
        description="Distributors and vendors for motorcycles, parts and accessories"
        actions={
          <Button size="sm" className="h-8 text-xs" onClick={() => { setEditing(null); setFormOpen(true); }}>
            <UserPlus className="h-3.5 w-3.5 mr-1.5" /> Add Supplier
          </Button>
        }
      />

      {statsFailed && (
        <p role="alert" className="mb-3 text-xs text-red-600">
          Could not load supplier statistics{statsError instanceof Error ? `: ${statsError.message}` : "."}
        </p>
      )}
      {listFailed && (
        <p role="alert" className="mb-3 text-xs text-red-600">
          Could not load suppliers{listError instanceof Error ? `: ${listError.message}` : "."}
        </p>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <StatCard label="Total Suppliers" value={stats?.total ?? "—"} icon={Truck} />
        <StatCard label="Active" value={stats?.active ?? "—"} icon={CheckCircle2} tone="success" />
        <StatCard label="Inactive" value={stats?.inactive ?? "—"} icon={PauseCircle} tone={(stats?.inactive ?? 0) > 0 ? "warning" : "default"} />
        <StatCard label="Purchase Orders" value={stats?.purchaseOrders ?? "—"} icon={PackagePlus} tone="brand" hint="Across all suppliers" />
      </div>

      <DataTable
        columns={[
          {
            key: "name",
            header: "Supplier",
            render: (s) => (
              <div>
                <p className="font-medium text-slate-800">{s.name}</p>
                {s.company && <p className="text-[11px] text-muted-foreground">{s.company}</p>}
              </div>
            ),
          },
          { key: "contactPerson", header: "Contact", render: (s) => <span className="text-xs">{s.contactPerson ?? "—"}</span> },
          { key: "phone", header: "Phone", render: (s) => <span className="font-mono text-xs">+977 {s.phone}</span> },
          { key: "email", header: "Email", render: (s) => <span className="text-xs">{s.email ?? "—"}</span> },
          { key: "category", header: "Category", render: (s) => <span className="text-xs">{s.category ? humanize(s.category) : "—"}</span> },
          {
            key: "purchases",
            header: "Purchases",
            className: "text-center",
            render: (s) => (
              <span className="inline-flex min-w-6 justify-center rounded border px-1.5 text-[11px] tabular-nums">
                {s._count?.purchases ?? 0}
              </span>
            ),
          },
          { key: "status", header: "Status", render: (s) => <StatusBadge value={s.status} /> },
          {
            key: "actions",
            header: "",
            className: "text-right w-20",
            render: (s) => (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-xs"
                onClick={(e) => {
                  e.stopPropagation();
                  setEditing(s);
                  setFormOpen(true);
                }}
              >
                <Pencil className="h-3 w-3 mr-1" /> Edit
              </Button>
            ),
          },
        ]}
        rows={items}
        loading={isLoading}
        searchable
        searchValue={search}
        onSearchChange={(value) => { setSearch(value); setPage(0); }}
        searchPlaceholder="Search suppliers..."
        pageSize={PAGE_SIZE}
        serverPagination={{ page, pageSize: PAGE_SIZE, totalItems, onPageChange: setPage }}
        emptyMessage={totalItems === 0 && search.trim() ? "No suppliers match your search" : "No suppliers yet"}
        emptyAction={
          <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => { setEditing(null); setFormOpen(true); }}>
            <UserPlus className="h-3.5 w-3.5 mr-1.5" /> Add first supplier
          </Button>
        }
      />

      <SupplierFormDialog open={formOpen} supplier={editing} onOpenChange={setFormOpen} />
    </div>
  );
}
