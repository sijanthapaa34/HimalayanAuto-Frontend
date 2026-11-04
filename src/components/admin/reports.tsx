"use client";

// ADMIN MODULE — Reports (Sales | Inventory | Service | Customers)
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { api, qs } from "@/lib/api";
import { useAuth, useNav } from "@/lib/store";
import { formatNPR, formatDate, humanize } from "@/lib/format";
import { DataTable } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { StatCard } from "@/components/shared/stat-card";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Receipt,
  Wallet,
  Percent,
  AlertTriangle,
  Package,
  TrendingUp,
  Wrench,
  Users,
  UserPlus,
  RefreshCw,
  ClipboardList,
} from "lucide-react";

// ---------- helpers ----------

function todayISO(): string {
  const ktm = new Date(Date.now() + 5.75 * 60 * 60 * 1000);
  return ktm.toISOString().slice(0, 10);
}

function monthStartISO(): string {
  const ktm = new Date(Date.now() + 5.75 * 60 * 60 * 1000);
  return `${ktm.getUTCFullYear()}-${String(ktm.getUTCMonth() + 1).padStart(2, "0")}-01`;
}

function monthLabel(key: string): string {
  const [y, m] = key.split("-").map(Number);
  if (!y || !m) return key;
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" });
}

function compactNPR(v: number): string {
  const n = Math.abs(v);
  if (n >= 10000000) return (n / 10000000).toFixed(1).replace(/\.0$/, "") + "Cr";
  if (n >= 100000) return (n / 100000).toFixed(1).replace(/\.0$/, "") + "L";
  if (n >= 1000) return (n / 1000).toFixed(0) + "K";
  return String(Math.round(n));
}

function ReportCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card className="border shadow-none">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">{title}</CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

// ---------- types ----------

interface SalesRow {
  id: string;
  number: string;
  date: string;
  customerName: string;
  type: string;
  total: number;
  paidAmount: number;
  paymentStatus: string;
  status: string;
  userName?: string | null;
}

interface SalesReport {
  summary: { count: number; revenue: number; discounts: number; tax: number; outstanding: number };
  byDay: { date: string; total: number; count: number }[];
  byCategory: { category: string; total: number }[];
  byEmployee: { userName: string; total: number; count: number }[];
  byPaymentMethod: { method: string; amount: number; count: number }[];
  rows: SalesRow[];
}

interface InvRow {
  id: string;
  name: string;
  sku: string;
  category: string;
  brand?: string | null;
  stock: number;
  minStock: number;
  stockStatus: string;
  sellingPrice: number;
  costPrice?: number;
  stockValue?: number;
}

interface InventoryReport {
  valuation: { totalStockValue: number; totalRetailValue: number } | null;
  rows: InvRow[];
  lowStock: InvRow[];
  outOfStock: InvRow[];
  purchaseSummary: { count: number; total: number } | null;
  movementsSummary: { type: string; count: number }[];
}

interface JobRow {
  id: string;
  number: string;
  date: string;
  customerName: string;
  bike: string;
  serviceType: string;
  technicianName: string;
  status: string;
  total: number;
}

interface ServiceReport {
  summary: { totalJobs: number; completed: number; pending: number; revenue: number; laborRevenue: number };
  byTechnician: { technicianName: string; jobs: number; completed: number; revenue: number }[];
  byStatus: { status: string; count: number }[];
  partsConsumed: { name: string; sku: string; qty: number; revenue: number }[];
  rows: JobRow[];
}

interface CustStat {
  id?: string;
  name: string;
  phone: string;
  purchases: number;
  totalSpent: number;
}

interface CustomersReport {
  summary: { total: number; newInRange: number };
  newByMonth: { month: string; count: number }[];
  repeatCustomers: CustStat[];
  topCustomers: CustStat[];
  serviceFrequency: { name: string; visits: number; lastVisit?: string | null }[];
}

function useReport<T>(type: string, from: string, to: string) {
  return useQuery<T>({
    queryKey: ["reports", type, from, to],
    queryFn: () => api.get<T>(`/api/reports${qs({ type, from, to })}`),
    enabled: !!from && !!to,
  });
}

function useNavigate2() {
  return useNav((s) => s.navigate);
}

// ---------- Sales tab ----------

function SalesTab({ from, to }: { from: string; to: string }) {
  const navigate = useNavigate2();
  const { data, isLoading } = useReport<SalesReport>("sales", from, to);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Revenue" value={formatNPR(data?.summary?.revenue ?? 0)} icon={TrendingUp} tone="brand" hint="Completed invoices" />
        <StatCard label="Invoices" value={data?.summary?.count ?? 0} icon={Receipt} hint="In selected range" />
        <StatCard label="Discounts" value={formatNPR(data?.summary?.discounts ?? 0)} icon={Percent} tone="warning" />
        <StatCard
          label="Outstanding"
          value={formatNPR(data?.summary?.outstanding ?? 0)}
          icon={Wallet}
          tone={(data?.summary?.outstanding ?? 0) > 0 ? "danger" : "success"}
          hint={`Tax collected ${formatNPR(data?.summary?.tax ?? 0)}`}
        />
      </div>

      <div className="grid lg:grid-cols-3 gap-3">
        <ReportCard title="By Category">
          {(data?.byCategory ?? []).length === 0 ? (
            <p className="text-xs text-muted-foreground py-4 text-center">No data in range</p>
          ) : (
            <div className="space-y-2">
              {(data?.byCategory ?? []).map((c) => (
                <div key={c.category} className="flex items-center justify-between text-xs">
                  <span className="text-slate-700">{humanize(c.category)}</span>
                  <span className="font-medium tabular-nums">{formatNPR(c.total)}</span>
                </div>
              ))}
            </div>
          )}
        </ReportCard>
        <ReportCard title="By Employee">
          {(data?.byEmployee ?? []).length === 0 ? (
            <p className="text-xs text-muted-foreground py-4 text-center">No data in range</p>
          ) : (
            <div className="space-y-2">
              {(data?.byEmployee ?? []).map((e) => (
                <div key={e.userName} className="flex items-center justify-between text-xs gap-2">
                  <span className="text-slate-700 truncate">{e.userName}</span>
                  <span className="shrink-0">
                    <span className="font-medium tabular-nums">{formatNPR(e.total)}</span>
                    <span className="text-muted-foreground"> · {e.count}</span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </ReportCard>
        <ReportCard title="By Payment Method">
          {(data?.byPaymentMethod ?? []).length === 0 ? (
            <p className="text-xs text-muted-foreground py-4 text-center">No payments in range</p>
          ) : (
            <div className="space-y-2">
              {(data?.byPaymentMethod ?? []).map((p) => (
                <div key={p.method} className="flex items-center justify-between text-xs gap-2">
                  <span className="text-slate-700">{humanize(p.method)}</span>
                  <span className="shrink-0">
                    <span className="font-medium tabular-nums">{formatNPR(p.amount)}</span>
                    <span className="text-muted-foreground"> · {p.count}</span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </ReportCard>
      </div>

      <ReportCard title="Daily Revenue">
        {(data?.byDay ?? []).length === 0 ? (
          <p className="text-xs text-muted-foreground py-4 text-center">No sales in range</p>
        ) : (
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.byDay ?? []} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} tickFormatter={(v: string) => v.slice(5)} />
                <YAxis tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} tickFormatter={(v: number) => compactNPR(v)} width={44} />
                <Tooltip formatter={(v) => formatNPR(Number(v))} contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                <Bar dataKey="total" fill="#ea580c" radius={[3, 3, 0, 0]} maxBarSize={24} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </ReportCard>

      <div>
        <h3 className="text-sm font-semibold mb-2">Invoices</h3>
        <DataTable<SalesRow>
          columns={[
            { key: "number", header: "Invoice", render: (r) => <span className="font-medium text-slate-800">{r.number}</span> },
            { key: "date", header: "Date", render: (r) => <span className="text-xs">{formatDate(r.date)}</span> },
            { key: "customerName", header: "Customer" },
            { key: "type", header: "Type", render: (r) => <Badge variant="outline" className="text-[11px]">{humanize(r.type)}</Badge> },
            { key: "total", header: "Total", className: "text-right", render: (r) => <span className="tabular-nums font-medium">{formatNPR(r.total)}</span> },
            {
              key: "balance",
              header: "Balance",
              className: "text-right",
              render: (r) => {
                const bal = r.total - r.paidAmount;
                return <span className={`tabular-nums ${bal > 0 ? "text-red-600 font-medium" : "text-muted-foreground"}`}>{formatNPR(Math.max(0, bal))}</span>;
              },
            },
            { key: "paymentStatus", header: "Payment", render: (r) => <StatusBadge value={r.paymentStatus} /> },
            { key: "status", header: "Status", render: (r) => <StatusBadge value={r.status} /> },
            { key: "userName", header: "Staff", render: (r) => <span className="text-xs">{r.userName ?? "—"}</span> },
          ]}
          rows={data?.rows ?? []}
          loading={isLoading}
          searchable
          searchPlaceholder="Search invoices..."
          pageSize={10}
          onRowClick={(r) => navigate("invoice-details", { id: r.id })}
        />
      </div>
    </div>
  );
}

// ---------- Inventory tab ----------

function InventoryTab({ from, to }: { from: string; to: string }) {
  const user = useAuth((s) => s.user);
  const navigate = useNavigate2();
  const showCost = user?.role !== "SALES";
  const { data, isLoading } = useReport<InventoryReport>("inventory", from, to);

  return (
    <div className="space-y-4">
      {data?.valuation && (
        <div className="grid grid-cols-2 gap-3">
          <StatCard label="Stock Value (at cost)" value={formatNPR(data.valuation.totalStockValue)} icon={Package} tone="brand" hint="Active products only" />
          <StatCard label="Retail Value" value={formatNPR(data.valuation.totalRetailValue)} icon={TrendingUp} tone="success" hint="At selling price" />
        </div>
      )}

      <div>
        <h3 className="text-sm font-semibold mb-2">Products</h3>
        <DataTable<InvRow>
          columns={[
            {
              key: "name",
              header: "Product",
              render: (r) => (
                <div>
                  <p className="font-medium text-slate-800">{r.name}</p>
                  <p className="text-[11px] text-muted-foreground font-mono">{r.sku}</p>
                </div>
              ),
            },
            { key: "category", header: "Category", render: (r) => <Badge variant="outline" className="text-[11px]">{humanize(r.category)}</Badge> },
            { key: "brand", header: "Brand", render: (r) => <span className="text-xs">{r.brand ?? "—"}</span> },
            { key: "stock", header: "Stock", className: "text-center", render: (r) => <span className="tabular-nums font-medium">{r.stock}</span> },
            { key: "minStock", header: "Min", className: "text-center", render: (r) => <span className="tabular-nums text-xs text-muted-foreground">{r.minStock}</span> },
            { key: "stockStatus", header: "Status", render: (r) => <StatusBadge value={r.stockStatus} /> },
            ...(showCost
              ? [
                  {
                    key: "costPrice",
                    header: "Cost",
                    className: "text-right",
                    render: (r: InvRow) => <span className="tabular-nums text-xs">{formatNPR(r.costPrice ?? 0)}</span>,
                  },
                  {
                    key: "stockValue",
                    header: "Stock Value",
                    className: "text-right",
                    render: (r: InvRow) => <span className="tabular-nums text-xs">{formatNPR(r.stockValue ?? 0)}</span>,
                  },
                ]
              : []),
            { key: "sellingPrice", header: "Price", className: "text-right", render: (r) => <span className="tabular-nums text-xs">{formatNPR(r.sellingPrice)}</span> },
          ]}
          rows={data?.rows ?? []}
          loading={isLoading}
          searchable
          searchPlaceholder="Search products..."
          pageSize={10}
          onRowClick={(r) => navigate("product-details", { id: r.id })}
        />
      </div>

      <div className="grid lg:grid-cols-2 gap-3">
        <ReportCard title={`Low Stock (${data?.lowStock?.length ?? 0})`}>
          {(data?.lowStock ?? []).length === 0 ? (
            <p className="text-xs text-muted-foreground py-4 text-center">No low stock items</p>
          ) : (
            <div className="max-h-64 overflow-y-auto [scrollbar-width:thin] divide-y">
              {(data?.lowStock ?? []).map((r) => (
                <button
                  key={r.id}
                  className="w-full text-left py-2 flex items-center gap-2 hover:bg-slate-50 rounded px-1 min-h-[44px]"
                  onClick={() => navigate("product-details", { id: r.id })}
                >
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                  <span className="text-xs truncate flex-1">{r.name}</span>
                  <span className="text-[11px] tabular-nums shrink-0">
                    <span className="text-amber-600 font-semibold">{r.stock}</span>
                    <span className="text-muted-foreground"> / {r.minStock}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </ReportCard>
        <ReportCard title={`Out of Stock (${data?.outOfStock?.length ?? 0})`}>
          {(data?.outOfStock ?? []).length === 0 ? (
            <p className="text-xs text-muted-foreground py-4 text-center">Everything is in stock</p>
          ) : (
            <div className="max-h-64 overflow-y-auto [scrollbar-width:thin] divide-y">
              {(data?.outOfStock ?? []).map((r) => (
                <button
                  key={r.id}
                  className="w-full text-left py-2 flex items-center gap-2 hover:bg-slate-50 rounded px-1 min-h-[44px]"
                  onClick={() => navigate("product-details", { id: r.id })}
                >
                  <Package className="h-3.5 w-3.5 text-red-500 shrink-0" />
                  <span className="text-xs truncate flex-1">{r.name}</span>
                  <span className="text-[11px] font-mono text-muted-foreground shrink-0">{r.sku}</span>
                </button>
              ))}
            </div>
          )}
        </ReportCard>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-muted-foreground mr-1">Movements in range:</span>
        {(data?.movementsSummary ?? []).length === 0 ? (
          <span className="text-xs text-muted-foreground">none</span>
        ) : (
          (data?.movementsSummary ?? []).map((m) => (
            <Badge key={m.type} variant="outline" className="text-[11px]">
              {humanize(m.type)}: {m.count}
            </Badge>
          ))
        )}
        {data?.purchaseSummary && (
          <Badge variant="outline" className="text-[11px] bg-slate-50">
            Purchases: {data.purchaseSummary.count} ({formatNPR(data.purchaseSummary.total)})
          </Badge>
        )}
      </div>
    </div>
  );
}

// ---------- Service tab ----------

function ServiceTab({ from, to }: { from: string; to: string }) {
  const navigate = useNavigate2();
  const { data, isLoading } = useReport<ServiceReport>("service", from, to);
  const partsRevenue = (data?.summary?.revenue ?? 0) - (data?.summary?.laborRevenue ?? 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Total Jobs" value={data?.summary?.totalJobs ?? 0} icon={ClipboardList} hint={`${data?.summary?.pending ?? 0} pending`} />
        <StatCard label="Completed" value={data?.summary?.completed ?? 0} icon={Wrench} tone="success" />
        <StatCard label="Labor Revenue" value={formatNPR(data?.summary?.laborRevenue ?? 0)} icon={TrendingUp} tone="brand" />
        <StatCard label="Parts Revenue" value={formatNPR(partsRevenue)} icon={Package} hint={`Total ${formatNPR(data?.summary?.revenue ?? 0)}`} />
      </div>

      <div className="grid lg:grid-cols-2 gap-3">
        <ReportCard title="By Technician">
          {(data?.byTechnician ?? []).length === 0 ? (
            <p className="text-xs text-muted-foreground py-4 text-center">No jobs in range</p>
          ) : (
            <div className="space-y-2">
              {(data?.byTechnician ?? []).map((t) => (
                <div key={t.technicianName} className="flex items-center justify-between text-xs gap-2">
                  <span className="text-slate-700 truncate">{t.technicianName}</span>
                  <span className="shrink-0">
                    <span className="font-medium tabular-nums">{formatNPR(t.revenue)}</span>
                    <span className="text-muted-foreground"> · {t.completed}/{t.jobs} done</span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </ReportCard>
        <ReportCard title="Parts Consumed">
          {(data?.partsConsumed ?? []).length === 0 ? (
            <p className="text-xs text-muted-foreground py-4 text-center">No parts used in range</p>
          ) : (
            <div className="max-h-64 overflow-y-auto [scrollbar-width:thin] divide-y">
              {(data?.partsConsumed ?? []).map((p, i) => (
                <div key={p.sku + i} className="py-2 flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-slate-800 truncate">{p.name}</p>
                    <p className="text-[11px] text-muted-foreground font-mono">{p.sku}</p>
                  </div>
                  <span className="text-[11px] text-muted-foreground shrink-0">×{p.qty}</span>
                  <span className="text-xs font-medium tabular-nums shrink-0">{formatNPR(p.revenue)}</span>
                </div>
              ))}
            </div>
          )}
        </ReportCard>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-muted-foreground mr-1">By status:</span>
        {(data?.byStatus ?? []).map((s) => (
          <Badge key={s.status} variant="outline" className="text-[11px]">
            {humanize(s.status)}: {s.count}
          </Badge>
        ))}
      </div>

      <div>
        <h3 className="text-sm font-semibold mb-2">Job Cards</h3>
        <DataTable<JobRow>
          columns={[
            { key: "number", header: "Job Card", render: (r) => <span className="font-medium text-slate-800">{r.number}</span> },
            { key: "date", header: "Date", render: (r) => <span className="text-xs">{formatDate(r.date)}</span> },
            { key: "customerName", header: "Customer" },
            { key: "bike", header: "Bike", render: (r) => <span className="text-xs">{r.bike}</span> },
            { key: "serviceType", header: "Service", render: (r) => <span className="text-xs">{humanize(r.serviceType)}</span> },
            { key: "technicianName", header: "Technician", render: (r) => <span className="text-xs">{r.technicianName}</span> },
            { key: "status", header: "Status", render: (r) => <StatusBadge value={r.status} /> },
            { key: "total", header: "Total", className: "text-right", render: (r) => <span className="tabular-nums font-medium">{formatNPR(r.total)}</span> },
          ]}
          rows={data?.rows ?? []}
          loading={isLoading}
          searchable
          searchPlaceholder="Search job cards..."
          pageSize={10}
          onRowClick={(r) => navigate("jobcard-details", { id: r.id })}
        />
      </div>
    </div>
  );
}

// ---------- Customers tab ----------

function CustomersTab({ from, to }: { from: string; to: string }) {
  const { data, isLoading } = useReport<CustomersReport>("customers", from, to);
  const monthly = (data?.newByMonth ?? []).map((m) => ({ ...m, label: monthLabel(m.month) }));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <StatCard label="Total Customers" value={data?.summary?.total ?? 0} icon={Users} />
        <StatCard label="New in Range" value={data?.summary?.newInRange ?? 0} icon={UserPlus} tone="brand" />
      </div>

      <div className="grid lg:grid-cols-2 gap-3">
        <ReportCard title="New Customers by Month">
          {(data?.newByMonth ?? []).length === 0 ? (
            <p className="text-xs text-muted-foreground py-4 text-center">No data</p>
          ) : (
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthly} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} width={26} allowDecimals={false} />
                  <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                  <Bar dataKey="count" fill="#ea580c" radius={[3, 3, 0, 0]} maxBarSize={32} name="New customers" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </ReportCard>
        <ReportCard title="Service Frequency (2+ visits)">
          {(data?.serviceFrequency ?? []).length === 0 ? (
            <p className="text-xs text-muted-foreground py-4 text-center">No repeat service customers yet</p>
          ) : (
            <div className="max-h-56 overflow-y-auto [scrollbar-width:thin] divide-y">
              {(data?.serviceFrequency ?? []).map((c, i) => (
                <div key={c.name + i} className="py-2 flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-slate-800 truncate">{c.name}</p>
                    <p className="text-[11px] text-muted-foreground">Last visit {formatDate(c.lastVisit ?? null)}</p>
                  </div>
                  <Badge variant="outline" className="text-[11px] shrink-0">
                    {c.visits} visits
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </ReportCard>
      </div>

      <div className="grid lg:grid-cols-2 gap-3">
        <div>
          <h3 className="text-sm font-semibold mb-2">Top Customers by Spend</h3>
          <DataTable<CustStat>
            columns={[
              {
                key: "name",
                header: "Customer",
                render: (r) => (
                  <div>
                    <p className="font-medium text-slate-800">{r.name}</p>
                    <p className="text-[11px] text-muted-foreground font-mono">+977 {r.phone}</p>
                  </div>
                ),
              },
              { key: "purchases", header: "Purchases", className: "text-center", render: (r) => <Badge variant="outline" className="text-[11px]">{r.purchases}</Badge> },
              { key: "totalSpent", header: "Total Spent", className: "text-right", render: (r) => <span className="tabular-nums font-medium">{formatNPR(r.totalSpent)}</span> },
            ]}
            rows={data?.topCustomers ?? []}
            loading={isLoading}
            pageSize={10}
            emptyMessage="No customer purchases yet"
          />
        </div>
        <div>
          <h3 className="text-sm font-semibold mb-2">Repeat Customers (2+ purchases)</h3>
          <DataTable<CustStat>
            columns={[
              {
                key: "name",
                header: "Customer",
                render: (r) => (
                  <div>
                    <p className="font-medium text-slate-800">{r.name}</p>
                    <p className="text-[11px] text-muted-foreground font-mono">+977 {r.phone}</p>
                  </div>
                ),
              },
              { key: "purchases", header: "Purchases", className: "text-center", render: (r) => <Badge variant="outline" className="text-[11px]">{r.purchases}</Badge> },
              { key: "totalSpent", header: "Total Spent", className: "text-right", render: (r) => <span className="tabular-nums font-medium">{formatNPR(r.totalSpent)}</span> },
            ]}
            rows={data?.repeatCustomers ?? []}
            loading={isLoading}
            pageSize={10}
            emptyMessage="No repeat customers yet"
          />
        </div>
      </div>
    </div>
  );
}

// ---------- root ----------

export function ReportsView() {
  const qc = useQueryClient();
  const [tab, setTab] = useState("sales");
  const [from, setFrom] = useState(monthStartISO);
  const [to, setTo] = useState(todayISO);
  const user = useAuth((s) => s.user);

  const reload = () => qc.invalidateQueries({ queryKey: ["reports"] });

  return (
    <div>
      <PageHeader
        title="Reports"
        description={`Business reports · ${formatDate(from)} → ${formatDate(to)} · Nepal Time`}
        actions={
          <>
            <div className="flex items-center gap-1.5">
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-8 text-xs w-[140px] bg-white" aria-label="From date" />
              <span className="text-xs text-muted-foreground">→</span>
              <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-8 text-xs w-[140px] bg-white" aria-label="To date" />
            </div>
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              onClick={() => {
                setFrom(monthStartISO());
                setTo(todayISO());
                reload();
              }}
              title="Reset to this month and refresh"
            >
              <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> Reload
            </Button>
          </>
        }
      />

      <Tabs value={tab} onValueChange={setTab} className="space-y-4">
        <TabsList className="h-9">
          <TabsTrigger value="sales" className="text-xs h-8 px-3">Sales</TabsTrigger>
          <TabsTrigger value="inventory" className="text-xs h-8 px-3">Inventory</TabsTrigger>
          <TabsTrigger value="service" className="text-xs h-8 px-3">Service</TabsTrigger>
          <TabsTrigger value="customers" className="text-xs h-8 px-3">Customers</TabsTrigger>
        </TabsList>

        {/* Force remount per range so table pagination resets when filters change */}
        <TabsContent value="sales" key={`sales-${from}-${to}`}>
          <SalesTab from={from} to={to} />
        </TabsContent>
        <TabsContent value="inventory" key={`inventory-${from}-${to}`}>
          <InventoryTab from={from} to={to} />
        </TabsContent>
        <TabsContent value="service" key={`service-${from}-${to}`}>
          <ServiceTab from={from} to={to} />
        </TabsContent>
        <TabsContent value="customers" key={`customers-${from}-${to}`}>
          <CustomersTab from={from} to={to} />
        </TabsContent>
      </Tabs>

      {user?.role === "SALES" && (
        <p className="mt-4 text-[11px] text-muted-foreground">
          Note: cost prices, stock valuation and purchase figures are hidden for your role.
        </p>
      )}
    </div>
  );
}
