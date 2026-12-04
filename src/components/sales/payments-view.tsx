"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, qs } from "@/lib/api";
import { useNav } from "@/lib/store";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { DataTable, type Column } from "@/components/shared/data-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatNPR, formatNepalDateTime, humanize } from "@/lib/format";
import { Wallet, CalendarDays, Plus, FileText, Package } from "lucide-react";
import { PAYMENT_METHODS, type PaymentListItem } from "@/lib/types";
import { StatusBadge } from "@/components/shared/status-badge";
import { pageItems, type PagedList } from "@/lib/pagination";
import { RecordPaymentDialog } from "./record-payment-dialog";

type PaymentRow = PaymentListItem;

function methodLabel(m: string): string {
  return humanize(m);
}

export function PaymentsView() {
  const navigate = useNav((s) => s.navigate);
  const [method, setMethod] = useState("ALL");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [payOpen, setPayOpen] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["payments", method, from, to],
    queryFn: () => api.get<PagedList<PaymentRow>>(
      `/api/payments${qs({ method, from: from || undefined, to: to || undefined, page: 0, size: 100 })}`
    ),
    retry: 1,
  });
  const rows = useMemo(() => pageItems(data), [data]);

  const stats = useMemo(() => {
    const dateKey = (value: string) => new Date(value).toLocaleDateString("en-CA", {
      timeZone: "Asia/Kathmandu",
    });
    const todayKey = dateKey(new Date().toISOString());
    let today = 0;
    let month = 0;
    const byMethod: Record<string, number> = {};
    for (const p of rows) {
      if (p.status !== "CLEARED") continue;
      const date = p.clearedAt ?? p.createdAt;
      const key = dateKey(date);
      if (key === todayKey) today += p.amount;
      if (key.slice(0, 7) === todayKey.slice(0, 7)) month += p.amount;
      byMethod[p.method] = (byMethod[p.method] ?? 0) + p.amount;
    }
    return { today, month, byMethod };
  }, [rows]);

  const columns: Column<PaymentRow>[] = [
    {
      key: "number",
      header: "Receipt #",
      render: () => <span className="text-xs text-muted-foreground">—</span>,
    },
    {
      key: "createdAt",
      header: "Date",
      render: (p) => <span className="text-xs whitespace-nowrap">{formatNepalDateTime(p.clearedAt ?? p.createdAt)}</span>,
    },
    {
      key: "amount",
      header: "Amount",
      className: "text-right",
      render: (p) => <span className="text-xs font-semibold tabular-nums text-emerald-700">{formatNPR(p.amount)}</span>,
    },
    {
      key: "method",
      header: "Method",
      render: (p) => <span className="text-xs">{methodLabel(p.method)}</span>,
    },
    { key: "status", header: "Status", render: (p) => <StatusBadge value={p.status} /> },
    {
      key: "against",
      header: "Against",
      render: (p) => {
        return (
          <button
            className="text-xs font-mono text-orange-600 hover:underline"
            onClick={(e) => {
              e.stopPropagation();
              navigate("invoice-details", { id: p.saleId });
            }}
          >
            {p.invoiceNo}
          </button>
        );
      },
    },
    {
      key: "reference",
      header: "Reference",
      render: (p) => <span className="text-xs text-muted-foreground">{p.reference ?? "—"}</span>,
    },
    {
      key: "recordedBy",
      header: "Received By",
      render: (p) => <span className="text-xs font-mono">{p.recordedBy ?? "—"}</span>,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Payments"
        description="Payments recorded against sales invoices"
        actions={
          <Button size="sm" className="h-8 text-xs" onClick={() => setPayOpen(true)}>
            <Plus className="h-3.5 w-3.5 mr-1.5" /> Record Payment
          </Button>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <StatCard label="Received Today" value={formatNPR(stats.today)} icon={Wallet} tone="success" hint="Cleared payments in results" />
        <StatCard label="Received This Month" value={formatNPR(stats.month)} icon={CalendarDays} tone="brand" hint="Cleared payments in results" />
        <StatCard label="Cash" value={formatNPR(stats.byMethod["CASH"] ?? 0)} icon={Wallet} hint="Cleared payments in results" />
        <StatCard label="Bank / Wallet" value={formatNPR((stats.byMethod["BANK_TRANSFER"] ?? 0) + (stats.byMethod["ESEWA"] ?? 0) + (stats.byMethod["KHALTI"] ?? 0) + (stats.byMethod["FONEPAY"] ?? 0))} icon={FileText} hint="Cleared payments in results" />
      </div>

      {/* method breakdown chips */}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        {PAYMENT_METHODS.map((m) => (
          <span
            key={m}
            className="inline-flex items-center gap-1.5 rounded-full border bg-white px-2.5 py-1 text-[11px]"
          >
            <Package className="h-3 w-3 text-orange-600" />
            <span className="font-medium">{methodLabel(m)}</span>
            <span className="tabular-nums text-muted-foreground">{formatNPR(stats.byMethod[m] ?? 0)}</span>
          </span>
        ))}
      </div>

      <DataTable
        columns={columns}
        rows={rows}
        loading={isLoading}
        emptyMessage="No payments recorded"
        toolbar={
          <>
            <Select value={method} onValueChange={setMethod}>
              <SelectTrigger className="h-8 w-[150px] text-xs"><SelectValue placeholder="Method" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL" className="text-xs">All methods</SelectItem>
                {PAYMENT_METHODS.map((m) => (
                  <SelectItem key={m} value={m} className="text-xs">{methodLabel(m)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-8 w-[150px] text-xs bg-white" aria-label="From date" />
            <span className="text-xs text-muted-foreground">to</span>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-8 w-[150px] text-xs bg-white" aria-label="To date" />
          </>
        }
      />

      <RecordPaymentDialog open={payOpen} onOpenChange={setPayOpen} />
    </div>
  );
}
