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
import { formatNPR, formatDateTime, humanize } from "@/lib/format";
import { Wallet, CalendarDays, Plus, FileText, Package } from "lucide-react";
import type { Payment } from "@/lib/types";
import { useDebouncedValue } from "./hooks";
import { RecordPaymentDialog } from "./record-payment-dialog";

export interface PaymentRow extends Payment {
  sale?: { id: string; number: string } | null;
  jobCard?: { id: string; number: string } | null;
  purchase?: { id: string; number: string } | null;
}

const METHODS = ["CASH", "BANK_TRANSFER", "CARD", "QR_WALLET"] as const;

function methodLabel(m: string): string {
  if (m === "CASH") return "Cash";
  if (m === "BANK_TRANSFER") return "Bank Transfer";
  if (m === "CARD") return "Card";
  if (m === "QR_WALLET") return "QR / Wallet";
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
    queryFn: () => api.get<{ items: PaymentRow[] }>(`/api/payments${qs({ method, from: from || undefined, to: to || undefined })}`),
    retry: 1,
  });
  const rows = useMemo(() => data?.items ?? [], [data]);

  const stats = useMemo(() => {
    const now = new Date();
    const todayStr = now.toDateString();
    let today = 0;
    let month = 0;
    const byMethod: Record<string, number> = {};
    for (const p of rows) {
      const d = new Date(p.date);
      if (d.toDateString() === todayStr) today += p.amount;
      if (d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()) month += p.amount;
      byMethod[p.method] = (byMethod[p.method] ?? 0) + p.amount;
    }
    return { today, month, byMethod };
  }, [rows]);

  const columns: Column<PaymentRow>[] = [
    {
      key: "number",
      header: "Number",
      render: (p) => <span className="font-mono text-xs font-medium">{p.number}</span>,
    },
    {
      key: "date",
      header: "Date",
      render: (p) => <span className="text-xs whitespace-nowrap">{formatDateTime(p.date)}</span>,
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
    {
      key: "against",
      header: "Against",
      render: (p) => {
        if (p.sale) {
          return (
            <button
              className="text-xs font-mono text-orange-600 hover:underline"
              onClick={(e) => {
                e.stopPropagation();
                navigate("invoice-details", { id: p.sale!.id });
              }}
            >
              {p.sale.number}
            </button>
          );
        }
        if (p.jobCard) {
          return (
            <button
              className="text-xs font-mono text-orange-600 hover:underline"
              onClick={(e) => {
                e.stopPropagation();
                navigate("jobcard-details", { id: p.jobCard!.id });
              }}
            >
              {p.jobCard.number}
            </button>
          );
        }
        if (p.purchase) {
          return <span className="text-xs font-mono">{p.purchase.number}</span>;
        }
        return <span className="text-xs text-muted-foreground">—</span>;
      },
    },
    {
      key: "reference",
      header: "Reference",
      render: (p) => <span className="text-xs text-muted-foreground">{p.reference ?? "—"}</span>,
    },
    {
      key: "userName",
      header: "Received By",
      render: (p) => <span className="text-xs">{p.userName ?? "—"}</span>,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Payments"
        description="All money received against invoices, job cards and purchases"
        actions={
          <Button size="sm" className="h-8 text-xs" onClick={() => setPayOpen(true)}>
            <Plus className="h-3.5 w-3.5 mr-1.5" /> Record Payment
          </Button>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <StatCard label="Received Today" value={formatNPR(stats.today)} icon={Wallet} tone="success" />
        <StatCard label="Received This Month" value={formatNPR(stats.month)} icon={CalendarDays} tone="brand" />
        <StatCard label="Cash" value={formatNPR(stats.byMethod["CASH"] ?? 0)} icon={Wallet} hint="All time (shown)" />
        <StatCard label="Bank / Card / QR" value={formatNPR((stats.byMethod["BANK_TRANSFER"] ?? 0) + (stats.byMethod["CARD"] ?? 0) + (stats.byMethod["QR_WALLET"] ?? 0))} icon={FileText} hint="All time (shown)" />
      </div>

      {/* method breakdown chips */}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        {METHODS.map((m) => (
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
                {METHODS.map((m) => (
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
