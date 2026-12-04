"use client";

// Motorcycle profile — specs, pricing, ownership & service history, timeline.

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth, useNav } from "@/lib/store";
import { formatNPR, formatDate, formatDateTime, humanize } from "@/lib/format";
import type { Customer, Motorcycle } from "@/lib/types";
import { MOTORCYCLE_STATUSES } from "@/lib/types";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { ImagePlaceholder } from "@/components/shared/image-placeholder";
import { CustomerPicker } from "@/components/shared/customer-picker";
import { parseImages } from "@/components/website/hooks";
import { WebsiteStatusBadge } from "@/components/website/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Pencil, Wrench, Globe2 } from "lucide-react";
import { toast } from "sonner";
import { MotorcycleFormDialog } from "./motorcycle-form";

interface MotorcycleJobCardSummary {
  id: string;
  jobCardNo: string;
  status: string;
  serviceType: string;
  createdAt: string;
  total: number;
}

interface MotorcycleJobCardPage {
  content: MotorcycleJobCardSummary[];
}

interface TimelineEvent {
  date: string;
  label: string;
  detail: string;
  tone: "created" | "stock" | "sale" | "service" | "owner";
}

const MOTORCYCLE_STATUS_TRANSITIONS: Record<string, readonly string[]> = {
  ORDERED: ["IN_TRANSIT"],
  IN_TRANSIT: ["RECEIVED", "DAMAGED"],
  RECEIVED: ["INSPECTED", "DAMAGED"],
  INSPECTED: ["AVAILABLE", "DAMAGED"],
  AVAILABLE: ["DAMAGED", "DISCONTINUED", "WRITTEN_OFF"],
  SOLD: ["DELIVERED"],
  DAMAGED: ["INSPECTED", "WRITTEN_OFF"],
  RETURNED: ["INSPECTED"],
};

const DOT: Record<TimelineEvent["tone"], string> = {
  created: "bg-slate-400",
  stock: "bg-orange-500",
  sale: "bg-emerald-600",
  service: "bg-slate-800",
  owner: "bg-amber-500",
};

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className="text-xs font-medium text-slate-800 mt-0.5 break-words">{children}</p>
    </div>
  );
}

export function MotorcycleDetailsView({ params }: { params: Record<string, string> }) {
  const navigate = useNav((s) => s.navigate);
  const user = useAuth((s) => s.user);
  const qc = useQueryClient();
  const [editOpen, setEditOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [releasingReservation, setReleasingReservation] = useState(false);
  const [reservationOpen, setReservationOpen] = useState(false);
  const [reservationCustomer, setReservationCustomer] = useState<Customer | null>(null);
  const [reserving, setReserving] = useState(false);

  const { data: m, isLoading, isError, error } = useQuery({
    queryKey: ["motorcycle", params.id],
    queryFn: () => api.get<Motorcycle>(`/api/motorcycles/${params.id}`),
    enabled: !!params.id,
  });

  const registrationNumber = m?.regNo?.trim() ?? "";
  const ownerQuery = useQuery({
    queryKey: ["motorcycle-owner", m?.customerId],
    queryFn: () => api.get<Customer>(`/api/customers/${m?.customerId}`),
    enabled: !!m?.customerId,
  });
  const serviceHistoryQuery = useQuery({
    queryKey: ["motorcycle-service-history", m?.id, registrationNumber],
    queryFn: () =>
      api.get<MotorcycleJobCardPage>(
        `/api/job-cards?regNo=${encodeURIComponent(registrationNumber)}&size=100`
      ),
    enabled: !!registrationNumber,
  });

  const timeline = useMemo<TimelineEvent[]>(() => {
    if (!m) return [];
    const ev: TimelineEvent[] = [];
    ev.push({
      date: m.createdAt,
      label: "Added to system",
      detail: `Initial status: ${humanize(m.status)}`,
      tone: "created",
    });
    for (const event of m.events ?? []) {
      const tone =
        event.eventType === "SOLD" || event.eventType === "DELIVERED"
          ? "sale"
          : event.eventType === "RESERVED"
            ? "owner"
            : "stock";
      ev.push({
        date: event.occurredAt,
        label: humanize(event.eventType),
        detail: event.reason ?? "",
        tone,
      });
    }
    return ev.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }, [m]);

  async function changeStatus(status: string) {
    if (!m || status === m.status) return;
    setUpdatingStatus(true);
    try {
      const updated = await api.patch<Motorcycle>(
        `/api/motorcycles/${m.id}/status`,
        { newStatus: status, reason: "Updated from motorcycle inventory" }
      );
      qc.setQueryData(["motorcycle", params.id], updated);
      toast.success(
        status === "SOLD" || status === "DELIVERED"
          ? `Status updated to ${humanize(status)} — removed from website`
          : `Status updated to ${humanize(status)}`
      );
      qc.invalidateQueries({ queryKey: ["motorcycle", params.id] });
      qc.invalidateQueries({ queryKey: ["motorcycles"] });
      qc.invalidateQueries({ queryKey: ["website-motorcycles"] });
      qc.invalidateQueries({ queryKey: ["website-overview"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update status");
    } finally {
      setUpdatingStatus(false);
    }
  }

  async function toggleWebsitePublish() {
    if (!m) return;
    const next = !m.isPricePublished;
    setPublishing(true);
    try {
      const updated = await api.put<Motorcycle>(`/api/motorcycles/${m.id}`, {
        isPricePublished: next,
      });
      qc.setQueryData(["motorcycle", params.id], updated);
      toast.success(next ? "Published to the website" : "Unpublished from the website");
      qc.invalidateQueries({ queryKey: ["motorcycle", params.id] });
      qc.invalidateQueries({ queryKey: ["website-motorcycles"] });
      qc.invalidateQueries({ queryKey: ["website-overview"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update website status");
    } finally {
      setPublishing(false);
    }
  }

  async function releaseReservation() {
    if (!m) return;
    setReleasingReservation(true);
    try {
      const updated = await api.del<Motorcycle>(
        `/api/motorcycles/${m.id}/reservation?reason=${encodeURIComponent("Released by staff")}`
      );
      qc.setQueryData(["motorcycle", params.id], updated);
      qc.invalidateQueries({ queryKey: ["motorcycles"] });
      qc.invalidateQueries({ queryKey: ["website-motorcycles"] });
      qc.invalidateQueries({ queryKey: ["website-overview"] });
      toast.success("Motorcycle reservation released");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to release reservation");
    } finally {
      setReleasingReservation(false);
    }
  }

  async function reserveForCustomer() {
    if (!m || !reservationCustomer) {
      toast.error("Select a customer to reserve this motorcycle");
      return;
    }

    setReserving(true);
    try {
      const updated = await api.post<Motorcycle>(`/api/motorcycles/${m.id}/reserve`, {
        customerId: reservationCustomer.id,
        holdHours: 72,
      });
      qc.setQueryData(["motorcycle", params.id], updated);
      qc.invalidateQueries({ queryKey: ["motorcycles"] });
      qc.invalidateQueries({ queryKey: ["website-motorcycles"] });
      qc.invalidateQueries({ queryKey: ["website-overview"] });
      setReservationOpen(false);
      setReservationCustomer(null);
      toast.success(`Motorcycle reserved for ${reservationCustomer.name}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to reserve motorcycle");
    } finally {
      setReserving(false);
    }
  }

  if (isLoading) {
    return <div className="p-6 text-sm text-muted-foreground">Loading motorcycle...</div>;
  }
  if (isError) {
    return (
      <div role="alert" className="p-6 text-sm text-red-600">
        Could not load motorcycle{error instanceof Error ? `: ${error.message}` : "."}
      </div>
    );
  }
  if (!m) {
    return (
      <EmptyState
        title="Motorcycle not found"
        description="The requested unit does not exist."
        action={
          <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => navigate("motorcycles")}>
            Back to motorcycles
          </Button>
        }
      />
    );
  }

  const finalPrice = m.sellingPrice - (m.discount || 0);
  const expectedProfit = finalPrice - m.costPrice;
  const cover = parseImages(m.websiteImages)[0];
  const websitePublished = m.isPricePublished === true;

  return (
    <div>
      <PageHeader
        title={`${m.brandName} ${m.modelName} ${m.modelYear ?? m.year}`}
        description={`${m.color}${m.variantName ? ` · ${m.variantName}` : ""} · VIN ${m.vin}`}
        onBack={() => navigate("motorcycles")}
        actions={
          <>
            <Badge variant="outline" className="text-xs">
                {humanize(m.status)}
            </Badge>
            {(user?.role === "ADMIN" || user?.role === "SERVICE") && (
              <Button size="sm" className="h-8 text-xs" onClick={() => setEditOpen(true)}>
                <Pencil className="h-3.5 w-3.5 mr-1.5" /> Edit
              </Button>
            )}
            {m.status === "RESERVED" && (user?.role === "ADMIN" || user?.role === "SALES") && (
              <Button
                size="sm"
                variant="outline"
                className="h-8 text-xs"
                onClick={() => void releaseReservation()}
                disabled={releasingReservation}
              >
                {releasingReservation ? "Releasing..." : "Release reservation"}
              </Button>
            )}
            {m.status === "AVAILABLE" && (user?.role === "ADMIN" || user?.role === "SALES") && (
              <Button
                size="sm"
                variant="outline"
                className="h-8 text-xs"
                onClick={() => setReservationOpen(true)}
              >
                Reserve for customer
              </Button>
            )}
          </>
        }
      />

      {/* Identity strip */}
      <Card className="border shadow-none mb-4">
        <CardContent className="p-4 flex flex-col sm:flex-row gap-4">
          {cover ? (
             
            <img
              src={cover}
              alt={`${m.brandName} ${m.modelName} cover photo`}
              className="h-24 w-36 shrink-0 rounded object-cover border border-slate-200 bg-slate-50"
            />
          ) : (
            <ImagePlaceholder kind="motorcycle" className="h-24 w-36 shrink-0" label="No photo yet" />
          )}
          <div className="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-3 content-start text-xs">
            <div>
              <p className="text-[11px] text-muted-foreground">Status</p>
              {user?.role === "ADMIN" || user?.role === "SERVICE" ? (
                <Select
                  value={m.status}
                  onValueChange={(status) => void changeStatus(status)}
                  disabled={updatingStatus}
                >
                  <SelectTrigger className="mt-1 h-8 w-full text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MOTORCYCLE_STATUSES.filter(
                      (status) =>
                        status === m.status ||
                        MOTORCYCLE_STATUS_TRANSITIONS[m.status]?.includes(status)
                    ).map((status) => (
                      <SelectItem key={status} value={status} className="text-xs">
                        {humanize(status)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <div className="mt-1"><StatusBadge value={m.status} /></div>
              )}
            </div>
            <Field label="Engine No."><span className="font-mono">{m.engineNo}</span></Field>
            <Field label="Reg. No.">{m.regNo ?? "Not registered"}</Field>
            <Field label="Expected sale price">
              <span className="font-semibold">{formatNPR(finalPrice)}</span>
              {(m.discount || 0) > 0 && (
                <span className="ml-1.5 text-[11px] text-muted-foreground line-through">{formatNPR(m.sellingPrice)}</span>
              )}
            </Field>
            <Field label="Current owner">
              {ownerQuery.data?.name ?? (m.customerId ? "Loading..." : "Showroom stock")}
            </Field>
            <Field label="Added on">{formatDate(m.createdAt)}</Field>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mb-4">
        {/* Specifications */}
        <Card className="border shadow-none">
          <CardHeader className="pb-2"><CardTitle className="text-sm">Specifications</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
            <Field label="VIN / Chassis"><span className="font-mono">{m.vin}</span></Field>
            <Field label="Engine number"><span className="font-mono">{m.engineNo}</span></Field>
            <Field label="Color">{m.color}</Field>
            <Field label="Engine (cc)">{m.displacement ?? "—"}</Field>
            <Field label="Variant">{m.variantName ?? "—"}</Field>
            <Field label="Warranty">{m.warranty ?? "—"}</Field>
            <Field label="Supplier">{m.supplier?.name ?? "—"}</Field>
            <Field label="Purchase date">{formatDate(m.purchaseDate)}</Field>
            <Field label="Sold date">{formatDate(m.soldDate)}</Field>
            {m.description && <div className="col-span-2 rounded bg-slate-50 border p-2 text-slate-700">{m.description}</div>}
          </CardContent>
        </Card>

        {/* Pricing */}
        <Card className="border shadow-none">
          <CardHeader className="pb-2"><CardTitle className="text-sm">Pricing</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="flex items-baseline justify-between">
              <span className="text-muted-foreground">Expected sale price</span>
              <span className="text-lg font-semibold text-slate-900">{formatNPR(finalPrice)}</span>
            </div>
            {(m.discount || 0) > 0 && (
              <p className="text-[11px] text-muted-foreground">
                List <span className="line-through">{formatNPR(m.sellingPrice)}</span> · Discount {formatNPR(m.discount)}
              </p>
            )}
            <Separator />
            <div className="grid grid-cols-2 gap-x-4 gap-y-3">
              <Field label="Cost price">{formatNPR(m.costPrice)}</Field>
              <Field label="Expected profit">
                <span className={expectedProfit >= 0 ? "text-emerald-700" : "text-red-600"}>
                  {formatNPR(expectedProfit)}
                </span>
              </Field>
              <Field label="Margin">
                {finalPrice > 0 ? `${((expectedProfit / finalPrice) * 100).toFixed(1)}%` : "—"}
              </Field>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Website listing */}
      <Card className="border shadow-none mb-4">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-1.5">
            <Globe2 className="h-3.5 w-3.5 text-orange-600" /> Website Listing
            <WebsiteStatusBadge value={websitePublished ? "PUBLISHED" : "UNPUBLISHED"} className="ml-1" />
          </CardTitle>
        </CardHeader>
        <CardContent className="text-xs space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Public price">
              {websitePublished ? (
                <span className="font-semibold text-orange-600">{formatNPR(m.sellingPrice)}</span>
              ) : (
                <span className="text-muted-foreground">Not shown (unpublished)</span>
              )}
            </Field>
          </div>
          <div className="flex flex-wrap gap-2 pt-0.5">
              <Button
                size="sm"
                variant={websitePublished ? "outline" : "default"}
                className="h-7 text-xs"
                disabled={publishing || (!websitePublished && m.status !== "AVAILABLE")}
                title={!websitePublished && m.status !== "AVAILABLE" ? "Only available motorcycles can be published" : undefined}
                onClick={toggleWebsitePublish}
              >
                {websitePublished ? "Unpublish from website" : "Publish to website"}
              </Button>
              <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => navigate("website-motorcycles")}>
                Manage all listings
              </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mb-4">
        <Card className="border shadow-none">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Current owner</CardTitle>
          </CardHeader>
          <CardContent>
            {ownerQuery.isError ? (
              <p role="alert" className="text-xs text-red-600 py-3 text-center">
                Could not load owner details{ownerQuery.error instanceof Error ? `: ${ownerQuery.error.message}` : "."}
              </p>
            ) : ownerQuery.isLoading ? (
              <p className="text-xs text-muted-foreground py-3 text-center">Loading owner details...</p>
            ) : !ownerQuery.data ? (
              <p className="text-xs text-muted-foreground py-3 text-center">Still showroom stock — no owner yet.</p>
            ) : (
              <button
                type="button"
                className="w-full flex items-center justify-between gap-2 rounded-md border border-orange-300 bg-orange-50/60 px-3 py-2 text-left text-xs"
                onClick={() => navigate("customer-details", { id: ownerQuery.data.id })}
              >
                <span className="font-medium text-slate-800">{ownerQuery.data.name}</span>
                <span className="font-mono text-[11px] text-muted-foreground">{ownerQuery.data.phone}</span>
              </button>
            )}
          </CardContent>
        </Card>

        <Card className="border shadow-none">
          <CardHeader className="pb-2"><CardTitle className="text-sm">Service History</CardTitle></CardHeader>
          <CardContent>
            {serviceHistoryQuery.isError ? (
              <p role="alert" className="text-xs text-red-600 py-3 text-center">
                Could not load service history{serviceHistoryQuery.error instanceof Error ? `: ${serviceHistoryQuery.error.message}` : "."}
              </p>
            ) : !registrationNumber ? (
              <p className="text-xs text-muted-foreground py-3 text-center">A registration number is required to link service visits.</p>
            ) : serviceHistoryQuery.isLoading ? (
              <p className="text-xs text-muted-foreground py-3 text-center">Loading service history...</p>
            ) : (serviceHistoryQuery.data?.content ?? []).length === 0 ? (
              <p className="text-xs text-muted-foreground py-3 text-center">No service visits recorded for this bike.</p>
            ) : (
              <div className="max-h-60 overflow-y-auto rounded-md border bg-white">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-slate-50/80">
                      <TableHead className="text-xs">Job Card</TableHead>
                      <TableHead className="text-xs">Date</TableHead>
                      <TableHead className="text-xs">Type</TableHead>
                      <TableHead className="text-xs">Status</TableHead>
                      <TableHead className="text-xs text-right">Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(serviceHistoryQuery.data?.content ?? []).map((jobCard) => (
                      <TableRow
                        key={jobCard.id}
                        className="cursor-pointer"
                        onClick={() => navigate("jobcard-details", { id: jobCard.id })}
                      >
                        <TableCell className="text-xs font-medium">{jobCard.jobCardNo}</TableCell>
                        <TableCell className="text-xs whitespace-nowrap">{formatDate(jobCard.createdAt)}</TableCell>
                        <TableCell className="text-xs">{humanize(jobCard.serviceType)}</TableCell>
                        <TableCell><StatusBadge value={jobCard.status} /></TableCell>
                        <TableCell className="text-xs text-right font-medium">{formatNPR(jobCard.total)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Timeline */}
      <Card className="border shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-1.5">
            <Wrench className="h-3.5 w-3.5 text-muted-foreground" /> Unit Timeline
          </CardTitle>
        </CardHeader>
        <CardContent>
          {timeline.length === 0 ? (
            <p className="text-xs text-muted-foreground py-3 text-center">No events yet.</p>
          ) : (
            <div className="relative ml-2 border-l border-slate-200 space-y-4 pl-5 py-1">
              {timeline.map((ev, i) => (
                <div key={i} className="relative">
                  <span className={"absolute -left-[26.5px] top-1 h-2.5 w-2.5 rounded-full border-2 border-white " + DOT[ev.tone]} />
                  <p className="text-xs font-medium text-slate-800">{ev.label}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {formatDateTime(ev.date)}{ev.detail ? ` · ${ev.detail}` : ""}
                  </p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {editOpen && <MotorcycleFormDialog open motorcycle={m} onOpenChange={setEditOpen} />}
      <Dialog
        open={reservationOpen}
        onOpenChange={(open) => {
          setReservationOpen(open);
          if (!open) setReservationCustomer(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reserve motorcycle</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">
              This reservation holds the motorcycle for 72 hours.
            </p>
            <CustomerPicker
              value={reservationCustomer}
              onChange={setReservationCustomer}
              allowCreate
            />
          </div>
          <DialogFooter>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setReservationOpen(false)}
              disabled={reserving}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={() => void reserveForCustomer()}
              disabled={reserving || !reservationCustomer}
            >
              {reserving ? "Reserving..." : "Confirm reservation"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
