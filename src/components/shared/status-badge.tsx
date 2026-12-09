"use client";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const TONES: Record<string, string> = {
  // greens
  IN_STOCK: "bg-emerald-50 text-emerald-700 border-emerald-200",
  COMPLETED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  DELIVERED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  RECEIVED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  AVAILABLE: "bg-emerald-50 text-emerald-700 border-emerald-200",
  PAID: "bg-emerald-50 text-emerald-700 border-emerald-200",
  ACTIVE: "bg-emerald-50 text-emerald-700 border-emerald-200",
  CONFIRMED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  // blues / neutrals

  // Sale statuses
  INVOICED: "bg-sky-50 text-sky-700 border-sky-200",
  REFUNDED: "bg-red-50 text-red-700 border-red-200",

  // Payment statuses
  CLEARED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  BOUNCED: "bg-red-50 text-red-700 border-red-200",

  IN_PROGRESS: "bg-sky-50 text-sky-700 border-sky-200",
  INSPECTED: "bg-sky-50 text-sky-700 border-sky-200",
  SCHEDULED: "bg-slate-100 text-slate-700 border-slate-200",
  OPEN: "bg-slate-100 text-slate-700 border-slate-200",
  DRAFT: "bg-slate-100 text-slate-700 border-slate-200",
  IN_TRANSIT: "bg-sky-50 text-sky-700 border-sky-200",
  PENDING: "bg-amber-50 text-amber-700 border-amber-200",
  PENDING_APPROVAL: "bg-amber-50 text-amber-700 border-amber-200",
  SUBMITTED: "bg-violet-50 text-violet-700 border-violet-200",
  APPROVED: "bg-blue-50 text-blue-700 border-blue-200",
  ORDERED: "bg-sky-50 text-sky-700 border-sky-200",
  PARTIAL_RECEIVED: "bg-amber-50 text-amber-700 border-amber-200",
  PARTIAL: "bg-amber-50 text-amber-700 border-amber-200",
  CLOSED: "bg-slate-100 text-slate-700 border-slate-200",
  PARTIALLY_RECEIVED: "bg-amber-50 text-amber-700 border-amber-200",
  RESERVED: "bg-violet-50 text-violet-700 border-violet-200",
  RETURNED: "bg-amber-50 text-amber-700 border-amber-200",
  PUBLISHED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  UNPUBLISHED: "bg-slate-100 text-slate-500 border-slate-200",
  WAITING_PARTS: "bg-amber-50 text-amber-700 border-amber-200",
  UNDER_INSPECTION: "bg-sky-50 text-sky-700 border-sky-200",
  UNPAID: "bg-red-50 text-red-700 border-red-200",
  // red
  LOW_STOCK: "bg-amber-50 text-amber-700 border-amber-200",
  OUT_OF_STOCK: "bg-red-50 text-red-700 border-red-200",
  CANCELLED: "bg-red-50 text-red-700 border-red-200",
  NO_SHOW: "bg-red-50 text-red-700 border-red-200",
  UNAVAILABLE: "bg-red-50 text-red-700 border-red-200",
  SOLD: "bg-slate-800 text-white border-slate-800",
  OUTSIDER: "bg-slate-100 text-slate-700 border-slate-200",
  DAMAGED: "bg-red-50 text-red-700 border-red-200",
  WRITTEN_OFF: "bg-red-50 text-red-700 border-red-200",
  DISCONTINUED: "bg-orange-50 text-orange-700 border-orange-200",
  ARCHIVED: "bg-slate-100 text-slate-500 border-slate-200",
  READY: "bg-teal-50 text-teal-700 border-teal-200",
};

function humanize(status: string): string {
  return status
    .toLowerCase()
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export function StatusBadge({
  value,
  className,
}: {
  value: string | null | undefined;
  className?: string;
}) {
  if (!value) return <span className="text-muted-foreground">—</span>;
  const tone = TONES[value] ?? "bg-slate-100 text-slate-700 border-slate-200";
  return (
    <Badge variant="outline" className={cn("text-[11px] font-medium px-1.5 py-0 whitespace-nowrap", tone, className)}>
      {humanize(value)}
    </Badge>
  );
}
