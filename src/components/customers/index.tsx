"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, qs } from "@/lib/api";
import { useNav, useAuth } from "@/lib/store";
import { DataTable } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { ImagePlaceholder } from "@/components/shared/image-placeholder";
import { EmptyState } from "@/components/shared/empty-state";
import { formatNPR, formatDate, humanize } from "@/lib/format";
import { can } from "@/lib/permissions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";
import {
  Users,
  UserPlus,
  Phone,
  Bike,
  Receipt,
  Wrench,
  ArrowLeft,
  Pencil,
  Wallet,
  CalendarDays,
} from "lucide-react";
import type { Customer, Sale, JobCard, VehicleOwnership, ServiceAppointment } from "@/lib/types";

const PROVINCES = [
  "Bagmati",
  "Gandaki",
  "Koshi",
  "Lumbini",
  "Madhesh",
  "Karnali",
  "Sudurpashchim",
];

interface CustomerRow extends Customer {
  _count?: { sales: number; jobCards: number; motorcycles: number };
}

export function CustomersView() {
  const navigate = useNav((s) => s.navigate);
  const qc = useQueryClient();
  const user = useAuth((s) => s.user);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["customers"],
    queryFn: () => api.get<{ items: CustomerRow[] }>("/api/customers"),
  });

  const customers = data?.items ?? [];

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
        <StatCard label="Total Customers" value={customers.length} icon={Users} />
        <StatCard
          label="Business Accounts"
          value={customers.filter((c) => c.type === "BUSINESS").length}
          icon={Users}
          tone="brand"
        />
        <StatCard
          label="Individual"
          value={customers.filter((c) => c.type !== "BUSINESS").length}
          icon={Users}
        />
        <StatCard label="Registered This View" value={customers.length > 0 ? customers[0].createdAt?.slice(0, 10) : "—"} icon={UserPlus} hint="Latest registration" />
      </div>

      <DataTable
        columns={[
          {
            key: "name",
            header: "Customer",
            render: (c) => (
              <div>
                <p className="font-medium text-slate-800">{c.name}</p>
                <p className="text-[11px] text-muted-foreground">{c.type === "BUSINESS" ? "Business" : "Individual"} · since {formatDate(c.createdAt)}</p>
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
          { key: "address", header: "Address", render: (c) => <span className="text-xs">{c.address ?? "—"}, {c.district ?? ""}</span> },
          { key: "motorcycles", header: "Vehicles", className: "text-center", render: (c) => <Badge variant="outline" className="text-[11px]">{c._count?.motorcycles ?? 0}</Badge> },
          { key: "sales", header: "Purchases", className: "text-center", render: (c) => <Badge variant="outline" className="text-[11px]">{c._count?.sales ?? 0}</Badge> },
          { key: "jobCards", header: "Services", className: "text-center", render: (c) => <Badge variant="outline" className="text-[11px]">{c._count?.jobCards ?? 0}</Badge> },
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
        searchPlaceholder="Search name or phone..."
        pageSize={12}
        emptyMessage="No customers found"
        emptyAction={
          <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setFormOpen(true)}>
            <UserPlus className="h-3.5 w-3.5 mr-1.5" /> Add first customer
          </Button>
        }
        onRowClick={(c) => navigate("customer-details", { id: c.id })}
      />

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
  const [form, setForm] = useState<Partial<Customer>>(customer ?? { type: "INDIVIDUAL" });
  const [saving, setSaving] = useState(false);

  const save = useMutation({
    mutationFn: async () => {
      if (!form.name?.trim() || !form.phone?.trim()) throw new Error("Name and phone are required");
      if (customer) {
        await api.patch(`/api/customer-details?id=${customer.id}`, form);
      } else {
        await api.post("/api/customers", form);
      }
    },
    onSuccess: () => {
      toast.success(customer ? "Customer updated" : "Customer created");
      onOpenChange(false);
      qc.invalidateQueries({ queryKey: ["customers"] });
      onSaved?.(form as Customer);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed to save"),
  });

  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base">{customer ? "Edit Customer" : "Add New Customer"}</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2 space-y-1">
            <Label className="text-xs">Full name / Business name *</Label>
            <Input className="h-8 text-sm" value={form.name ?? ""} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Rajesh Karki" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Phone (+977) *</Label>
            <Input className="h-8 text-sm" value={form.phone ?? ""} onChange={(e) => set("phone", e.target.value)} placeholder="98XXXXXXXX" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Email</Label>
            <Input className="h-8 text-sm" value={form.email ?? ""} onChange={(e) => set("email", e.target.value)} placeholder="optional" />
          </div>
          <div className="col-span-2 space-y-1">
            <Label className="text-xs">Address</Label>
            <Input className="h-8 text-sm" value={form.address ?? ""} onChange={(e) => set("address", e.target.value)} placeholder="Street / locality" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Province</Label>
            <Select value={form.province ?? ""} onValueChange={(v) => set("province", v)}>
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
            <Input className="h-8 text-sm" value={form.district ?? ""} onChange={(e) => set("district", e.target.value)} placeholder="e.g. Kaski" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Municipality</Label>
            <Input className="h-8 text-sm" value={form.municipality ?? ""} onChange={(e) => set("municipality", e.target.value)} placeholder="e.g. Pokhara Metropolitan" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Ward</Label>
            <Input className="h-8 text-sm" value={form.ward ?? ""} onChange={(e) => set("ward", e.target.value)} placeholder="e.g. 8" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Customer type</Label>
            <Select value={form.type ?? "INDIVIDUAL"} onValueChange={(v) => set("type", v)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="INDIVIDUAL" className="text-xs">Individual</SelectItem>
                <SelectItem value="BUSINESS" className="text-xs">Business</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="col-span-2 space-y-1">
            <Label className="text-xs">Notes</Label>
            <Textarea className="text-sm min-h-16" value={form.notes ?? ""} onChange={(e) => set("notes", e.target.value)} placeholder="Internal notes (optional)" />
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

interface CustomerDetail extends Customer {
  motorcycles: (VehicleOwnership & { motorcycle: { brand: string; model: string; year: number; color: string; vin: string; id: string; status: string } })[];
  sales: Sale[];
  jobCards: JobCard[];
  appointments: ServiceAppointment[];
}

export function CustomerDetailsView({ params }: { params: Record<string, string> }) {
  const navigate = useNav((s) => s.navigate);
  const user = useAuth((s) => s.user);
  const [editOpen, setEditOpen] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["customer", params.id],
    queryFn: () => api.get<{ customer: CustomerDetail }>(`/api/customer-details?id=${params.id}`),
    enabled: !!params.id,
  });

  const c = data?.customer;
  const totalSpent = (c?.sales ?? []).filter((s) => s.status !== "CANCELLED").reduce((sum, s) => sum + s.total, 0);
  const outstanding = (c?.sales ?? [])
    .filter((s) => s.status !== "CANCELLED")
    .reduce((sum, s) => sum + (s.total - s.paidAmount), 0);

  if (isLoading) {
    return <div className="p-6 text-sm text-muted-foreground">Loading customer...</div>;
  }
  if (!c) {
    return <EmptyState title="Customer not found" description="The requested customer does not exist." action={<Button size="sm" variant="outline" onClick={() => navigate("customers")}>Back to customers</Button>} />;
  }

  return (
    <div>
      <PageHeader
        title={c.name}
        description={`${c.type === "BUSINESS" ? "Business" : "Individual"} customer · Registered ${formatDate(c.createdAt)}`}
        onBack={() => navigate("customers")}
        actions={
          <>
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setEditOpen(true)}>
              <Pencil className="h-3.5 w-3.5 mr-1.5" /> Edit
            </Button>
            {can(user, "record_payments") && (
              <Button size="sm" className="h-8 text-xs" onClick={() => navigate("pos")}>
                <Receipt className="h-3.5 w-3.5 mr-1.5" /> New Sale
              </Button>
            )}
          </>
        }
      />

      {/* Overview stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <StatCard label="Total Purchases" value={formatNPR(totalSpent)} icon={Wallet} tone="brand" />
        <StatCard label="Service Visits" value={c.jobCards.length} icon={Wrench} />
        <StatCard label="Vehicles Owned" value={c.motorcycles.filter((o) => !o.endDate).length} icon={Bike} />
        <StatCard
          label="Outstanding Payments"
          value={formatNPR(outstanding)}
          icon={Phone}
          tone={outstanding > 0 ? "danger" : "success"}
        />
      </div>

      <Tabs defaultValue="overview" className="space-y-3">
        <TabsList className="h-8">
          <TabsTrigger value="overview" className="text-xs h-7">Overview</TabsTrigger>
          <TabsTrigger value="vehicles" className="text-xs h-7">Vehicles ({c.motorcycles.length})</TabsTrigger>
          <TabsTrigger value="sales" className="text-xs h-7">Sales ({c.sales.length})</TabsTrigger>
          <TabsTrigger value="service" className="text-xs h-7">Service History ({c.jobCards.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm">Contact Information</CardTitle></CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-y-2 gap-x-6 text-xs">
              <div><span className="text-muted-foreground">Phone:</span> <span className="font-mono">+977 {c.phone}</span></div>
              <div><span className="text-muted-foreground">Email:</span> {c.email ?? "—"}</div>
              <div><span className="text-muted-foreground">Address:</span> {c.address ?? "—"}</div>
              <div>
                <span className="text-muted-foreground">Location:</span>{" "}
                {[c.municipality, c.district, c.province].filter(Boolean).join(", ") || "—"}
                {c.ward ? ` (Ward ${c.ward})` : ""}
              </div>
              {c.notes && (
                <div className="col-span-full mt-1 rounded bg-amber-50 border border-amber-200 p-2 text-slate-700">
                  <span className="font-medium">Notes: </span>{c.notes}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="vehicles">
          {c.motorcycles.length === 0 ? (
            <EmptyState icon={Bike} title="No vehicles on record" description="Vehicles appear here after a motorcycle purchase or service visit." />
          ) : (
            <div className="grid sm:grid-cols-2 gap-3">
              {c.motorcycles.map((o) => (
                <Card key={o.id} className="cursor-pointer hover:border-slate-300" onClick={() => navigate("motorcycle-details", { id: o.motorcycle.id })}>
                  <CardContent className="p-3 flex gap-3">
                    <ImagePlaceholder kind="motorcycle" className="h-16 w-20 shrink-0" />
                    <div className="min-w-0 text-xs">
                      <p className="font-medium text-slate-800 truncate">{o.motorcycle.brand} {o.motorcycle.model} {o.motorcycle.year}</p>
                      <p className="text-muted-foreground">{o.motorcycle.color} · {o.motorcycle.vin}</p>
                      <p className="mt-1">
                        <span className="text-muted-foreground">Reg:</span> {o.regNumber ?? "—"} ·{" "}
                        <span className="text-muted-foreground">Since:</span> {formatDate(o.startDate)}
                      </p>
                      {o.endDate && <p className="text-red-600 text-[11px]">Ownership ended {formatDate(o.endDate)}</p>}
                      <div className="mt-1"><StatusBadge value={o.motorcycle.status} /></div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="sales">
          {c.sales.length === 0 ? (
            <EmptyState icon={Receipt} title="No purchases yet" />
          ) : (
            <div className="max-h-96 overflow-y-auto rounded-md border bg-white">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50/80">
                    <TableHead className="text-xs">Invoice</TableHead>
                    <TableHead className="text-xs">Date</TableHead>
                    <TableHead className="text-xs">Items</TableHead>
                    <TableHead className="text-xs text-right">Total</TableHead>
                    <TableHead className="text-xs">Payment</TableHead>
                    <TableHead className="text-xs">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {c.sales.map((s) => (
                    <TableRow key={s.id} className="cursor-pointer" onClick={() => navigate("invoice-details", { id: s.id })}>
                      <TableCell className="text-xs font-medium">{s.number}</TableCell>
                      <TableCell className="text-xs">{formatDate(s.date)}</TableCell>
                      <TableCell className="text-xs">{s.items.length} item(s)</TableCell>
                      <TableCell className="text-xs text-right font-medium">{formatNPR(s.total)}</TableCell>
                      <TableCell className="text-xs">{humanize(s.paymentStatus)}</TableCell>
                      <TableCell><StatusBadge value={s.status} /></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </TabsContent>

        <TabsContent value="service">
          {c.jobCards.length === 0 ? (
            <EmptyState icon={Wrench} title="No service history" description="Service visits will appear here after job cards are created." />
          ) : (
            <div className="max-h-96 overflow-y-auto rounded-md border bg-white">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50/80">
                    <TableHead className="text-xs">Job Card</TableHead>
                    <TableHead className="text-xs">Date</TableHead>
                    <TableHead className="text-xs">Service Type</TableHead>
                    <TableHead className="text-xs">Status</TableHead>
                    <TableHead className="text-xs text-right">Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {c.jobCards.map((j) => (
                    <TableRow key={j.id} className="cursor-pointer" onClick={() => navigate("jobcard-details", { id: j.id })}>
                      <TableCell className="text-xs font-medium">{j.number}</TableCell>
                      <TableCell className="text-xs">{formatDate(j.date)}</TableCell>
                      <TableCell className="text-xs">{humanize(j.serviceType)}</TableCell>
                      <TableCell><StatusBadge value={j.status} /></TableCell>
                      <TableCell className="text-xs text-right font-medium">{formatNPR(j.total)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </TabsContent>
      </Tabs>

      <CustomerFormDialog open={editOpen} customer={c} onOpenChange={setEditOpen} />
    </div>
  );
}
