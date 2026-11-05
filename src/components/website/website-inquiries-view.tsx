"use client";

// Inquiries & Test Rides — customer requests submitted through the public website.

import { useMemo, useState } from "react";
import { MessageSquare, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/store";
import { formatDateTime } from "@/lib/format";
import type { WebsiteInquiry } from "@/lib/types";
import {
  EMPTY_INQUIRY_COUNTS,
  useDeleteWebsiteInquiry,
  useUpdateWebsiteInquiry,
  useWebsiteInquiries,
  type WebsiteInquiryFilters,
} from "./hooks";
import { TableSkeleton } from "./shared";
import { useDebouncedValue } from "@/components/sales/hooks";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const INQUIRY_TYPES = ["TEST_RIDE", "PRICE_QUOTE", "SERVICE_BOOKING", "GENERAL"] as const;
const INQUIRY_STATUSES = ["NEW", "CONTACTED", "TEST_SCHEDULED", "CONVERTED", "CLOSED"] as const;

const TYPE_LABELS: Record<string, string> = {
  TEST_RIDE: "Test Ride",
  PRICE_QUOTE: "Price Quote",
  SERVICE_BOOKING: "Service Booking",
  GENERAL: "General",
};

const TYPE_TONES: Record<string, string> = {
  TEST_RIDE: "bg-violet-50 text-violet-700 border-violet-200",
  PRICE_QUOTE: "bg-amber-50 text-amber-700 border-amber-200",
  SERVICE_BOOKING: "bg-teal-50 text-teal-700 border-teal-200",
  GENERAL: "bg-slate-100 text-slate-700 border-slate-200",
};

const STATUS_TONES: Record<string, string> = {
  NEW: "bg-orange-50 text-orange-700 border-orange-200",
  CONTACTED: "bg-sky-50 text-sky-700 border-sky-200",
  TEST_SCHEDULED: "bg-violet-50 text-violet-700 border-violet-200",
  CONVERTED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  CLOSED: "bg-slate-100 text-slate-500 border-slate-200",
};

function TypeBadge({ type }: { type: string }) {
  return (
    <Badge
      variant="outline"
      className={cn("text-[10px] px-1.5 py-0 whitespace-nowrap", TYPE_TONES[type] ?? "bg-slate-100 text-slate-700 border-slate-200")}
    >
      {TYPE_LABELS[type] ?? type}
    </Badge>
  );
}

function InquiryStatusBadge({ status }: { status: string }) {
  return (
    <Badge
      variant="outline"
      className={cn("text-[11px] font-medium px-1.5 py-0 whitespace-nowrap", STATUS_TONES[status] ?? "bg-slate-100 text-slate-700 border-slate-200")}
    >
      {status === "TEST_SCHEDULED" ? "Test Scheduled" : status.charAt(0) + status.slice(1).toLowerCase()}
    </Badge>
  );
}

function interestLabel(i: WebsiteInquiry): string {
  if (i.motorcycle) return `${i.motorcycle.brand} ${i.motorcycle.model}`;
  if (i.product) return i.product.name;
  return "—";
}

export function WebsiteInquiriesView() {
  const user = useAuth((s) => s.user);
  const isAdmin = user?.role === "ADMIN";

  const [searchTerm, setSearchTerm] = useState("");
  const search = useDebouncedValue(searchTerm.trim(), 300);
  const [statusTab, setStatusTab] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState("all");
  const [selected, setSelected] = useState<WebsiteInquiry | null>(null);

  const filters = useMemo<WebsiteInquiryFilters>(
    () => ({
      status: statusTab === "ALL" ? undefined : statusTab,
      type: typeFilter === "all" ? undefined : typeFilter,
      search: search || undefined,
    }),
    [statusTab, typeFilter, search]
  );

  const { data, isLoading } = useWebsiteInquiries(filters);
  const items = data?.items ?? [];
  const counts = data?.counts ?? EMPTY_INQUIRY_COUNTS;

  const filtered = search !== "" || typeFilter !== "all";

  const chips: { label: string; value: number; highlight?: boolean }[] = [
    { label: "Total", value: counts.total },
    { label: "New", value: counts.NEW, highlight: counts.NEW > 0 },
    { label: "Contacted", value: counts.CONTACTED },
    { label: "Test Scheduled", value: counts.TEST_SCHEDULED },
    { label: "Converted", value: counts.CONVERTED },
    { label: "Closed", value: counts.CLOSED },
  ];

  return (
    <div>
      <PageHeader
        title="Inquiries & Test Rides"
        description="Customer inquiries and test ride requests submitted through the website."
      />

      {/* Stat chips */}
      <div className="flex flex-wrap gap-2 mb-4">
        {chips.map((c) => (
          <div
            key={c.label}
            className={cn(
              "flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs",
              c.highlight
                ? "border-orange-200 bg-orange-50 text-orange-700"
                : "border-slate-200 bg-white text-slate-600"
            )}
          >
            <span>{c.label}</span>
            <span className="font-semibold tabular-nums">{c.value}</span>
          </div>
        ))}
      </div>

      <Tabs value={statusTab} onValueChange={setStatusTab} className="space-y-3">
        <TabsList className="h-8 flex-wrap">
          <TabsTrigger value="ALL" className="text-xs h-7">All</TabsTrigger>
          <TabsTrigger value="NEW" className="text-xs h-7">
            New
            {counts.NEW > 0 && (
              <span className="ml-1.5 rounded-full bg-orange-600 px-1.5 text-[10px] leading-4 text-white">
                {counts.NEW}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="CONTACTED" className="text-xs h-7">Contacted</TabsTrigger>
          <TabsTrigger value="TEST_SCHEDULED" className="text-xs h-7">Test Scheduled</TabsTrigger>
          <TabsTrigger value="CONVERTED" className="text-xs h-7">Converted</TabsTrigger>
          <TabsTrigger value="CLOSED" className="text-xs h-7">Closed</TabsTrigger>
        </TabsList>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative w-full sm:w-56">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search name, phone, number..."
              className="pl-8 h-8 text-sm bg-white"
              aria-label="Search inquiries"
            />
          </div>
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="h-8 w-40 text-xs" aria-label="Filter by inquiry type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs">All types</SelectItem>
              {INQUIRY_TYPES.map((t) => (
                <SelectItem key={t} value={t} className="text-xs">
                  {TYPE_LABELS[t]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </Tabs>

      {isLoading ? (
        <div className="mt-3">
          <TableSkeleton rows={6} cols={7} />
        </div>
      ) : items.length === 0 ? (
        <div className="mt-3 rounded-md border bg-white">
          <EmptyState
            icon={MessageSquare}
            title={filtered || statusTab !== "ALL" ? "No inquiries match the current filters" : "No inquiries yet"}
            description={
              filtered || statusTab !== "ALL"
                ? "Try clearing the search or filters."
                : "Website inquiries and test ride requests will appear here."
            }
          />
        </div>
      ) : (
        <div className="mt-3 rounded-md border bg-white overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50/80 hover:bg-slate-50">
                <TableHead className="h-9 text-xs font-semibold text-slate-600">Number</TableHead>
                <TableHead className="h-9 text-xs font-semibold text-slate-600">Type</TableHead>
                <TableHead className="h-9 text-xs font-semibold text-slate-600">Customer</TableHead>
                <TableHead className="h-9 text-xs font-semibold text-slate-600">Interest</TableHead>
                <TableHead className="h-9 text-xs font-semibold text-slate-600">Received</TableHead>
                <TableHead className="h-9 text-xs font-semibold text-slate-600">Status</TableHead>
                <TableHead className="h-9 text-xs font-semibold text-slate-600">Handled By</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((i) => (
                <TableRow key={i.id} className="cursor-pointer hover:bg-slate-50/60" onClick={() => setSelected(i)}>
                  <TableCell className="py-2 text-xs font-medium">{i.number}</TableCell>
                  <TableCell className="py-2">
                    <TypeBadge type={i.type} />
                  </TableCell>
                  <TableCell className="py-2">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-800 truncate">{i.name}</p>
                      <p className="text-[11px] text-muted-foreground">
                        <span className="font-mono">{i.phone}</span>
                        {i.email ? ` · ${i.email}` : ""}
                      </p>
                    </div>
                  </TableCell>
                  <TableCell className="py-2">
                    {interestLabel(i) === "—" ? (
                      <span className="text-xs text-muted-foreground">—</span>
                    ) : (
                      <span className="text-xs">{interestLabel(i)}</span>
                    )}
                  </TableCell>
                  <TableCell className="py-2 text-xs whitespace-nowrap">{formatDateTime(i.createdAt)}</TableCell>
                  <TableCell className="py-2">
                    <InquiryStatusBadge status={i.status} />
                  </TableCell>
                  <TableCell className="py-2 text-xs text-muted-foreground">{i.handledBy ?? "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <InquiryDetailDialog
        open={!!selected}
        inquiry={selected}
        isAdmin={isAdmin}
        userName={user?.name ?? ""}
        onOpenChange={(o) => !o && setSelected(null)}
      />
    </div>
  );
}

/** Wrapper remounts the dialog so notes state resets per inquiry. */
function InquiryDetailDialog(props: {
  open: boolean;
  inquiry: WebsiteInquiry | null;
  isAdmin: boolean;
  userName: string;
  onOpenChange: (o: boolean) => void;
}) {
  const key = props.open ? `inq-${props.inquiry?.id ?? "none"}` : "closed";
  return <InquiryDetailDialogInner key={key} {...props} />;
}

function InquiryDetailDialogInner({
  open,
  inquiry,
  isAdmin,
  userName,
  onOpenChange,
}: {
  open: boolean;
  inquiry: WebsiteInquiry | null;
  isAdmin: boolean;
  userName: string;
  onOpenChange: (o: boolean) => void;
}) {
  const update = useUpdateWebsiteInquiry();
  const del = useDeleteWebsiteInquiry();
  const [notes, setNotes] = useState(inquiry?.internalNotes ?? "");
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!inquiry) return null;

  function changeStatus(status: string) {
    update.mutate(
      { id: inquiry!.id, status, handledBy: userName || undefined },
      {
        onSuccess: () => toast.success(`Marked as ${status === "TEST_SCHEDULED" ? "test scheduled" : status.toLowerCase()}`),
        onError: (e) => toast.error(e.message),
      }
    );
  }

  function saveNotes() {
    update.mutate(
      { id: inquiry!.id, internalNotes: notes.trim() || null, handledBy: inquiry!.handledBy || userName || undefined },
      {
        onSuccess: () => toast.success("Internal notes saved"),
        onError: (e) => toast.error(e.message),
      }
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base flex items-center gap-2 flex-wrap">
            {inquiry.number}
            <TypeBadge type={inquiry.type} />
            <InquiryStatusBadge status={inquiry.status} />
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-3">
          {/* Customer */}
          <div className="rounded-md border p-3 space-y-1 text-xs">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium text-slate-800">{inquiry.name}</p>
              <span className="text-[11px] text-muted-foreground">{formatDateTime(inquiry.createdAt)}</span>
            </div>
            <p>
              <span className="text-muted-foreground">Phone:</span>{" "}
              <span className="font-mono">{inquiry.phone}</span>
            </p>
            {inquiry.email && (
              <p>
                <span className="text-muted-foreground">Email:</span> {inquiry.email}
              </p>
            )}
            <p>
              <span className="text-muted-foreground">Interest:</span>{" "}
              {interestLabel(inquiry) === "—" ? "—" : interestLabel(inquiry)}
            </p>
            {inquiry.motorcycle && (
              <p className="text-[11px] text-muted-foreground">
                {inquiry.motorcycle.year} · {inquiry.motorcycle.color}
              </p>
            )}
            {inquiry.product && (
              <p className="text-[11px] text-muted-foreground">SKU: {inquiry.product.sku}</p>
            )}
          </div>

          {/* Message */}
          <div className="space-y-1">
            <Label className="text-xs">Message</Label>
            <p className="rounded-md bg-slate-50 border p-2.5 text-xs text-slate-700 whitespace-pre-line">
              {inquiry.message || "—"}
            </p>
          </div>

          {/* Status + handled by */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Status</Label>
              <Select value={inquiry.status} onValueChange={changeStatus}>
                <SelectTrigger className="h-8 text-xs" aria-label="Change inquiry status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {INQUIRY_STATUSES.map((s) => (
                    <SelectItem key={s} value={s} className="text-xs">
                      {s === "TEST_SCHEDULED" ? "Test Scheduled" : s.charAt(0) + s.slice(1).toLowerCase()}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Handled by</Label>
              <p className="h-8 flex items-center text-xs text-slate-700">{inquiry.handledBy || "Unassigned"}</p>
            </div>
          </div>

          {/* Internal notes */}
          <div className="space-y-1">
            <Label className="text-xs">Internal notes (not shown to customers)</Label>
            <Textarea
              className="text-sm min-h-16"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Call outcomes, follow-ups..."
            />
            <div className="flex justify-end">
              <Button size="sm" variant="outline" className="h-7 text-xs" onClick={saveNotes} disabled={update.isPending}>
                {update.isPending ? "Saving..." : "Save notes"}
              </Button>
            </div>
          </div>
        </div>

        {isAdmin && (
          <div className="flex justify-end border-t pt-3">
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700"
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 className="h-3.5 w-3.5 mr-1.5" /> Delete inquiry
            </Button>
          </div>
        )}

        <ConfirmDialog
          open={confirmDelete}
          onOpenChange={setConfirmDelete}
          title="Delete inquiry?"
          description={`${inquiry.number} from ${inquiry.name} will be permanently removed.`}
          confirmLabel="Delete"
          destructive
          loading={del.isPending}
          onConfirm={() => {
            del.mutate(inquiry.id, {
              onSuccess: () => {
                toast.success("Inquiry deleted");
                setConfirmDelete(false);
                onOpenChange(false);
              },
              onError: (e) => toast.error(e.message),
            });
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
