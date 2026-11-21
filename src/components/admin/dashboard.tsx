"use client";

// ADMIN MODULE — role-aware dashboards (ADMIN / SERVICE / SALES)
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
} from "recharts";
import { api } from "@/lib/api";
import { useAuth, useNav } from "@/lib/store";
import { formatNPR, humanize, timeAgo } from "@/lib/format";
import { StatusBadge } from "@/components/shared/status-badge";
import { StatCard } from "@/components/shared/stat-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Bike,
  Package,
  PackageX,
  ShoppingCart,
  Wallet,
  Wrench,
  WrenchIcon,
  Users,
  CalendarClock,
  Receipt,
  Plus,
  ArrowRight,
  ClipboardList,
  Truck,
  History,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";

// ---------- shared bits ----------

const SCROLL = "max-h-64 overflow-y-auto [scrollbar-width:thin] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar]:h-1.5 [&::-webkit-scrollbar-thumb]:bg-slate-300 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-track]:bg-transparent";

const CATEGORY_COLORS: Record<string, string> = {
  MOTORCYCLE: "#ea580c",
  PARTS: "#475569",
  ACCESSORIES: "#059669",
  MIXED: "#d97706",
};

function compactNPR(v: number): string {
  const n = Math.abs(v);
  const sign = v < 0 ? "-" : "";
  if (n >= 10000000) return sign + (n / 10000000).toFixed(1).replace(/\.0$/, "") + "Cr";
  if (n >= 100000) return sign + (n / 100000).toFixed(1).replace(/\.0$/, "") + "L";
  if (n >= 1000) return sign + (n / 1000).toFixed(0) + "K";
  return sign + String(Math.round(n));
}

function monthLabel(key: string): string {
  const [y, m] = key.split("-").map(Number);
  if (!y || !m) return key;
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" });
}

/** Kathmandu-time greeting pieces (UTC+5:45). */
function useKtmGreeting() {
  return useMemo(() => {
    const ktm = new Date(Date.now() + 5.75 * 60 * 60 * 1000);
    const h = ktm.getUTCHours();
    const greeting = h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
    const dateStr = ktm.toLocaleDateString("en-GB", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
    return { greeting, dateStr };
  }, []);
}

// ---------- payload types (defensive, optional) ----------

interface DashSale {
  id: string;
  number: string;
  date: string;
  total: number;
  paymentStatus: string;
  status: string;
  customerName: string;
  userName?: string | null;
}
interface DashJob {
  id: string;
  number: string;
  date: string;
  status: string;
  serviceType: string;
  total: number;
  customerName?: string;
  bike?: string | null;
  technicianName?: string | null;
}
interface DashProduct {
  id: string;
  name: string;
  sku: string;
  stock: number;
  minStock: number;
  category?: string;
}
interface DashMovement {
  id: string;
  quantity: number;
  type: string;
  reference?: string | null;
  userName?: string | null;
  createdAt: string;
  product?: { id: string; name: string; sku: string } | null;
}
interface DashPayload {
  salesToday?: number;
  salesMonth?: number;
  pendingPayments?: number;
  customersTotal?: number;
  customersNewMonth?: number;
  suppliersActive?: number;
  lowStockItems?: DashProduct[];
  lowStockCount?: number;
  outOfStockCount?: number;
  recentSales?: DashSale[];
  recentMovements?: DashMovement[];
  pendingApprovals?: { count?: number; total?: number };
  motorcycles?: { inStock: number; reserved: number; sold: number; inTransit: number; total: number };
  productsCount?: { parts: number; accessories: number };
  jobCards?: { today: number; pending: number; completedToday: number; overdue: number; open: number; inProgress: number; waitingParts: number; ready: number };
  salesByCategory30d?: { category: string; total: number }[];
  monthlySales?: { month: string; total: number }[];
  serviceJobsMonthly?: { month: string; count: number }[];
  inventoryDistribution?: { category: string; count: number; stockValue: number }[];
  recentJobCards?: DashJob[];
  topProducts?: { name: string; qty: number; revenue: number }[];
  todayAppointments?: { id: string; number: string; timeSlot?: string | null; serviceType: string; status: string; jobCardId?: string | null; customerName: string; bikeReg: string }[];
  recentPurchases?: { id: string; number: string; date: string; status: string; paymentStatus: string; total: number; supplierName: string }[];
  todayJobs?: DashJob[];
  activeJobCards?: DashJob[];
  recentTransactions?: DashSale[];
  mySalesToday?: { count: number; total: number };
  topSellingProducts?: { name: string; qty: number; revenue: number }[];
  motorcyclesAvailable?: number;
  pendingPaymentsList?: { id: string; number: string; customerName: string; balance: number; date: string }[];
}

function useDashboard() {
  return useQuery<DashPayload>({
    queryKey: ["dashboard"],
    queryFn: () => api.get<DashPayload>("/api/statistics/dashboard"),
    refetchInterval: 60_000,
  });
}

function Greeting({ roleChip }: { roleChip: string }) {
  const user = useAuth((s) => s.user);
  const { greeting, dateStr } = useKtmGreeting();
  const firstName = (user?.name ?? "there").split(" ")[0];
  return (
    <div className="mb-5">
      <div className="flex items-center gap-2 flex-wrap">
        <h1 className="text-lg sm:text-xl font-semibold text-slate-900">
          {greeting}, {firstName}
        </h1>
        <Badge variant="outline" className="text-[11px] bg-orange-50 text-orange-700 border-orange-200">
          {roleChip}
        </Badge>
      </div>
      <p className="text-xs text-muted-foreground mt-0.5">{dateStr} · Nepal Time</p>
    </div>
  );
}

function QuickActions({ actions }: { actions: { label: string; icon: React.ComponentType<{ className?: string }>; onClick: () => void }[] }) {
  return (
    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 mb-4">
      {actions.map((a) => (
        <button
          key={a.label}
          onClick={a.onClick}
          className="flex flex-col items-center gap-1.5 rounded-lg border bg-white px-2 py-3 text-center hover:border-orange-300 hover:bg-orange-50/40 transition-colors min-h-[44px]"
        >
          <a.icon className="h-4 w-4 text-orange-600" />
          <span className="text-[11px] font-medium text-slate-700 leading-tight">{a.label}</span>
        </button>
      ))}
    </div>
  );
}

function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card className="border shadow-none">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="h-56 w-full">{children}</div>
      </CardContent>
    </Card>
  );
}

function MiniListCard({
  title,
  action,
  children,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Card className="border shadow-none">
      <CardHeader className="pb-2 flex-row items-center justify-between space-y-0">
        <CardTitle className="text-sm">{title}</CardTitle>
        {action}
      </CardHeader>
      <CardContent className={SCROLL}>{children}</CardContent>
    </Card>
  );
}

function EmptyMini({ text }: { text: string }) {
  return <p className="py-6 text-center text-xs text-muted-foreground">{text}</p>;
}

function SkeletonDashboard() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-8 w-64" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-20" />
        ))}
      </div>
      <div className="grid lg:grid-cols-2 gap-3">
        <Skeleton className="h-64" />
        <Skeleton className="h-64" />
      </div>
      <div className="grid lg:grid-cols-2 xl:grid-cols-4 gap-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-48" />
        ))}
      </div>
    </div>
  );
}

// ============================================================
// ADMIN dashboard
// ============================================================

function AdminDashboard({ data, isLoading }: { data?: DashPayload; isLoading: boolean }) {
  const navigate = useNav((s) => s.navigate);
  const jobCards = data?.jobCards;
  const monthly = (data?.monthlySales ?? []).map((m) => ({ ...m, label: monthLabel(m.month) }));
  const cats = data?.salesByCategory30d ?? [];
  const catsTotal = cats.reduce((s, c) => s + c.total, 0);
  const serviceMonthly = (data?.serviceJobsMonthly ?? []).map((m) => ({ ...m, label: monthLabel(m.month) }));

  return (
    <div>
      <Greeting roleChip="Administrator" />

      <QuickActions
        actions={[
          { label: "Add Motorcycle", icon: Bike, onClick: () => navigate("motorcycles") },
          { label: "Add Spare Part", icon: Package, onClick: () => navigate("inventory") },
          { label: "Record Purchase", icon: Truck, onClick: () => navigate("purchase-details", { id: "new" }) },
          { label: "Create Job Card", icon: Wrench, onClick: () => navigate("jobcard-details", { id: "new" }) },
          { label: "New Sale", icon: ShoppingCart, onClick: () => navigate("pos") },
          { label: "Add Customer", icon: Users, onClick: () => navigate("customers") },
        ]}
      />

      {isLoading ? (
        <SkeletonDashboard />
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
            <StatCard
              label="Motorcycles In Stock"
              value={data?.motorcycles?.inStock ?? 0}
              icon={Bike}
              hint={`${data?.motorcycles?.total ?? 0} total units`}
              onClick={() => navigate("motorcycles")}
            />
            <StatCard
              label="Low Stock Items"
              value={data?.lowStockCount ?? data?.lowStockItems?.length ?? 0}
              icon={PackageX}
              tone="warning"
              hint={`${data?.outOfStockCount ?? 0} out of stock`}
              onClick={() => navigate("inventory")}
            />
            <StatCard label="Today's Sales" value={formatNPR(data?.salesToday ?? 0)} icon={ShoppingCart} tone="brand" hint="Completed invoices" />
            <StatCard label="Monthly Sales" value={formatNPR(data?.salesMonth ?? 0)} icon={TrendingUp} hint="Current calendar month" />
            <StatCard
              label="Pending Job Cards"
              value={jobCards?.pending ?? 0}
              icon={WrenchIcon}
              hint={`${jobCards?.overdue ?? 0} overdue`}
              onClick={() => navigate("jobcards")}
            />
            <StatCard label="Completed Services Today" value={jobCards?.completedToday ?? 0} icon={CheckCircle2} tone="success" />
            <StatCard
              label="Pending Payments"
              value={formatNPR(data?.pendingPayments ?? 0)}
              icon={Wallet}
              tone={(data?.pendingPayments ?? 0) > 0 ? "danger" : "success"}
              hint={`${data?.pendingApprovals?.count ?? 0} awaiting discount approval`}
              onClick={() => navigate("payments")}
            />
            <StatCard
              label="Total Customers"
              value={data?.customersTotal ?? 0}
              icon={Users}
              hint={`+${data?.customersNewMonth ?? 0} this month`}
              onClick={() => navigate("customers")}
            />
          </div>

          {/* Charts row 1 */}
          <div className="grid lg:grid-cols-2 gap-3 mb-4">
            <ChartCard title="Monthly Sales (12 months)">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthly} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
                  <YAxis tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} tickFormatter={(v: number) => compactNPR(v)} width={44} />
                  <Tooltip formatter={(v) => formatNPR(Number(v))} contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                  <Bar dataKey="total" fill="#ea580c" radius={[4, 4, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
            <ChartCard title="Sales by Category (30 days)">
              {cats.length === 0 ? (
                <EmptyMini text="No completed sales in the last 30 days" />
              ) : (
                <div className="flex items-center h-full gap-2">
                  <div className="h-48 w-1/2 min-w-[150px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={cats}
                          dataKey="total"
                          nameKey="category"
                          innerRadius="55%"
                          outerRadius="85%"
                          paddingAngle={2}
                          strokeWidth={0}
                        >
                          {cats.map((c) => (
                            <Cell key={c.category} fill={CATEGORY_COLORS[c.category] ?? "#94a3b8"} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(v) => formatNPR(Number(v))} contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="flex-1 space-y-2 min-w-0">
                    {cats.map((c) => (
                      <div key={c.category} className="flex items-center gap-2 text-xs">
                        <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ background: CATEGORY_COLORS[c.category] ?? "#94a3b8" }} />
                        <span className="text-slate-700 truncate">{humanize(c.category)}</span>
                        <span className="ml-auto font-medium tabular-nums shrink-0">{formatNPR(c.total)}</span>
                        <span className="text-muted-foreground shrink-0 w-10 text-right">
                          {catsTotal > 0 ? Math.round((c.total / catsTotal) * 100) : 0}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </ChartCard>
          </div>

          {/* Charts row 2 */}
          <div className="grid lg:grid-cols-2 gap-3 mb-4">
            <ChartCard title="Service Jobs (6 months)">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={serviceMonthly} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} width={30} allowDecimals={false} />
                  <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                  <Line type="monotone" dataKey="count" stroke="#059669" strokeWidth={2} dot={{ r: 3, fill: "#059669" }} name="Jobs" />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>
            <ChartCard title="Top Selling Products (30 days)">
              {(data?.topProducts ?? []).length === 0 ? (
                <EmptyMini text="No product sales in the last 30 days" />
              ) : (
                <div className="h-full flex flex-col justify-center gap-3 px-1">
                  {(data?.topProducts ?? []).map((p, i) => (
                    <div key={p.name + i} className="text-xs">
                      <div className="flex items-center justify-between mb-1 gap-2">
                        <span className="truncate text-slate-700">{p.name}</span>
                        <span className="shrink-0 text-muted-foreground">{p.qty} sold · {formatNPR(p.revenue)}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-orange-500"
                          style={{ width: `${Math.max(6, (p.qty / Math.max(1, data?.topProducts?.[0]?.qty ?? 1)) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </ChartCard>
          </div>

          {/* Lists row */}
          <div className="grid lg:grid-cols-2 xl:grid-cols-4 gap-3">
            <MiniListCard
              title="Recent Sales"
              action={
                <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => navigate("sales")}>
                  View all <ArrowRight className="ml-1 h-3 w-3" />
                </Button>
              }
            >
              {(data?.recentSales ?? []).length === 0 ? (
                <EmptyMini text="No sales yet" />
              ) : (
                <div className="divide-y">
                  {(data?.recentSales ?? []).map((s) => (
                    <button
                      key={s.id}
                      className="w-full text-left py-2 flex items-center gap-2 hover:bg-slate-50 rounded px-1 min-h-[44px]"
                      onClick={() => navigate("invoice-details", { id: s.id })}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-slate-800 truncate">{s.number}</p>
                        <p className="text-[11px] text-muted-foreground truncate">{s.customerName}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-xs font-medium tabular-nums">{formatNPR(s.total)}</p>
                        <StatusBadge value={s.paymentStatus} className="mt-0.5" />
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </MiniListCard>

            <MiniListCard
              title="Recent Job Cards"
              action={
                <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => navigate("jobcards")}>
                  View all <ArrowRight className="ml-1 h-3 w-3" />
                </Button>
              }
            >
              {(data?.recentJobCards ?? []).length === 0 ? (
                <EmptyMini text="No job cards yet" />
              ) : (
                <div className="divide-y">
                  {(data?.recentJobCards ?? []).map((j) => (
                    <button
                      key={j.id}
                      className="w-full text-left py-2 flex items-center gap-2 hover:bg-slate-50 rounded px-1 min-h-[44px]"
                      onClick={() => navigate("jobcard-details", { id: j.id })}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-slate-800 truncate">{j.number}</p>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {j.customerName} · {j.bike}
                        </p>
                      </div>
                      <StatusBadge value={j.status} className="shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </MiniListCard>

            <MiniListCard
              title="Low Stock Alerts"
              action={
                <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => navigate("inventory")}>
                  Inventory <ArrowRight className="ml-1 h-3 w-3" />
                </Button>
              }
            >
              {(data?.lowStockItems ?? []).length === 0 ? (
                <EmptyMini text="All stock levels healthy" />
              ) : (
                <div className="divide-y">
                  {(data?.lowStockItems ?? []).map((p) => (
                    <button
                      key={p.id}
                      className="w-full text-left py-2 flex items-center gap-2 hover:bg-slate-50 rounded px-1 min-h-[44px]"
                      onClick={() => navigate("product-details", { id: p.id })}
                    >
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-slate-800 truncate">{p.name}</p>
                        <p className="text-[11px] text-muted-foreground font-mono">{p.sku}</p>
                      </div>
                      <span className="text-[11px] tabular-nums shrink-0">
                        <span className={p.stock === 0 ? "text-red-600 font-semibold" : "text-amber-600 font-semibold"}>{p.stock}</span>
                        <span className="text-muted-foreground"> / {p.minStock}</span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </MiniListCard>

            <MiniListCard
              title="Recent Stock Movements"
              action={
                <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => navigate("movements")}>
                  All <ArrowRight className="ml-1 h-3 w-3" />
                </Button>
              }
            >
              {(data?.recentMovements ?? []).length === 0 ? (
                <EmptyMini text="No movements recorded" />
              ) : (
                <div className="divide-y">
                  {(data?.recentMovements ?? []).map((m) => (
                    <div key={m.id} className="py-2 flex items-center gap-2 px-1">
                      <History className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-slate-800 truncate">{m.product?.name ?? m.reference ?? "Stock adjustment"}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {humanize(m.type)} · {timeAgo(m.createdAt)}
                        </p>
                      </div>
                      <span className={`text-xs font-semibold tabular-nums shrink-0 ${m.quantity >= 0 ? "text-emerald-600" : "text-red-600"}`}>
                        {m.quantity >= 0 ? "+" : ""}
                        {m.quantity}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </MiniListCard>
          </div>
        </>
      )}
    </div>
  );
}

// ============================================================
// SERVICE dashboard
// ============================================================

function ServiceDashboard({ data, isLoading }: { data?: DashPayload; isLoading: boolean }) {
  const navigate = useNav((s) => s.navigate);
  const jobs = data?.jobCards;
  const receipts = (data?.recentMovements ?? []).filter((m) => m.type === "PURCHASE_IN");

  return (
    <div>
      <Greeting roleChip="Service Department" />

      <QuickActions
        actions={[
          { label: "Create Job Card", icon: Wrench, onClick: () => navigate("jobcard-details", { id: "new" }) },
          { label: "Receive Stock", icon: Truck, onClick: () => navigate("purchase-details", { id: "new" }) },
          { label: "Add Spare Part", icon: Package, onClick: () => navigate("inventory") },
          { label: "Find Customer", icon: Users, onClick: () => navigate("customers") },
          { label: "Appointments", icon: CalendarClock, onClick: () => navigate("appointments") },
          { label: "Workshop", icon: ClipboardList, onClick: () => navigate("workshop") },
        ]}
      />

      {isLoading ? (
        <SkeletonDashboard />
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3 mb-4">
            <StatCard label="Today's Jobs" value={jobs?.today ?? 0} icon={CalendarClock} tone="brand" />
            <StatCard label="Waiting" value={jobs?.waitingParts ?? 0} icon={PackageX} tone="warning" hint="Waiting parts" />
            <StatCard label="In Progress" value={jobs?.inProgress ?? 0} icon={WrenchIcon} hint={`${jobs?.open ?? 0} still open`} />
            <StatCard label="Completed Today" value={jobs?.completedToday ?? 0} icon={CheckCircle2} tone="success" />
            <StatCard label="Low Stock Parts" value={data?.lowStockItems?.length ?? 0} icon={AlertTriangle} tone={(data?.lowStockItems?.length ?? 0) > 0 ? "warning" : "default"} />
            <StatCard label="Vehicles Waiting" value={jobs?.open ?? 0} icon={Bike} hint="Awaiting service" />
          </div>

          <div className="grid lg:grid-cols-2 gap-3 mb-4">
            {/* Today's schedule */}
            <MiniListCard
              title="Today's Schedule"
              action={
                <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => navigate("appointments")}>
                  Appointments <ArrowRight className="ml-1 h-3 w-3" />
                </Button>
              }
            >
              {(data?.todayAppointments ?? []).length === 0 ? (
                <EmptyMini text="No appointments scheduled for today" />
              ) : (
                <div className="divide-y">
                  {(data?.todayAppointments ?? []).map((a) => (
                    <div key={a.id} className="py-2 flex items-center gap-2 px-1">
                      <span className="text-[11px] font-mono text-slate-600 bg-slate-100 rounded px-1.5 py-0.5 shrink-0">{a.timeSlot ?? "—"}</span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-slate-800 truncate">{a.customerName}</p>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {a.bikeReg} · {humanize(a.serviceType)}
                        </p>
                      </div>
                      <StatusBadge value={a.status} className="shrink-0" />
                      {a.jobCardId && (
                        <Button variant="outline" size="sm" className="h-7 text-xs shrink-0" onClick={() => navigate("jobcard-details", { id: a.jobCardId as string })}>
                          Open JC
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </MiniListCard>

            {/* Active job cards */}
            <MiniListCard
              title="Active Job Cards"
              action={
                <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => navigate("workshop")}>
                  Workshop <ArrowRight className="ml-1 h-3 w-3" />
                </Button>
              }
            >
              {(data?.activeJobCards ?? []).length === 0 ? (
                <EmptyMini text="No active job cards" />
              ) : (
                <div className="divide-y">
                  {(data?.activeJobCards ?? []).map((j) => (
                    <button
                      key={j.id}
                      className="w-full text-left py-2 flex items-center gap-2 hover:bg-slate-50 rounded px-1 min-h-[44px]"
                      onClick={() => navigate("jobcard-details", { id: j.id })}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-slate-800 truncate">
                          {j.number} · {j.customerName}
                        </p>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {j.bike} · {humanize(j.serviceType)}
                        </p>
                      </div>
                      <StatusBadge value={j.status} className="shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </MiniListCard>
          </div>

          <div className="grid lg:grid-cols-3 gap-3">
            {/* Low stock table */}
            <MiniListCard
              title="Low Stock Parts"
              action={
                <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => navigate("inventory")}>
                  Inventory <ArrowRight className="ml-1 h-3 w-3" />
                </Button>
              }
            >
              {(data?.lowStockItems ?? []).length === 0 ? (
                <EmptyMini text="All stock levels healthy" />
              ) : (
                <div className="divide-y">
                  {(data?.lowStockItems ?? []).map((p) => (
                    <button
                      key={p.id}
                      className="w-full text-left py-2 flex items-center gap-2 hover:bg-slate-50 rounded px-1 min-h-[44px]"
                      onClick={() => navigate("product-details", { id: p.id })}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-slate-800 truncate">{p.name}</p>
                        <p className="text-[11px] text-muted-foreground font-mono">{p.sku}</p>
                      </div>
                      <span className="text-[11px] tabular-nums shrink-0">
                        <span className={p.stock === 0 ? "text-red-600 font-semibold" : "text-amber-600 font-semibold"}>{p.stock}</span>
                        <span className="text-muted-foreground"> / {p.minStock}</span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </MiniListCard>

            {/* Recent stock receipts */}
            <MiniListCard
              title="Recent Stock Receipts"
              action={
                <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => navigate("movements")}>
                  Movements <ArrowRight className="ml-1 h-3 w-3" />
                </Button>
              }
            >
              {receipts.length === 0 ? (
                <EmptyMini text="No stock receipts yet" />
              ) : (
                <div className="divide-y">
                  {receipts.map((m) => (
                    <div key={m.id} className="py-2 flex items-center gap-2 px-1">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-slate-800 truncate">{m.product?.name ?? m.reference ?? "Stock in"}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {m.reference ? `${m.reference} · ` : ""}
                          {timeAgo(m.createdAt)}
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-emerald-600 tabular-nums shrink-0">+{m.quantity}</span>
                    </div>
                  ))}
                </div>
              )}
            </MiniListCard>

            {/* Recent purchases */}
            <MiniListCard
              title="Recent Purchases"
              action={
                <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => navigate("purchases")}>
                  Purchases <ArrowRight className="ml-1 h-3 w-3" />
                </Button>
              }
            >
              {(data?.recentPurchases ?? []).length === 0 ? (
                <EmptyMini text="No purchases yet" />
              ) : (
                <div className="divide-y">
                  {(data?.recentPurchases ?? []).map((p) => (
                    <button
                      key={p.id}
                      className="w-full text-left py-2 flex items-center gap-2 hover:bg-slate-50 rounded px-1 min-h-[44px]"
                      onClick={() => navigate("purchase-details", { id: p.id })}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-slate-800 truncate">{p.number}</p>
                        <p className="text-[11px] text-muted-foreground truncate">{p.supplierName}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-xs font-medium tabular-nums">{formatNPR(p.total)}</p>
                        <StatusBadge value={p.status} className="mt-0.5" />
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </MiniListCard>
          </div>
        </>
      )}
    </div>
  );
}

// ============================================================
// SALES dashboard
// ============================================================

function SalesDashboard({ data, isLoading }: { data?: DashPayload; isLoading: boolean }) {
  const navigate = useNav((s) => s.navigate);

  return (
    <div>
      <Greeting roleChip="Sales Team" />

      <QuickActions
        actions={[
          { label: "New Sale", icon: ShoppingCart, onClick: () => navigate("pos") },
          { label: "Sell Motorcycle", icon: Bike, onClick: () => navigate("pos") },
          { label: "Find Customer", icon: Users, onClick: () => navigate("customers") },
          { label: "Add Customer", icon: Plus, onClick: () => navigate("customers") },
          { label: "Sales History", icon: Receipt, onClick: () => navigate("sales") },
          { label: "Payments", icon: Wallet, onClick: () => navigate("payments") },
        ]}
      />

      {isLoading ? (
        <SkeletonDashboard />
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3 mb-4">
            <StatCard
              label="My Sales Today"
              value={formatNPR(data?.mySalesToday?.total ?? 0)}
              icon={TrendingUp}
              tone="brand"
              hint={`${data?.mySalesToday?.count ?? 0} invoice(s)`}
            />
            <StatCard label="Store Sales Today" value={formatNPR(data?.salesToday ?? 0)} icon={ShoppingCart} />
            <StatCard label="Monthly Sales" value={formatNPR(data?.salesMonth ?? 0)} icon={Receipt} hint="Current calendar month" />
            <StatCard label="Motorcycles Available" value={data?.motorcyclesAvailable ?? 0} icon={Bike} onClick={() => navigate("motorcycles")} />
            <StatCard
              label="Pending Payments"
              value={formatNPR(data?.pendingPayments ?? 0)}
              icon={Wallet}
              tone={(data?.pendingPayments ?? 0) > 0 ? "danger" : "success"}
            />
          </div>

          <div className="grid lg:grid-cols-2 gap-3 mb-4">
            {/* Recent transactions */}
            <MiniListCard
              title="Recent Transactions"
              action={
                <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => navigate("sales")}>
                  View all <ArrowRight className="ml-1 h-3 w-3" />
                </Button>
              }
            >
              {(data?.recentTransactions ?? []).length === 0 ? (
                <EmptyMini text="No sales recorded yet" />
              ) : (
                <div className="divide-y">
                  {(data?.recentTransactions ?? []).map((s) => (
                    <button
                      key={s.id}
                      className="w-full text-left py-2 flex items-center gap-2 hover:bg-slate-50 rounded px-1 min-h-[44px]"
                      onClick={() => navigate("invoice-details", { id: s.id })}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-slate-800 truncate">{s.number}</p>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {s.customerName} · {timeAgo(s.date)}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-xs font-medium tabular-nums">{formatNPR(s.total)}</p>
                        <StatusBadge value={s.paymentStatus} className="mt-0.5" />
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </MiniListCard>

            {/* Top selling products */}
            <MiniListCard title="Top Selling Products (30 days)">
              {(data?.topSellingProducts ?? []).length === 0 ? (
                <EmptyMini text="No product sales in the last 30 days" />
              ) : (
                <div className="divide-y">
                  {(data?.topSellingProducts ?? []).map((p, i) => (
                    <div key={p.name + i} className="py-2 flex items-center gap-2 px-1">
                      <span className="text-[11px] font-semibold text-orange-600 bg-orange-50 rounded-full h-5 w-5 flex items-center justify-center shrink-0">
                        {i + 1}
                      </span>
                      <p className="text-xs font-medium text-slate-800 truncate flex-1">{p.name}</p>
                      <span className="text-[11px] text-muted-foreground shrink-0">{p.qty} sold</span>
                      <span className="text-xs font-medium tabular-nums shrink-0">{formatNPR(p.revenue)}</span>
                    </div>
                  ))}
                </div>
              )}
            </MiniListCard>
          </div>

          {/* Outstanding invoices */}
          <Card className="border shadow-none">
            <CardHeader className="pb-2 flex-row items-center justify-between space-y-0">
              <CardTitle className="text-sm">Outstanding Invoices</CardTitle>
              <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => navigate("payments")}>
                Payments <ArrowRight className="ml-1 h-3 w-3" />
              </Button>
            </CardHeader>
            <CardContent>
              {(data?.pendingPaymentsList ?? []).length === 0 ? (
                <EmptyMini text="No outstanding balances — all clear!" />
              ) : (
                <div className="divide-y">
                  {(data?.pendingPaymentsList ?? []).map((s) => (
                    <div key={s.number} className="py-2 flex items-center gap-2 px-1">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-slate-800 truncate">{s.number}</p>
                        <p className="text-[11px] text-muted-foreground truncate">{s.customerName}</p>
                      </div>
                      <span className="text-xs font-semibold text-red-600 tabular-nums shrink-0">{formatNPR(s.balance)}</span>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 text-xs shrink-0"
                        onClick={() => navigate("invoice-details", { id: s.id })}
                      >
                        Record
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

// ============================================================
// Export
// ============================================================

export function DashboardView() {
  const user = useAuth((s) => s.user);
  const { data, isLoading, error } = useDashboard();

  if (error) {
    return (
      <div className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        Failed to load dashboard data. Please refresh the page.
      </div>
    );
  }

  if (user?.role === "SERVICE") return <ServiceDashboard data={data} isLoading={isLoading} />;
  if (user?.role === "SALES") return <SalesDashboard data={data} isLoading={isLoading} />;
  return <AdminDashboard data={data} isLoading={isLoading} />;
}
