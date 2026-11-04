"use client";

import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, qs } from "@/lib/api";
import { useAuth, useNav } from "@/lib/store";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { DataTable, type Column } from "@/components/shared/data-table";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { formatNPR, formatDate, humanize } from "@/lib/format";
import { can } from "@/lib/permissions";
import type { Sale } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  Receipt,
  CalendarDays,
  Hash,
  Wallet,
  Clock,
  Check,
  X,
  Loader2,
  ChevronRight,
} from "lucide-react";
import { useDebouncedValue } from "./hooks";

export interface SaleRow extends Sale {
  customer?: { id: string; name: string } | null;
  walkInName?: string | null;
  _count?: { items: number };
}

function customerLabel(s: SaleRow): string {
  return s.customer?.name ?? s.walkInName ?? "Walk-in";
}

function discountPercent(s: SaleRow): string {
  if (!s.subtotal || s.subtotal <= 0) return "0.0";
  return ((s.discountTotal / s.subtotal) * 100).toFixed(1);
}

export function SalesHistoryView() {
  const navigate = useNav((s) => s.navigate);
  const user = useAuth((s) => s.user);
  const qc = useQueryClient();
  const isAdmin = can(user, "approve_discounts");

  const [status, setStatus] = useState("ALL");
  const [paymentStatus, setPaymentStatus] = useState("ALL");
  const [type, setType] = useState("ALL");
  const [searchTerm, setSearchTerm] = useState("");
  const search = useDebouncedValue(searchTerm.trim(), 350);

  const { data, isLoading } = useQuery({
    queryKey: ["sales", "list", status, paymentStatus, type, search],
    queryFn: () =>
      api.get<{ items: SaleRow[] }>(
        `/api/sales${qs({ status, paymentStatus, type, search: search || undefined })}`
      ),
    retry: 1,
  });
  const rows = useMemo(() => data?.items ?? [], [data]);

  // Pending approvals always visible in the section below
  const pendingQuery = useQuery({
    queryKey: ["sales", "PENDING_APPROVAL"],
    queryFn: () => api.get<{ items: SaleRow[] }>("/api/sales?status=PENDING_APPROVAL"),
    retry: 1,
  });
  const pending = pendingQuery.data?.items ?? [];

  const [approving, setApproving] = useState<SaleRow | null>(null);
  const [rejecting, setRejecting] = useState<SaleRow | null>(null);

  const approveMutation = useMutation({
    mutationFn: (id: string) => api.patch(`/api/sale-details?id=${id}`, { action: "approve" }),
    onSuccess: () => {
      toast.success("Sale approved — stock deducted and invoice completed");
      qc.invalidateQueries({ queryKey: ["sales"] });
      qc.invalidateQueries({ queryKey: ["products"] });
      qc.invalidateQueries({ queryKey: ["motorcycles"] });
      qc.invalidateQueries({ queryKey: ["pos-products"] });
      setApproving(null);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed to approve sale"),
  });

  const rejectMutation = useMutation({
    mutationFn: (id: string) => api.patch(`/api/sale-details?id=${id}`, { action: "reject" }),
    onSuccess: () => {
      toast.success("Discount request rejected — invoice cancelled");
      qc.invalidateQueries({ queryKey: ["sales"] });
      setRejecting(null);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed to reject sale"),
  });

  // ------- stats -------
  const stats = useMemo(() => {
    const now = new Date();
    const todayStr = now.toDateString();
    let today = 0;
    let month = 0;
    let outstanding = 0;
    let transactions = 0;
    for (const s of rows) {
      if (s.status === "CANCELLED") continue;
      transactions += 1;
      outstanding += Math.max(0, s.total - s.paidAmount);
      if (s.status === "COMPLETED") {
        const d = new Date(s.date);
        if (d.toDateString() === todayStr) today += s.total;
        if (d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()) month += s.total;
      }
    }
    return { today, month, transactions, outstanding };
  }, [rows]);

  const columns: Column<SaleRow>[] = [
    {
      key: "number",
      header: "Number",
      className: "font-mono text-xs font-medium",
      render: (s) => <span className="font-mono text-xs font-medium">{s.number}</span>,
    },
    {
      key: "date",
      header: "Date",
      render: (s) => <span className="text-xs whitespace-nowrap">{formatDate(s.date)}</span>,
    },
    {
      key: "customer",
      header: "Customer",
      render: (s) => (
        <div className="max-w-[180px]">
          <p className="text-xs font-medium text-slate-800 truncate">{customerLabel(s)}</p>
          <p className="text-[11px] text-muted-foreground">by {s.userName ?? "—"}</p>
        </div>
      ),
    },
    { key: "type", header: "Type", render: (s) => <span className="text-xs">{humanize(s.type)}</span> },
    {
      key: "items",
      header: "Items",
      className: "text-center",
      render: (s) => <Badge variant="outline" className="text-[11px]">{s._count?.items ?? s.items?.length ?? 0}</Badge>,
    },
    {
      key: "total",
      header: "Total",
      className: "text-right",
      render: (s) => <span className="text-xs font-medium tabular-nums">{formatNPR(s.total)}</span>,
    },
    {
      key: "paidAmount",
      header: "Paid",
      className: "text-right",
      render: (s) => <span className="text-xs tabular-nums">{formatNPR(s.paidAmount)}</span>,
    },
    {
      key: "balance",
      header: "Balance",
      className: "text-right",
      render: (s) => {
        const b = s.status === "CANCELLED" ? 0 : Math.max(0, s.total - s.paidAmount);
        return (
          <span className={`text-xs tabular-nums ${b > 0 ? "text-red-600 font-medium" : "text-muted-foreground"}`}>
            {formatNPR(b)}
          </span>
        );
      },
    },
    { key: "status", header: "Status", render: (s) => <StatusBadge value={s.status} /> },
    { key: "paymentStatus", header: "Payment", render: (s) => <StatusBadge value={s.paymentStatus} /> },
    {
      key: "actions",
      header: "",
      className: "text-right w-16",
      render: () => <ChevronRight className="h-4 w-4 text-muted-foreground" />,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Sales History"
        description="All invoices, pending approvals and collections"
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <StatCard label="Today's Sales" value={formatNPR(stats.today)} icon={Receipt} tone="brand" />
        <StatCard label="This Month" value={formatNPR(stats.month)} icon={CalendarDays} />
        <StatCard label="Transactions" value={stats.transactions} icon={Hash} hint="Non-cancelled invoices" />
        <StatCard
          label="Outstanding"
          value={formatNPR(stats.outstanding)}
          icon={Wallet}
          tone={stats.outstanding > 0 ? "danger" : "success"}
          hint="Uncollected balances"
        />
      </div>

      {/* Pending approval */}
      <Card className="border shadow-none mb-4">
        <CardHeader className="pb-2 px-4 pt-4">
          <CardTitle className="text-sm flex items-center gap-2">
            <Clock className="h-4 w-4 text-amber-600" /> Pending Approval
            {pending.length > 0 && (
              <Badge variant="outline" className="text-[11px] border-amber-200 bg-amber-50 text-amber-700">
                {pending.length}
              </Badge>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="px-4 pb-4">
          {pendingQuery.isLoading ? (
            <div className="flex items-center gap-2 py-3 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading...
            </div>
          ) : pending.length === 0 ? (
            <p className="text-xs text-muted-foreground py-2">No sales awaiting discount approval.</p>
          ) : (
            <div className="max-h-96 overflow-y-auto divide-y">
              {pending.map((s) => (
                <div key={s.id} className="flex items-center justify-between gap-3 py-2">
                  <div
                    className="min-w-0 cursor-pointer"
                    onClick={() => navigate("invoice-details", { id: s.id })}
                  >
                    <p className="text-xs">
                      <span className="font-mono font-medium">{s.number}</span>
                      <span className="text-muted-foreground"> · {formatDate(s.date)} · by {s.userName ?? "—"}</span>
                    </p>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {customerLabel(s)} · {s._count?.items ?? 0} item(s) · Total {formatNPR(s.total)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge variant="outline" className="text-[11px] border-amber-200 bg-amber-50 text-amber-700 whitespace-nowrap">
                      -{formatNPR(s.discountTotal)} ({discountPercent(s)}%)
                    </Badge>
                    {isAdmin && (
                      <>
                        <Button
                          size="sm"
                          className="h-7 text-xs"
                          disabled={approveMutation.isPending}
                          onClick={() => setApproving(s)}
                        >
                          <Check className="h-3.5 w-3.5 mr-1" /> Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs text-red-600 border-red-200 hover:bg-red-50"
                          disabled={rejectMutation.isPending}
                          onClick={() => setRejecting(s)}
                        >
                          <X className="h-3.5 w-3.5 mr-1" /> Reject
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <DataTable
        columns={columns}
        rows={rows}
        loading={isLoading}
        emptyMessage="No sales found"
        onRowClick={(s) => navigate("invoice-details", { id: s.id })}
        toolbar={
          <>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="h-8 w-[150px] text-xs"><SelectValue placeholder="Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL" className="text-xs">All statuses</SelectItem>
                {["COMPLETED", "PENDING_APPROVAL", "CANCELLED"].map((v) => (
                  <SelectItem key={v} value={v} className="text-xs">{humanize(v)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={paymentStatus} onValueChange={setPaymentStatus}>
              <SelectTrigger className="h-8 w-[150px] text-xs"><SelectValue placeholder="Payment" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL" className="text-xs">All payments</SelectItem>
                {["PAID", "PARTIALLY_PAID", "UNPAID"].map((v) => (
                  <SelectItem key={v} value={v} className="text-xs">{humanize(v)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={type} onValueChange={setType}>
              <SelectTrigger className="h-8 w-[150px] text-xs"><SelectValue placeholder="Type" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL" className="text-xs">All types</SelectItem>
                {["MOTORCYCLE", "PARTS", "ACCESSORIES", "MIXED"].map((v) => (
                  <SelectItem key={v} value={v} className="text-xs">{humanize(v)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Invoice # or customer..."
              className="h-8 w-full sm:w-52 text-xs bg-white"
            />
          </>
        }
      />

      <ConfirmDialog
        open={!!approving}
        onOpenChange={(o) => !o && setApproving(null)}
        title={`Approve sale ${approving?.number ?? ""}?`}
        description={
          approving
            ? `Requested discount: ${formatNPR(approving.discountTotal)} (${discountPercent(approving)}%). Approving will deduct stock and complete the invoice.`
            : undefined
        }
        confirmLabel="Approve & Deduct Stock"
        loading={approveMutation.isPending}
        onConfirm={() => approving && approveMutation.mutate(approving.id)}
      />

      <ConfirmDialog
        open={!!rejecting}
        onOpenChange={(o) => !o && setRejecting(null)}
        title={`Reject discount request ${rejecting?.number ?? ""}?`}
        description="The invoice will be cancelled. No stock was ever deducted for this draft."
        confirmLabel="Reject"
        destructive
        loading={rejectMutation.isPending}
        onConfirm={() => rejecting && rejectMutation.mutate(rejecting.id)}
      />
    </div>
  );
}
