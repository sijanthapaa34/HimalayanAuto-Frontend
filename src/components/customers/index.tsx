"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, qs } from "@/lib/api";
import { useNav } from "@/lib/store";
import { pageItems, pageTotal, type PagedList } from "@/lib/pagination";
import { DataTable } from "@/components/shared/data-table";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/empty-state";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { formatNepalDate, humanize } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Users, UserPlus, Pencil, Trash2 } from "lucide-react";
import {
  CUSTOMER_TYPES,
  type CreateCustomerRequest,
  type Customer,
  type CustomerType,
  type UpdateCustomerRequest,
} from "@/lib/types";

const PROVINCES = [
  "Bagmati",
  "Gandaki",
  "Koshi",
  "Lumbini",
  "Madhesh",
  "Karnali",
  "Sudurpashchim",
];

const PAGE_SIZE = 12;

function isCustomerType(value: string): value is CustomerType {
  return CUSTOMER_TYPES.some((type) => type === value);
}

export function CustomersView() {
  const navigate = useNav((s) => s.navigate);
  const qc = useQueryClient();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");

  const {
    data: customerPage,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["customers", page, search],
    queryFn: () =>
      api.get<PagedList<Customer>>(
        `/api/customers${qs({ search: search.trim(), page, size: PAGE_SIZE })}`
      ),
  });

  const customers = pageItems(customerPage);
  const totalCustomers = pageTotal(customerPage);

  return (
    <div>
      <PageHeader
        title="Customer Directory"
        description="Manage customers, their vehicles and purchase history"
        actions={
          <Button size="sm" className="h-8 text-xs" onClick={() => { setEditing(null); setFormOpen(true); }}>
            <UserPlus className="h-3.5 w-3.5 mr-1.5" /> Add Customer
          </Button>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <StatCard label="Total Customers" value={totalCustomers} icon={Users} />
        <StatCard
          label="Corporate (this page)"
          value={customers.filter((c) => c.type === "CORPORATE").length}
          icon={Users}
          tone="brand"
        />
        <StatCard
          label="Individual (this page)"
          value={customers.filter((c) => c.type === "INDIVIDUAL").length}
          icon={Users}
        />
        <StatCard
          label="Foreign tourists (this page)"
          value={customers.filter((c) => c.type === "FOREIGN_TOURIST").length}
          icon={UserPlus}
        />
      </div>

      {isError ? (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-md border p-4 text-sm text-red-600">
          <span>
            Could not load customers
            {error instanceof Error ? `: ${error.message}` : "."}
          </span>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            Retry
          </Button>
        </div>
      ) : (
        <DataTable<Customer>
          columns={[
            {
              key: "name",
              header: "Customer",
              render: (c) => (
                <div>
                  <p className="font-medium text-slate-800">{c.name}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {humanize(c.type)} · since {formatNepalDate(c.createdAt)}
                  </p>
                </div>
              ),
            },
            {
              key: "phone",
              header: "Phone",
              render: (c) => (
                <span className="font-mono text-xs">+977 {c.phone}</span>
              ),
            },
            {
              key: "address",
              header: "Address",
              render: (c) => (
                <span className="text-xs">
                  {[c.address, c.city, c.district, c.province].filter(Boolean).join(", ") || "—"}
                </span>
              ),
            },
            {
              key: "actions",
              header: "",
              className: "text-right w-24",
              render: (c) => (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={(e) => {
                    e.stopPropagation();
                    navigate("customer-details", { id: c.id });
                  }}
                >
                  View
                </Button>
              ),
            },
          ]}
          rows={customers}
          loading={isLoading}
          searchable
          searchValue={search}
          onSearchChange={(value) => {
            setSearch(value);
            setPage(0);
          }}
          searchPlaceholder="Search name, phone or email..."
          serverPagination={{
            page,
            pageSize: PAGE_SIZE,
            totalItems: totalCustomers,
            onPageChange: setPage,
          }}
          emptyMessage="No customers found"
          emptyAction={
            <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setFormOpen(true)}>
              <UserPlus className="h-3.5 w-3.5 mr-1.5" /> Add first customer
            </Button>
          }
          onRowClick={(c) => navigate("customer-details", { id: c.id })}
        />
      )}

      <CustomerFormDialog
        open={formOpen}
        customer={editing}
        onOpenChange={setFormOpen}
        onSaved={() => {
          qc.invalidateQueries({ queryKey: ["customers"] });
        }}
      />
    </div>
  );
}

/**
 * Wrapper that remounts the inner form with a key so state resets
 * cleanly each time the dialog opens (React-recommended key-reset pattern).
 */
export function CustomerFormDialog(props: {
  open: boolean;
  customer: Customer | null;
  onOpenChange: (o: boolean) => void;
  onSaved?: (c: Customer) => void;
}) {
  const key = props.open ? `open-${props.customer?.id ?? "new"}` : "closed";
  return <CustomerFormDialogInner key={key} {...props} />;
}

function CustomerFormDialogInner({
  open,
  customer,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  customer: Customer | null;
  onOpenChange: (o: boolean) => void;
  onSaved?: (c: Customer) => void;
}) {
  const qc = useQueryClient();
  const [form, setForm] = useState<Partial<Customer>>(
    customer ?? { type: "INDIVIDUAL" }
  );

  const save = useMutation({
    mutationFn: async () => {
      if (!form.name?.trim()) throw new Error("Customer name is required");

      if (customer) {
        const request: UpdateCustomerRequest = {
          name: form.name.trim(),
          email: form.email?.trim() ?? "",
          address: form.address?.trim() ?? "",
          wardNo: form.wardNo?.trim() ?? "",
          city: form.city?.trim() ?? "",
          district: form.district?.trim() ?? "",
          province: form.province?.trim() ?? "",
          type: form.type ?? "INDIVIDUAL",
          panOrVat: form.panOrVat?.trim() ?? "",
          notes: form.notes?.trim() ?? "",
        };
        return api.put<Customer>(`/api/customers/${customer.id}`, request);
      }
      const phone = form.phone?.trim() ?? "";
      if (!phone) throw new Error("Phone number is required");
      const request: CreateCustomerRequest = {
        name: form.name.trim(),
        phone,
        email: form.email?.trim() || null,
        address: form.address?.trim() || null,
        wardNo: form.wardNo?.trim() || null,
        city: form.city?.trim() || null,
        district: form.district?.trim() || null,
        province: form.province?.trim() || null,
        type: form.type ?? "INDIVIDUAL",
        panOrVat: form.panOrVat?.trim() || null,
        notes: form.notes?.trim() || null,
      };
      return api.post<Customer>("/api/customers", request);
    },
    onSuccess: (savedCustomer) => {
      toast.success(customer ? "Customer updated" : "Customer created");
      onOpenChange(false);
      qc.invalidateQueries({ queryKey: ["customers"] });
      if (customer) {
        qc.invalidateQueries({ queryKey: ["customer", customer.id] });
      }
      onSaved?.(savedCustomer);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed to save"),
  });

  const setField = <K extends keyof Customer>(key: K, value: Customer[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base">{customer ? "Edit Customer" : "Add New Customer"}</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2 space-y-1">
            <Label className="text-xs">Full name / Business name *</Label>
            <Input className="h-8 text-sm" value={form.name ?? ""} onChange={(e) => setField("name", e.target.value)} placeholder="e.g. Rajesh Karki" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Phone (+977) *</Label>
            <Input
              className="h-8 text-sm"
              value={form.phone ?? ""}
              onChange={(e) => setField("phone", e.target.value)}
              placeholder="98XXXXXXXX"
              disabled={!!customer}
            />
            {customer && (
              <p className="text-[10px] text-muted-foreground">
                Phone number cannot be changed from this form.
              </p>
            )}
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Email</Label>
            <Input className="h-8 text-sm" value={form.email ?? ""} onChange={(e) => setField("email", e.target.value)} placeholder="optional" />
          </div>
          <div className="col-span-2 space-y-1">
            <Label className="text-xs">Address</Label>
            <Input className="h-8 text-sm" value={form.address ?? ""} onChange={(e) => setField("address", e.target.value)} placeholder="Street / locality" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Province</Label>
            <Select value={form.province ?? ""} onValueChange={(v) => setField("province", v)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Select" /></SelectTrigger>
              <SelectContent>
                {PROVINCES.map((p) => (
                  <SelectItem key={p} value={p} className="text-xs">{p}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">District</Label>
            <Input className="h-8 text-sm" value={form.district ?? ""} onChange={(e) => setField("district", e.target.value)} placeholder="e.g. Kaski" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">City / Municipality</Label>
            <Input className="h-8 text-sm" value={form.city ?? ""} onChange={(e) => setField("city", e.target.value)} placeholder="e.g. Pokhara Metropolitan" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Ward</Label>
            <Input className="h-8 text-sm" value={form.wardNo ?? ""} onChange={(e) => setField("wardNo", e.target.value)} placeholder="e.g. 8" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Customer type</Label>
            <Select
              value={form.type ?? "INDIVIDUAL"}
              onValueChange={(v) => {
                if (isCustomerType(v)) setField("type", v);
              }}
            >
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {CUSTOMER_TYPES.map((type) => (
                  <SelectItem key={type} value={type} className="text-xs">
                    {humanize(type)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="col-span-2 space-y-1">
            <Label className="text-xs">PAN / VAT number</Label>
            <Input className="h-8 text-sm" value={form.panOrVat ?? ""} onChange={(e) => setField("panOrVat", e.target.value)} placeholder="For corporate customers" />
          </div>
          <div className="col-span-2 space-y-1">
            <Label className="text-xs">Notes</Label>
            <Textarea className="text-sm min-h-16" value={form.notes ?? ""} onChange={(e) => setField("notes", e.target.value)} placeholder="Internal notes (optional)" />
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => onOpenChange(false)} disabled={save.isPending}>
            Cancel
          </Button>
          <Button size="sm" className="h-8 text-xs" onClick={() => save.mutate()} disabled={save.isPending}>
            {save.isPending ? "Saving..." : customer ? "Save changes" : "Create customer"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function CustomerDetailsView({ params }: { params: Record<string, string> }) {
  const navigate = useNav((s) => s.navigate);
  const qc = useQueryClient();
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const {
    data: customer,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ["customer", params.id],
    queryFn: () => api.get<Customer>(`/api/customers/${params.id}`),
    enabled: !!params.id,
  });

  const deleteCustomer = useMutation({
    mutationFn: () => api.del<void>(`/api/customers/${params.id}`),
    onSuccess: () => {
      toast.success("Customer deleted");
      setDeleteOpen(false);
      qc.invalidateQueries({ queryKey: ["customers"] });
      qc.removeQueries({ queryKey: ["customer", params.id] });
      navigate("customers");
    },
    onError: (deleteError) =>
      toast.error(
        deleteError instanceof Error
          ? deleteError.message
          : "Failed to delete customer"
      ),
  });

  if (isLoading) {
    return <div className="p-6 text-sm text-muted-foreground">Loading customer...</div>;
  }
  if (isError || !customer) {
    return (
      <EmptyState
        title={isError ? "Could not load customer" : "Customer not found"}
        description={
          error instanceof Error
            ? error.message
            : "The requested customer does not exist."
        }
        action={
          <Button
            size="sm"
            variant="outline"
            onClick={() => navigate("customers")}
          >
            Back to customers
          </Button>
        }
      />
    );
  }

  return (
    <div>
      <PageHeader
        title={customer.name}
        description={`${humanize(customer.type)} customer · Registered ${formatNepalDate(customer.createdAt)}`}
        onBack={() => navigate("customers")}
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              onClick={() => setEditOpen(true)}
            >
              <Pencil className="h-3.5 w-3.5 mr-1.5" /> Edit
            </Button>
            <Button
              variant="destructive"
              size="sm"
              className="h-8 text-xs"
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 className="h-3.5 w-3.5 mr-1.5" /> Delete
            </Button>
          </>
        }
      />

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Customer information</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
          <div>
            <span className="text-muted-foreground">Phone: </span>
            <span className="font-mono">{customer.phone}</span>
          </div>
          <div>
            <span className="text-muted-foreground">Email: </span>
            {customer.email || "—"}
          </div>
          <div>
            <span className="text-muted-foreground">Type: </span>
            {humanize(customer.type)}
          </div>
          <div>
            <span className="text-muted-foreground">PAN / VAT: </span>
            {customer.panOrVat || "—"}
          </div>
          <div className="sm:col-span-2">
            <span className="text-muted-foreground">Address: </span>
            {[
              customer.address,
              customer.wardNo ? `Ward ${customer.wardNo}` : null,
              customer.city,
              customer.district,
              customer.province,
            ]
              .filter(Boolean)
              .join(", ") || "—"}
          </div>
          <div>
            <span className="text-muted-foreground">SMS consent: </span>
            {customer.consentSms ? "Yes" : "No"}
          </div>
          <div>
            <span className="text-muted-foreground">Email consent: </span>
            {customer.consentEmail ? "Yes" : "No"}
          </div>
          <div>
            <span className="text-muted-foreground">Acquisition source: </span>
            {customer.acquisitionSource || "—"}
          </div>
          {customer.notes && (
            <div className="rounded border bg-amber-50 p-2 text-slate-700 sm:col-span-2">
              <span className="font-medium">Notes: </span>
              {customer.notes}
            </div>
          )}
        </CardContent>
      </Card>

      <CustomerFormDialog
        open={editOpen}
        customer={customer}
        onOpenChange={setEditOpen}
      />
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete ${customer.name}?`}
        description="This removes the customer from the active directory. Existing records are retained."
        confirmLabel="Delete customer"
        destructive
        loading={deleteCustomer.isPending}
        onConfirm={() => deleteCustomer.mutate()}
      />
    </div>
  );
}
