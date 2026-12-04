
"use client";

// Supplier directory (ADMIN/SERVICE).

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, qs } from "@/lib/api";
import type {
  Supplier,
  CreateSupplierRequest,
  UpdateSupplierRequest,
} from "@/lib/types";
import { pageItems, pageTotal, type PagedList } from "@/lib/pagination";
import { DataTable } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { PageHeader } from "@/components/shared/page-header";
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
import { Pencil, UserPlus } from "lucide-react";
import { toast } from "sonner";

interface SupplierRow extends Supplier {
  purchaseCount: number;
}

interface SupplierFormData {
  name: string;
  pan: string;
  phone: string;
  email: string;
  address: string;
  contactPerson: string;
  contactPhone: string;
  notes: string;
}

const EMPTY_FORM: SupplierFormData = {
  name: "",
  pan: "",
  phone: "",
  email: "",
  address: "",
  contactPerson: "",
  contactPhone: "",
  notes: "",
};

const PAGE_SIZE = 20;

export function SupplierFormDialog({
  open,
  supplier,
  onOpenChange,
}: {
  open: boolean;
  supplier: SupplierRow | null;
  onOpenChange: (open: boolean) => void;
}) {
  const qc = useQueryClient();

  const [form, setForm] = useState<SupplierFormData>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;

    if (supplier) {
      setForm({
        name: supplier.name ?? "",
        pan: supplier.pan ?? "",
        phone: supplier.phone ?? "",
        email: supplier.email ?? "",
        address: supplier.address ?? "",
        contactPerson: supplier.contactPerson ?? "",
        contactPhone: supplier.contactPhone ?? "",
        notes: supplier.notes ?? "",
      });
    } else {
      setForm({ ...EMPTY_FORM });
    }
  }, [open, supplier]);

  const set = (key: keyof SupplierFormData, value: string) => {
    setForm((current) => ({
      ...current,
      [key]: value,
    }));
  };

  async function save() {
    if (!form.name.trim() || !form.phone.trim()) {
      toast.error("Supplier name and phone are required");
      return;
    }

    setSaving(true);

    try {
      if (supplier) {
        const payload: UpdateSupplierRequest = {
          name: form.name.trim(),
          pan: form.pan.trim() || null,
          phone: form.phone.trim(),
          email: form.email.trim() || null,
          address: form.address.trim() || null,
          contactPerson: form.contactPerson.trim() || null,
          contactPhone: form.contactPhone.trim() || null,
          notes: form.notes.trim() || null,
        };

        await api.put(`/api/suppliers/${supplier.id}`, payload);
        toast.success("Supplier updated successfully");
      } else {
        const payload: CreateSupplierRequest = {
          name: form.name.trim(),
          pan: form.pan.trim() || null,
          phone: form.phone.trim(),
          email: form.email.trim() || null,
          address: form.address.trim() || null,
          contactPerson: form.contactPerson.trim() || null,
          contactPhone: form.contactPhone.trim() || null,
          notes: form.notes.trim() || null,
        };

        await api.post("/api/suppliers", payload);
        toast.success("Supplier created successfully");
      }

      await qc.invalidateQueries({ queryKey: ["suppliers"] });
      onOpenChange(false);
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : "Failed to save supplier"
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base">
            {supplier ? "Edit Supplier" : "Add Supplier"}
          </DialogTitle>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2 space-y-1">
            <Label className="text-xs">Supplier name *</Label>
            <Input
              className="h-8 text-sm"
              value={form.name}
              onChange={(e) => set("name", e.target.value)}
              placeholder="e.g. Himalayan Auto Distributors"
            />
          </div>

          <div className="space-y-1">
            <Label className="text-xs">PAN</Label>
            <Input
              className="h-8 text-sm"
              value={form.pan}
              onChange={(e) => set("pan", e.target.value)}
              placeholder="PAN number"
            />
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Phone *</Label>
            <Input
              className="h-8 text-sm font-mono"
              value={form.phone}
              onChange={(e) => set("phone", e.target.value)}
              placeholder="98XXXXXXXX"
            />
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Email</Label>
            <Input
              type="email"
              className="h-8 text-sm"
              value={form.email}
              onChange={(e) => set("email", e.target.value)}
              placeholder="supplier@example.com"
            />
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Contact person</Label>
            <Input
              className="h-8 text-sm"
              value={form.contactPerson}
              onChange={(e) => set("contactPerson", e.target.value)}
              placeholder="Contact person's name"
            />
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Contact phone</Label>
            <Input
              className="h-8 text-sm font-mono"
              value={form.contactPhone}
              onChange={(e) => set("contactPhone", e.target.value)}
              placeholder="98XXXXXXXX"
            />
          </div>

          <div className="col-span-2 space-y-1">
            <Label className="text-xs">Address</Label>
            <Input
              className="h-8 text-sm"
              value={form.address}
              onChange={(e) => set("address", e.target.value)}
              placeholder="Supplier address"
            />
          </div>

          <div className="col-span-2 space-y-1">
            <Label className="text-xs">Notes</Label>
            <Textarea
              className="text-sm min-h-14"
              value={form.notes}
              onChange={(e) => set("notes", e.target.value)}
              placeholder="Additional supplier information..."
            />
          </div>
        </div>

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
            onClick={save}
            disabled={saving}
          >
            {saving
              ? "Saving..."
              : supplier
                ? "Save changes"
                : "Create supplier"}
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

  const {
    data,
    isLoading,
    isError: listFailed,
    error: listError,
  } = useQuery({
    queryKey: ["suppliers", "page", page, search],
    queryFn: () =>
      api.get<PagedList<SupplierRow>>(
        `/api/suppliers${qs({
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
        title="Suppliers"
        description="Distributors and vendors for motorcycles, parts and accessories"
        actions={
          <Button
            size="sm"
            className="h-8 text-xs"
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            <UserPlus className="h-3.5 w-3.5 mr-1.5" />
            Add Supplier
          </Button>
        }
      />

      {listFailed && (
        <p role="alert" className="mb-3 text-xs text-red-600">
          Could not load suppliers
          {listError instanceof Error ? `: ${listError.message}` : "."}
        </p>
      )}

      <DataTable
        columns={[
          {
            key: "name",
            header: "Supplier",
            render: (s) => (
              <div>
                <p className="font-medium text-slate-800">{s.name}</p>
                {s.pan && (
                  <p className="text-[11px] text-muted-foreground">
                    PAN: {s.pan}
                  </p>
                )}
              </div>
            ),
          },
          {
            key: "contactPerson",
            header: "Contact",
            render: (s) => (
              <div>
                <p className="text-xs">{s.contactPerson ?? "—"}</p>
                {s.contactPhone && (
                  <p className="text-[11px] text-muted-foreground">
                    {s.contactPhone}
                  </p>
                )}
              </div>
            ),
          },
          {
            key: "phone",
            header: "Phone",
            render: (s) => (
              <span className="font-mono text-xs">+977 {s.phone}</span>
            ),
          },
          {
            key: "email",
            header: "Email",
            render: (s) => (
              <span className="text-xs">{s.email ?? "—"}</span>
            ),
          },
          {
            key: "purchases",
            header: "Purchases",
            className: "text-center",
            render: (s) => (
              <span className="inline-flex min-w-6 justify-center rounded border px-1.5 text-[11px] tabular-nums">
                {s.purchaseCount ?? 0}
              </span>
            ),
          },
          {
            key: "status",
            header: "Status",
            render: (s) => (
              <StatusBadge value={s.isActive ? "ACTIVE" : "INACTIVE"} />
            ),
          },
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
                <Pencil className="h-3 w-3 mr-1" />
                Edit
              </Button>
            ),
          },
        ]}
        rows={items}
        loading={isLoading}
        searchable
        searchValue={search}
        onSearchChange={(value) => {
          setSearch(value);
          setPage(0);
        }}
        searchPlaceholder="Search suppliers..."
        pageSize={PAGE_SIZE}
        serverPagination={{
          page,
          pageSize: PAGE_SIZE,
          totalItems,
          onPageChange: setPage,
        }}
        emptyMessage={
          totalItems === 0 && search.trim()
            ? "No suppliers match your search"
            : "No suppliers yet"
        }
        emptyAction={
          <Button
            size="sm"
            variant="outline"
            className="h-8 text-xs"
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            <UserPlus className="h-3.5 w-3.5 mr-1.5" />
            Add first supplier
          </Button>
        }
      />

      <SupplierFormDialog
        open={formOpen}
        supplier={editing}
        onOpenChange={setFormOpen}
      />
    </div>
  );
}
