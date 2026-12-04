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
import { formatNPR, formatNepalDate, humanize } from "@/lib/format";
import {
  PAYMENT_STATUSES,
  SALE_STATUSES,
  type Sale,
  type SaleSummary,
  type SaleStatus,
} from "@/lib/types";
import { pageItems, type PagedList } from "@/lib/pagination";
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
  Ban,
  Loader2,
  ChevronRight,
} from "lucide-react";
import { useDebouncedValue } from "./hooks";

type SaleRow = SaleSummary;

type SalesStatistics = {
  totalSales: number;
  pendingSales: number;
  completedSales: number;
  totalRevenue: number;
  pendingPayments: number;
};

export function SalesHistoryView() {
  const navigate = useNav((s) => s.navigate);
  const role = useAuth((s) => s.user?.role);
  const canManageSaleStatus = role === "ADMIN" || role === "SALES";
  const qc = useQueryClient();

  const [status, setStatus] = useState("ALL");
  const [paymentStatus, setPaymentStatus] = useState("ALL");
  const [type, setType] = useState("ALL");
  const [searchTerm, setSearchTerm] = useState("");
  const search = useDebouncedValue(searchTerm.trim(), 350);

  const { data, isLoading } = useQuery({
    queryKey: ["sales", "list", status, paymentStatus, type, search],
    queryFn: async () => {
      const result = await api.get<PagedList<SaleSummary>>(
        `/api/sales${qs({ status, paymentStatus, type, search: search || undefined })}`
      );
      return pageItems(result);
    },
    retry: 1,
  });
  const rows = useMemo(() => data ?? [], [data]);

  const pending = useMemo(() => rows.filter((sale) => sale.status === "DRAFT"), [rows]);

  const [statusChange, setStatusChange] = useState<{
    sale: SaleSummary;
    nextStatus: SaleStatus;
  } | null>(null);
  const [statusReason, setStatusReason] = useState("");

  const statusMutation = useMutation({
    mutationFn: ({ sale, nextStatus, reason }: {
      sale: SaleSummary;
      nextStatus: SaleStatus;
      reason?: string;
    }) => api.patch<Sale>(`/api/sales/${sale.id}/status`, { status: nextStatus, reason }),
    onSuccess: (_updated, variables) => {
      toast.success(
        variables.nextStatus === "INVOICED"
          ? "Invoice issued and stock deducted"
          : "Draft sale cancelled"
      );
      qc.invalidateQueries({ queryKey: ["sales"] });
      qc.invalidateQueries({ queryKey: ["sales", "statistics"] });
      qc.invalidateQueries({ queryKey: ["sale", variables.sale.id] });
      qc.invalidateQueries({ queryKey: ["products"] });
      qc.invalidateQueries({ queryKey: ["motorcycles"] });
      qc.invalidateQueries({ queryKey: ["pos-products"] });
      setStatusChange(null);
      setStatusReason("");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed to change sale status"),
  });

  // ------- stats -------
  const { data: stats, isLoading: statsLoading } = useQuery({
  queryKey: ["sales", "statistics"],
  queryFn: () =>
    api.get<SalesStatistics>("/api/statistics/sales"),
  retry: 1,
});

  const columns: Column<SaleRow>[] = [
    {
      key: "invoiceNo",
      header: "Invoice",
      className: "font-mono text-xs font-medium",
      render: (s) => <span className="font-mono text-xs font-medium">{s.invoiceNo}</span>,
    },
    {
      key: "invoicedAt",
      header: "Date",
      render: (s) => <span className="text-xs whitespace-nowrap">{formatNepalDate(s.invoicedAt ?? s.createdAt)}</span>,
    },
    {
      key: "customer",
      header: "Customer",
      render: (s) => (
        <div className="max-w-[180px]">
          <p className="text-xs font-medium text-slate-800 truncate">{s.customerName ?? "Walk-in Customer"}</p>
          <p className="text-[11px] text-muted-foreground">by {s.salespersonName ?? "—"}</p>
        </div>
      ),
    },
    {
      key: "grandTotal",
      header: "Total",
      className: "text-right",
      render: (s) => <span className="text-xs font-medium tabular-nums">{formatNPR(s.grandTotal)}</span>,
    },
    {
      key: "paidAmount",
      header: "Paid",
      className: "text-right",
      render: (s) => <span className="text-xs tabular-nums">{formatNPR(s.paidAmount)}</span>,
    },
    {
      key: "outstanding",
      header: "Balance",
      className: "text-right",
      render: (s) => {
        const b = s.outstanding;
        return (
          <span className={`text-xs tabular-nums ${b > 0 ? "text-red-600 font-medium" : "text-muted-foreground"}`}>
            {formatNPR(b)}
          </span>
        );
      },
    },
    { key: "status", header: "Status", render: (s) => <StatusBadge value={s.status} /> },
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
        description="All invoices, payment balances and collections"
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
  <StatCard
    label="Total Sales"
    value={statsLoading ? "..." : stats?.totalSales ?? 0}
    icon={Hash}
    hint="All recorded sales"
  />

  <StatCard
    label="Pending Sales"
    value={statsLoading ? "..." : stats?.pendingSales ?? 0}
    icon={Clock}
    hint="Draft and outstanding invoices"
  />

  <StatCard
    label="Completed Sales"
    value={statsLoading ? "..." : stats?.completedSales ?? 0}
    icon={Receipt}
    hint="Fully paid invoices"
    tone="brand"
  />

  <StatCard
    label="Outstanding Payments"
    value={statsLoading ? "..." : formatNPR(stats?.pendingPayments ?? 0)}
    icon={Wallet}
    tone={(stats?.pendingPayments ?? 0) > 0 ? "danger" : "success"}
    hint="Uncollected balances"
  />
</div>
      {/* Draft sales */}
      <Card className="border shadow-none mb-4">
        <CardHeader className="pb-2 px-4 pt-4">
          <CardTitle className="text-sm flex items-center gap-2">
            <Clock className="h-4 w-4 text-amber-600" /> Draft Invoices
            {pending.length > 0 && (
              <Badge variant="outline" className="text-[11px] border-amber-200 bg-amber-50 text-amber-700">
                {pending.length}
              </Badge>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="px-4 pb-4">
          {isLoading ? (
            <div className="flex items-center gap-2 py-3 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading...
            </div>
          ) : pending.length === 0 ? (
            <p className="text-xs text-muted-foreground py-2">No draft invoices.</p>
          ) : (
            <div className="max-h-96 overflow-y-auto divide-y">
              {pending.map((s) => (
                <div key={s.id} className="flex items-center justify-between gap-3 py-2">
                  <div
                    className="min-w-0 cursor-pointer"
                    onClick={() => navigate("invoice-details", { id: s.id })}
                  >
                    <p className="text-xs">
                      <span className="font-mono font-medium">{s.invoiceNo}</span>
                      <span className="text-muted-foreground"> · {formatNepalDate(s.invoicedAt ?? s.createdAt)} · by {s.salespersonName ?? "—"}</span>
                    </p>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {s.customerName ?? "Walk-in Customer"} · Total {formatNPR(s.grandTotal)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {canManageSaleStatus && <Button
                      size="sm"
                      className="h-7 text-xs"
                      disabled={statusMutation.isPending}
                      onClick={() => setStatusChange({ sale: s, nextStatus: "INVOICED" })}
                    >
                      <Check className="h-3.5 w-3.5 mr-1" /> Issue Invoice
                    </Button>}
                    {canManageSaleStatus && <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs text-red-600 border-red-200 hover:bg-red-50"
                      disabled={statusMutation.isPending}
                      onClick={() => {
                        setStatusReason("");
                        setStatusChange({ sale: s, nextStatus: "CANCELLED" });
                      }}
                    >
                      <Ban className="h-3.5 w-3.5 mr-1" /> Cancel
                    </Button>}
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
                {SALE_STATUSES.map((v) => (
                  <SelectItem key={v} value={v} className="text-xs">{humanize(v)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={paymentStatus} onValueChange={setPaymentStatus}>
              <SelectTrigger className="h-8 w-[150px] text-xs"><SelectValue placeholder="Payment" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL" className="text-xs">All payments</SelectItem>
                {PAYMENT_STATUSES.map((v) => (
                  <SelectItem key={v} value={v} className="text-xs">{humanize(v)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={type} onValueChange={setType}>
              <SelectTrigger className="h-8 w-[150px] text-xs"><SelectValue placeholder="Type" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL" className="text-xs">All types</SelectItem>
                {["SPARE_PART", "ACCESSORY"].map((v) => (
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
        open={!!statusChange}
        onOpenChange={(open) => {
          if (!open) {
            setStatusChange(null);
            setStatusReason("");
          }
        }}
        title={
          statusChange?.nextStatus === "CANCELLED"
            ? `Cancel draft ${statusChange.sale.invoiceNo}?`
            : `Issue invoice ${statusChange?.sale.invoiceNo ?? ""}?`
        }
        description={
          statusChange?.nextStatus === "CANCELLED"
            ? "This permanently cancels the draft. No stock has been deducted."
            : "Issuing this invoice deducts stock and marks the sale as INVOICED."
        }
        confirmLabel={statusChange?.nextStatus === "CANCELLED" ? "Cancel Draft" : "Issue Invoice"}
        destructive={statusChange?.nextStatus === "CANCELLED"}
        loading={statusMutation.isPending}
        reasonInput={statusChange?.nextStatus === "CANCELLED" ? {
          value: statusReason,
          onChange: setStatusReason,
          label: "Cancellation reason",
          placeholder: "Enter why this draft is being cancelled",
          maxLength: 200,
          required: true,
        } : undefined}
        onConfirm={() => {
          if (!statusChange) return;
          statusMutation.mutate({
            sale: statusChange.sale,
            nextStatus: statusChange.nextStatus,
            reason: statusReason,
          });
        }}
      />
    </div>
  );
}
