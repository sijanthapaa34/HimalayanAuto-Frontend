"use client";

// Motorcycle profile — specs, pricing, ownership & service history, timeline.

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useNav } from "@/lib/store";
import { formatNPR, formatDate, formatDateTime, humanize } from "@/lib/format";
import type { Motorcycle, VehicleOwnership, JobCard, SaleItem } from "@/lib/types";
import { MOTORCYCLE_STATUSES } from "@/lib/types";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { ImagePlaceholder } from "@/components/shared/image-placeholder";
import { parseImages, publicDiscountPercent, publicPrice } from "@/components/website/hooks";
import { WebsiteStatusBadge } from "@/components/website/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Pencil, Star, Wrench, Globe2 } from "lucide-react";
import { toast } from "sonner";
import { MotorcycleFormDialog } from "./motorcycle-form";

interface MotorcycleDetailData {
  motorcycle: Motorcycle;
  ownerships: (VehicleOwnership & { customer: { id: string; name: string; phone: string } })[];
  jobCards: (JobCard & { customer: { id: string; name: string } | null })[];
  saleItems: (SaleItem & { sale: { id: string; number: string; date: string; status: string; paymentStatus: string } })[];
}

interface TimelineEvent {
  date: string;
  label: string;
  detail: string;
  tone: "created" | "stock" | "sale" | "service" | "owner";
}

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
  const qc = useQueryClient();
  const [editOpen, setEditOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);

  const { data: m, isLoading, isError, error } = useQuery({
    queryKey: ["motorcycle", params.id],
    queryFn: () => api.get<Motorcycle>(`/api/motorcycles/${params.id}`),
    enabled: !!params.id,
  });

  const {
    data: detailData,
    isError: detailDataFailed,
    error: detailDataError,
  } = useQuery({
    queryKey: ["motorcycle-details", params.id],
    queryFn: () =>
      api.get<MotorcycleDetailData>(`/api/motorcycle-details?id=${encodeURIComponent(params.id)}`),
    enabled: !!params.id,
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
    if (m.purchaseDate) {
      ev.push({
        date: m.purchaseDate,
        label: "Purchased / received",
        detail: m.supplier?.name ? `From ${m.supplier.name}` : "Stock intake",
        tone: "stock",
      });
    }
    for (const si of detailData?.saleItems ?? []) {
      ev.push({
        date: si.sale.date,
        label: `Sold — ${si.sale.number}`,
        detail: `${humanize(si.sale.status)} · ${humanize(si.sale.paymentStatus)}`,
        tone: "sale",
      });
    }
    for (const jobCard of detailData?.jobCards ?? []) {
      ev.push({
        date: jobCard.date,
        label: `Service ${jobCard.number}`,
        detail: `${humanize(jobCard.serviceType)} · ${humanize(jobCard.status)}`,
        tone: "service",
      });
    }
    for (const ownership of detailData?.ownerships ?? []) {
      ev.push({
        date: ownership.startDate,
        label: `Ownership — ${ownership.customer?.name ?? "Customer"}`,
        detail: ownership.regNumber ? `Registered as ${ownership.regNumber}` : "Ownership started",
        tone: "owner",
      });
      if (ownership.endDate) {
        ev.push({
          date: ownership.endDate,
          label: `Ownership ended — ${ownership.customer?.name ?? "Customer"}`,
          detail: "Transferred / resold",
          tone: "owner",
        });
      }
    }
    return ev.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }, [m, detailData]);

  async function changeStatus(status: string) {
    if (!m || status === m.status) return;
    try {
      await api.patch(`/api/motorcycle-details?id=${m.id}`, { status });
      toast.success(
        status === "SOLD" || status === "DELIVERED"
          ? `Status updated to ${humanize(status)} — removed from website`
          : `Status updated to ${humanize(status)}`
      );
      qc.invalidateQueries({ queryKey: ["motorcycle", params.id] });
      qc.invalidateQueries({ queryKey: ["motorcycle-details", params.id] });
      qc.invalidateQueries({ queryKey: ["motorcycles"] });
      qc.invalidateQueries({ queryKey: ["website-motorcycles"] });
      qc.invalidateQueries({ queryKey: ["website-overview"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update status");
    }
  }

  async function toggleWebsitePublish() {
    if (!m) return;
    const next = m.websiteStatus === "PUBLISHED" ? "UNPUBLISHED" : "PUBLISHED";
    setPublishing(true);
    try {
      await api.patch(`/api/motorcycle-details?id=${m.id}`, { websiteStatus: next });
      toast.success(next === "PUBLISHED" ? "Published to the website" : "Unpublished from the website");
      qc.invalidateQueries({ queryKey: ["motorcycle", params.id] });
      qc.invalidateQueries({ queryKey: ["website-motorcycles"] });
      qc.invalidateQueries({ queryKey: ["website-overview"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update website status");
    } finally {
      setPublishing(false);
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
  const currentOwner = detailData?.ownerships.find((ownership) => !ownership.endDate);
  const cover = parseImages(m.websiteImages)[0];
  const websitePublished = m.websiteStatus === "PUBLISHED";
  const websitePct = publicDiscountPercent(m);

  return (
    <div>
      <PageHeader
        title={`${m.brandName} ${m.modelName} ${m.modelYear ?? m.year}`}
        description={`${m.color}${m.variantName ? ` · ${m.variantName}` : ""} · VIN ${m.vin}`}
        onBack={() => navigate("motorcycles")}
        actions={
          <>
            <Select value={m.status} onValueChange={changeStatus}>
              <SelectTrigger className="h-8 w-44 text-xs" aria-label="Change status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MOTORCYCLE_STATUSES.map((s) => (
                  <SelectItem key={s} value={s} className="text-xs">{humanize(s)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button size="sm" className="h-8 text-xs" onClick={() => setEditOpen(true)}>
              <Pencil className="h-3.5 w-3.5 mr-1.5" /> Edit
            </Button>
          </>
        }
      />

      {detailDataFailed && (
        <p role="alert" className="mb-3 text-xs text-red-600">
          Could not load motorcycle history{detailDataError instanceof Error ? `: ${detailDataError.message}` : "."}
        </p>
      )}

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
            <Field label="Status"><StatusBadge value={m.status} /></Field>
            <Field label="Engine No."><span className="font-mono">{m.engineNo}</span></Field>
            <Field label="Reg. No.">{m.regNo ?? "Not registered"}</Field>
            <Field label="Expected sale price">
              <span className="font-semibold">{formatNPR(finalPrice)}</span>
              {(m.discount || 0) > 0 && (
                <span className="ml-1.5 text-[11px] text-muted-foreground line-through">{formatNPR(m.sellingPrice)}</span>
              )}
            </Field>
            <Field label="Current owner">{currentOwner ? currentOwner.customer?.name ?? "—" : "Showroom stock"}</Field>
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
            <WebsiteStatusBadge value={m.websiteStatus} className="ml-1" />
            {(m.websiteFeatured) && (
              <Badge variant="outline" className="text-[10px] bg-amber-50 text-amber-700 border-amber-200">
                <Star className="h-2.5 w-2.5 mr-0.5 fill-amber-400 text-amber-400" /> Featured
              </Badge>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="text-xs space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Field label="Public price">
              {websitePublished ? (
                <span className="flex items-center gap-1.5">
                  {websitePct > 0 && <span className="line-through text-muted-foreground">{formatNPR(m.websitePrice ?? m.sellingPrice)}</span>}
                  <span className="font-semibold text-orange-600">{formatNPR(publicPrice(m))}</span>
                  {websitePct > 0 && (
                    <span className="rounded bg-orange-100 px-1 py-0.5 text-[10px] font-semibold text-orange-700">{websitePct}% OFF</span>
                  )}
                </span>
              ) : (
                <span className="text-muted-foreground">Not shown (unpublished)</span>
              )}
            </Field>
            <Field label="Photos">{parseImages(m.websiteImages).length} added</Field>
            <Field label="Website discount">{websitePct > 0 ? `${websitePct}%` : "—"}</Field>
            <Field label="Published on">{m.websitePublishedAt ? formatDate(m.websitePublishedAt) : "—"}</Field>
          </div>
          {m.websiteDescription && (
            <p className="rounded bg-slate-50 border p-2 text-slate-700 whitespace-pre-line">{m.websiteDescription}</p>
          )}
          <div className="flex flex-wrap gap-2 pt-0.5">
              <Button
                size="sm"
                variant={websitePublished ? "outline" : "default"}
                className="h-7 text-xs"
                disabled={publishing || (!websitePublished && (m.status === "SOLD" || m.status === "DELIVERED"))}
                title={!websitePublished && (m.status === "SOLD" || m.status === "DELIVERED") ? "Sold or delivered units cannot be published" : undefined}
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
            <CardTitle className="text-sm">Ownership History</CardTitle>
          </CardHeader>
          <CardContent>
            {(detailData?.ownerships ?? []).length === 0 ? (
              <p className="text-xs text-muted-foreground py-3 text-center">Still showroom stock — no owner yet.</p>
            ) : (
              <div className="space-y-2">
                {(detailData?.ownerships ?? []).map((ownership) => {
                  const current = !ownership.endDate;
                  return (
                    <button
                      key={ownership.id}
                      type="button"
                      className={
                        "w-full flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-left text-xs " +
                        (current ? "border-orange-300 bg-orange-50/60" : "bg-white hover:bg-slate-50")
                      }
                      onClick={() => ownership.customer && navigate("customer-details", { id: ownership.customer.id })}
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-slate-800 flex items-center gap-2">
                          {ownership.customer?.name ?? "—"}
                          {current && (
                            <Badge variant="outline" className="text-[10px] border-orange-300 text-orange-700 bg-white">Current owner</Badge>
                          )}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {formatDate(ownership.startDate)} → {ownership.endDate ? formatDate(ownership.endDate) : "present"}
                          {ownership.regNumber ? ` · Reg ${ownership.regNumber}` : ""}
                        </p>
                      </div>
                      {ownership.customer?.phone && (
                        <span className="font-mono text-[11px] text-muted-foreground shrink-0">{ownership.customer.phone}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border shadow-none">
          <CardHeader className="pb-2"><CardTitle className="text-sm">Service History</CardTitle></CardHeader>
          <CardContent>
            {(detailData?.jobCards ?? []).length === 0 ? (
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
                    {(detailData?.jobCards ?? []).map((jobCard) => (
                      <TableRow
                        key={jobCard.id}
                        className="cursor-pointer"
                        onClick={() => navigate("jobcard-details", { id: jobCard.id })}
                      >
                        <TableCell className="text-xs font-medium">{jobCard.number}</TableCell>
                        <TableCell className="text-xs whitespace-nowrap">{formatDate(jobCard.date)}</TableCell>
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

      <MotorcycleFormDialog open={editOpen} motorcycle={m} onOpenChange={setEditOpen} />
    </div>
  );
}
