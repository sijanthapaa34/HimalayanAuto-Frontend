"use client";

// ADMIN MODULE — Notifications (full page list with filters)
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth, useNav } from "@/lib/store";
import { canAccessView } from "@/lib/permissions";
import { timeAgo, humanize } from "@/lib/format";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import {
  Bell,
  Package,
  PackageX,
  Wrench,
  CheckCircle2,
  Truck,
  Wallet,
  BadgeCheck,
  Bike,
  Percent,
  CalendarClock,
  ShoppingCart,
  AlertTriangle,
  CheckCheck,
} from "lucide-react";
import type { AppNotification } from "@/lib/types";

const NOTIFICATION_TYPES = [
  "LOW_STOCK",
  "OUT_OF_STOCK",
  "NEW_JOB_CARD",
  "JOB_OVERDUE",
  "SERVICE_COMPLETED",
  "PURCHASE_RECEIVED",
  "PAYMENT_PENDING",
  "PAYMENT_VERIFIED",
  "MOTORCYCLE_SOLD",
  "DISCOUNT_APPROVAL",
  "APPOINTMENT_TODAY",
  "NEW_SALE",
] as const;

const TYPE_STYLES: Record<string, { badge: string; icon: React.ComponentType<{ className?: string }> }> = {
  LOW_STOCK: { badge: "bg-amber-50 text-amber-700 border-amber-200", icon: Package },
  OUT_OF_STOCK: { badge: "bg-red-50 text-red-700 border-red-200", icon: PackageX },
  NEW_JOB_CARD: { badge: "bg-slate-100 text-slate-700 border-slate-200", icon: Wrench },
  JOB_OVERDUE: { badge: "bg-red-50 text-red-700 border-red-200", icon: AlertTriangle },
  SERVICE_COMPLETED: { badge: "bg-emerald-50 text-emerald-700 border-emerald-200", icon: CheckCircle2 },
  PURCHASE_RECEIVED: { badge: "bg-emerald-50 text-emerald-700 border-emerald-200", icon: Truck },
  PAYMENT_PENDING: { badge: "bg-amber-50 text-amber-700 border-amber-200", icon: Wallet },
  PAYMENT_VERIFIED: { badge: "bg-emerald-50 text-emerald-700 border-emerald-200", icon: BadgeCheck },
  MOTORCYCLE_SOLD: { badge: "bg-slate-800 text-white border-slate-800", icon: Bike },
  DISCOUNT_APPROVAL: { badge: "bg-amber-50 text-amber-700 border-amber-200", icon: Percent },
  APPOINTMENT_TODAY: { badge: "bg-sky-50 text-sky-700 border-sky-200", icon: CalendarClock },
  NEW_SALE: { badge: "bg-orange-50 text-orange-700 border-orange-200", icon: ShoppingCart },
};

function typeLabel(t: string): string {
  // CUSTOM short labels for notification types
  const map: Record<string, string> = {
    LOW_STOCK: "Low Stock",
    OUT_OF_STOCK: "Out of Stock",
    NEW_JOB_CARD: "New Job Card",
    JOB_OVERDUE: "Job Overdue",
    SERVICE_COMPLETED: "Service Completed",
    PURCHASE_RECEIVED: "Purchase Received",
    PAYMENT_PENDING: "Payment Pending",
    PAYMENT_VERIFIED: "Payment Verified",
    MOTORCYCLE_SOLD: "Motorcycle Sold",
    DISCOUNT_APPROVAL: "Discount Approval",
    APPOINTMENT_TODAY: "Appointment Today",
    NEW_SALE: "New Sale",
  };
  return map[t] ?? humanize(t);
}

/** Where a notification click should land, based on refType (case-insensitive; producers vary). */
function targetFor(n: AppNotification): { view: string; id: string } | null {
  if (!n.refType || !n.refId) return null;
  const map: Record<string, string> = {
    sale: "invoice-details",
    invoice: "invoice-details",
    jobcard: "jobcard-details",
    job_card: "jobcard-details",
    job: "jobcard-details",
    jc: "jobcard-details",
    product: "product-details",
    motorcycle: "motorcycle-details",
    vehicle: "motorcycle-details",
    purchase: "purchase-details",
  };
  const view = map[n.refType.toLowerCase()];
  return view ? { view, id: n.refId } : null;
}

export function NotificationsView() {
  const navigate = useNav((s) => s.navigate);
  const user = useAuth((s) => s.user);
  const qc = useQueryClient();
  const [typeFilter, setTypeFilter] = useState<string>("ALL");
  const [unreadOnly, setUnreadOnly] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["notifications"],
    queryFn: () => api.get<{ items: AppNotification[]; unread: number }>("/api/notifications"),
    refetchInterval: 45_000,
  });

  const markOne = useMutation({
    mutationFn: (id: string) => api.patch("/api/notifications", { id }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }),
  });

  const markAll = useMutation({
    mutationFn: () => api.patch("/api/notifications", { markAll: true }),
    onSuccess: () => {
      toast.success("All notifications marked as read");
      qc.invalidateQueries({ queryKey: ["notifications"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed to mark all read"),
  });

  const items = useMemo(() => {
    let list = data?.items ?? [];
    if (typeFilter !== "ALL") list = list.filter((n) => n.type === typeFilter);
    if (unreadOnly) list = list.filter((n) => !n.read);
    return list;
  }, [data, typeFilter, unreadOnly]);

  const open = (n: AppNotification) => {
    if (!n.read) markOne.mutate(n.id);
    const target = targetFor(n);
    if (target && canAccessView(user, target.view)) {
      navigate(target.view as never, { id: target.id });
    }
  };

  return (
    <div>
      <PageHeader
        title="Notifications"
        description={data ? `${data.unread} unread of ${data.items.length}` : "System alerts and activity"}
        actions={
          <Button
            size="sm"
            variant="outline"
            className="h-8 text-xs"
            onClick={() => markAll.mutate()}
            disabled={markAll.isPending || (data?.unread ?? 0) === 0}
          >
            <CheckCheck className="h-3.5 w-3.5 mr-1.5" />
            Mark All Read
          </Button>
        }
      />

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="flex items-center gap-2">
          <Label className="text-xs text-muted-foreground">Type</Label>
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="h-8 w-48 text-xs bg-white" aria-label="Filter by type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL" className="text-xs">All types</SelectItem>
              {NOTIFICATION_TYPES.map((t) => (
                <SelectItem key={t} value={t} className="text-xs">
                  {typeLabel(t)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-2">
          <Switch id="unread-only" checked={unreadOnly} onCheckedChange={setUnreadOnly} />
          <Label htmlFor="unread-only" className="text-xs text-muted-foreground cursor-pointer">
            Unread only
          </Label>
        </div>
      </div>

      {/* List */}
      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No notifications"
          description={
            unreadOnly || typeFilter !== "ALL"
              ? "Nothing matches the current filters. Try clearing them."
              : "You're all caught up. Alerts about stock, service and payments will appear here."
          }
          action={
            (unreadOnly || typeFilter !== "ALL") && (
              <Button
                size="sm"
                variant="outline"
                className="h-8 text-xs"
                onClick={() => {
                  setTypeFilter("ALL");
                  setUnreadOnly(false);
                }}
              >
                Clear filters
              </Button>
            )
          }
        />
      ) : (
        <div className="space-y-2 max-h-[calc(100vh-260px)] overflow-y-auto pr-1 [scrollbar-width:thin] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:bg-slate-300 [&::-webkit-scrollbar-thumb]:rounded-full">
          {items.map((n) => {
            const style = TYPE_STYLES[n.type] ?? { badge: "bg-slate-100 text-slate-700 border-slate-200", icon: Bell };
            const Icon = style.icon;
            const target = targetFor(n);
            return (
              <Card
                key={n.id}
                className={`border shadow-none transition-colors ${target ? "cursor-pointer hover:border-slate-300" : ""} ${!n.read ? "bg-orange-50/30" : ""}`}
                onClick={() => open(n)}
                role={target ? "button" : undefined}
                tabIndex={target ? 0 : undefined}
                onKeyDown={(e) => {
                  if (target && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    open(n);
                  }
                }}
              >
                <CardContent className="p-3 flex items-start gap-3">
                  <div className="rounded-lg bg-slate-100 p-2 shrink-0">
                    <Icon className="h-4 w-4 text-slate-600" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant="outline" className={`text-[10px] px-1.5 ${style.badge}`}>
                        {typeLabel(n.type)}
                      </Badge>
                      <span className="text-[11px] text-muted-foreground">{timeAgo(n.createdAt)}</span>
                      {!n.read && <span className="h-2 w-2 rounded-full bg-orange-500 shrink-0" aria-label="Unread" />}
                    </div>
                    <p className="text-sm font-medium text-slate-800 mt-1">{n.title}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{n.message}</p>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
