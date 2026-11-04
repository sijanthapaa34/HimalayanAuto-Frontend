import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth, isErr, badRequest, serverError } from "@/lib/server/auth";

export const dynamic = "force-dynamic";

/** Nepal Time = UTC+05:45. */
const KTM_OFFSET_MS = 5.75 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function ktmNow(): Date {
  return new Date(Date.now() + KTM_OFFSET_MS);
}
function ktmDayStartUtc(): Date {
  const n = ktmNow();
  return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate()) - KTM_OFFSET_MS);
}
function ktmMonthStartUtc(monthsBack = 0): Date {
  const n = ktmNow();
  return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth() - monthsBack, 1) - KTM_OFFSET_MS);
}
function ktmDateStr(d: Date): string {
  const n = new Date(d.getTime() + KTM_OFFSET_MS);
  return `${n.getUTCFullYear()}-${String(n.getUTCMonth() + 1).padStart(2, "0")}-${String(n.getUTCDate()).padStart(2, "0")}`;
}
function monthKeyOf(d: Date): string {
  const n = new Date(d.getTime() + KTM_OFFSET_MS);
  return `${n.getUTCFullYear()}-${String(n.getUTCMonth() + 1).padStart(2, "0")}`;
}
/** Parse "YYYY-MM-DD" (Kathmandu calendar) to the UTC instant of that day's 00:00. */
function parseKtmDate(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return new Date(Date.UTC(y, mo - 1, d) - KTM_OFFSET_MS);
}
function r2(n: number): number {
  return Math.round(n * 100) / 100;
}

function stockStatusOf(p: { stock: number; minStock: number; status: string }): string {
  if (p.status === "DISCONTINUED") return "DISCONTINUED";
  if (p.status === "ARCHIVED") return "ARCHIVED";
  if (p.stock <= 0) return "OUT_OF_STOCK";
  if (p.stock <= p.minStock) return "LOW_STOCK";
  return "IN_STOCK";
}

// GET /api/reports?type=sales|inventory|service|customers&from=YYYY-MM-DD&to=YYYY-MM-DD
export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (isErr(auth)) return auth.error;
  const role = auth.user.role;
  const sp = req.nextUrl.searchParams;
  const type = sp.get("type") ?? "sales";
  if (!["sales", "inventory", "service", "customers"].includes(type)) {
    return badRequest("Invalid report type. Use: sales, inventory, service, customers");
  }

  // Range: Kathmandu calendar dates, inclusive of `to`.
  const today = ktmDayStartUtc();
  let from = sp.get("from") ? parseKtmDate(sp.get("from") as string) : ktmMonthStartUtc();
  let to = sp.get("to") ? parseKtmDate(sp.get("to") as string) : today;
  if (!from || !to) return badRequest("Invalid date format. Use YYYY-MM-DD");
  if (from.getTime() > to.getTime()) {
    const tmp = from;
    from = to;
    to = tmp;
  }
  const rangeEndExclusive = new Date(to.getTime() + DAY_MS); // `to` day inclusive
  const range = { gte: from, lt: rangeEndExclusive };
  const fromStr = ktmDateStr(from);
  const toStr = ktmDateStr(to);

  const isSalesRole = role === "SALES";
  const isAdmin = role === "ADMIN";
  const showCost = !isSalesRole; // SALES never sees cost / stock value
  const showValuation = isAdmin; // valuation totals are admin-only
  const showPurchases = isAdmin || role === "SERVICE";

  try {
    if (type === "sales") {
      const sales = await db.sale.findMany({
        where: { date: range },
        orderBy: { date: "desc" },
        select: {
          id: true,
          number: true,
          date: true,
          type: true,
          subtotal: true,
          discountTotal: true,
          taxAmount: true,
          total: true,
          paidAmount: true,
          paymentStatus: true,
          status: true,
          userName: true,
          walkInName: true,
          customer: { select: { name: true } },
        },
      });
      const valid = sales.filter((s) => s.status !== "CANCELLED");
      const completed = valid.filter((s) => s.status === "COMPLETED");

      const summary = {
        count: valid.length,
        revenue: r2(completed.reduce((s, x) => s + x.total, 0)),
        discounts: r2(valid.reduce((s, x) => s + x.discountTotal, 0)),
        tax: r2(valid.reduce((s, x) => s + x.taxAmount, 0)),
        outstanding: r2(valid.reduce((s, x) => s + Math.max(0, x.total - x.paidAmount), 0)),
      };

      // by day (KTM date buckets, non-cancelled)
      const dayMap = new Map<string, { total: number; count: number }>();
      for (const s of valid) {
        const key = ktmDateStr(new Date(s.date));
        const cur = dayMap.get(key) ?? { total: 0, count: 0 };
        cur.total = r2(cur.total + s.total);
        cur.count += 1;
        dayMap.set(key, cur);
      }
      const byDay = Array.from(dayMap.entries())
        .map(([date, v]) => ({ date, ...v }))
        .sort((a, b) => a.date.localeCompare(b.date));

      // by category (completed revenue)
      const catMap = new Map<string, number>();
      for (const s of completed) catMap.set(s.type, r2((catMap.get(s.type) ?? 0) + s.total));
      const byCategory = Array.from(catMap.entries()).map(([category, total]) => ({ category, total }));

      // by employee (non-cancelled)
      const empMap = new Map<string, { total: number; count: number }>();
      for (const s of valid) {
        const key = s.userName ?? "—";
        const cur = empMap.get(key) ?? { total: 0, count: 0 };
        cur.total = r2(cur.total + s.total);
        cur.count += 1;
        empMap.set(key, cur);
      }
      const byEmployee = Array.from(empMap.entries())
        .map(([userName, v]) => ({ userName, ...v }))
        .sort((a, b) => b.total - a.total);

      // by payment method (payments of sales in range)
      const payments = await db.payment.findMany({
        where: { sale: { date: range, status: { not: "CANCELLED" } } },
        select: { amount: true, method: true },
      });
      const pmMap = new Map<string, { amount: number; count: number }>();
      for (const p of payments) {
        const cur = pmMap.get(p.method) ?? { amount: 0, count: 0 };
        cur.amount = r2(cur.amount + p.amount);
        cur.count += 1;
        pmMap.set(p.method, cur);
      }
      const byPaymentMethod = Array.from(pmMap.entries()).map(([method, v]) => ({ method, ...v }));

      const rows = sales.slice(0, 200).map((s) => ({
        id: s.id,
        number: s.number,
        date: s.date,
        customerName: s.customer?.name ?? s.walkInName ?? "Walk-in Customer",
        type: s.type,
        total: s.total,
        paidAmount: s.paidAmount,
        balance: r2(Math.max(0, s.total - s.paidAmount)),
        paymentStatus: s.paymentStatus,
        status: s.status,
        userName: s.userName,
      }));

      return NextResponse.json({ type, from: fromStr, to: toStr, summary, byDay, byCategory, byEmployee, byPaymentMethod, rows });
    }

    if (type === "inventory") {
      const products = await db.product.findMany({
        where: { status: "ACTIVE" },
        orderBy: { name: "asc" },
        select: { id: true, name: true, sku: true, category: true, brand: true, stock: true, minStock: true, costPrice: true, sellingPrice: true, status: true },
      });

      const rows = products.map((p) => ({
        id: p.id,
        name: p.name,
        sku: p.sku,
        category: p.category,
        brand: p.brand,
        stock: p.stock,
        minStock: p.minStock,
        stockStatus: stockStatusOf(p),
        sellingPrice: p.sellingPrice,
        ...(showCost ? { costPrice: p.costPrice, stockValue: r2(p.stock * p.costPrice) } : {}),
      }));

      const valuation = showValuation
        ? {
            totalStockValue: r2(products.reduce((s, p) => s + p.stock * p.costPrice, 0)),
            totalRetailValue: r2(products.reduce((s, p) => s + p.stock * p.sellingPrice, 0)),
          }
        : null;

      const lowStock = rows.filter((r) => r.stockStatus === "LOW_STOCK");
      const outOfStock = rows.filter((r) => r.stockStatus === "OUT_OF_STOCK");

      let purchaseSummary: { count: number; total: number } | null = null;
      if (showPurchases) {
        const agg = await db.purchase.aggregate({
          _count: { _all: true },
          _sum: { total: true },
          where: { date: range, status: { not: "CANCELLED" } },
        });
        purchaseSummary = { count: agg._count._all, total: r2(agg._sum.total ?? 0) };
      }

      const movementGroups = await db.inventoryMovement.groupBy({
        by: ["type"],
        where: { createdAt: range },
        _count: { _all: true },
      });
      const movementsSummary = movementGroups.map((g) => ({ type: g.type, count: g._count._all }));

      return NextResponse.json({ type, from: fromStr, to: toStr, valuation, rows, lowStock, outOfStock, purchaseSummary, movementsSummary });
    }

    if (type === "service") {
      const jobs = await db.jobCard.findMany({
        where: { date: range, status: { not: "CANCELLED" } },
        orderBy: { date: "desc" },
        select: {
          id: true,
          number: true,
          date: true,
          serviceType: true,
          technicianName: true,
          status: true,
          laborCharge: true,
          partsTotal: true,
          total: true,
          bikeRegNumber: true,
          customer: { select: { name: true } },
          motorcycle: { select: { brand: true, model: true } },
        },
      });
      const completedJobs = jobs.filter((j) => j.status === "COMPLETED" || j.status === "DELIVERED");
      const summary = {
        totalJobs: jobs.length,
        completed: completedJobs.length,
        pending: jobs.length - completedJobs.length,
        revenue: r2(completedJobs.reduce((s, j) => s + j.laborCharge + j.partsTotal, 0)),
        laborRevenue: r2(completedJobs.reduce((s, j) => s + j.laborCharge, 0)),
      };

      // by technician
      const techMap = new Map<string, { jobs: number; completed: number; revenue: number }>();
      for (const j of jobs) {
        const key = j.technicianName ?? "Unassigned";
        const cur = techMap.get(key) ?? { jobs: 0, completed: 0, revenue: 0 };
        cur.jobs += 1;
        if (j.status === "COMPLETED" || j.status === "DELIVERED") {
          cur.completed += 1;
          cur.revenue = r2(cur.revenue + j.laborCharge + j.partsTotal);
        }
        techMap.set(key, cur);
      }
      const byTechnician = Array.from(techMap.entries()).map(([technicianName, v]) => ({ technicianName, ...v }));

      // by status
      const statusMap = new Map<string, number>();
      for (const j of jobs) statusMap.set(j.status, (statusMap.get(j.status) ?? 0) + 1);
      const byStatus = Array.from(statusMap.entries()).map(([status, count]) => ({ status, count }));

      // parts consumed (from job card parts of jobs in range)
      const parts = await db.jobCardPart.findMany({
        where: { job: { date: range, status: { not: "CANCELLED" } } },
        select: { name: true, sku: true, quantity: true, total: true },
      });
      const partMap = new Map<string, { name: string; sku: string; qty: number; revenue: number }>();
      for (const p of parts) {
        const key = (p.sku ?? p.name).toLowerCase();
        const cur = partMap.get(key) ?? { name: p.name, sku: p.sku ?? "—", qty: 0, revenue: 0 };
        cur.qty += p.quantity;
        cur.revenue = r2(cur.revenue + p.total);
        partMap.set(key, cur);
      }
      const partsConsumed = Array.from(partMap.values()).sort((a, b) => b.qty - a.qty);

      const rows = jobs.map((j) => ({
        id: j.id,
        number: j.number,
        date: j.date,
        customerName: j.customer?.name ?? "—",
        bike: j.motorcycle ? `${j.motorcycle.brand} ${j.motorcycle.model}` : j.bikeRegNumber ?? "—",
        serviceType: j.serviceType,
        technicianName: j.technicianName ?? "Unassigned",
        status: j.status,
        total: j.total,
      }));

      return NextResponse.json({ type, from: fromStr, to: toStr, summary, byTechnician, byStatus, partsConsumed, rows });
    }

    // ---------- customers ----------
    const [total, newInRange] = await Promise.all([
      db.customer.count(),
      db.customer.count({ where: { createdAt: range } }),
    ]);

    // new by month (last 6 months)
    const months6Start = ktmMonthStartUtc(5);
    const newCustomers = await db.customer.findMany({
      where: { createdAt: { gte: months6Start } },
      select: { createdAt: true },
    });
    const newByMonth: { month: string; count: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      newByMonth.push({ month: monthKeyOf(ktmMonthStartUtc(i)), count: 0 });
    }
    const nmIndex = new Map(newByMonth.map((m, i) => [m.month, i]));
    for (const c of newCustomers) {
      const idx = nmIndex.get(monthKeyOf(new Date(c.createdAt)));
      if (idx !== undefined) newByMonth[idx].count += 1;
    }

    // purchase groups per customer (non-cancelled sales)
    const saleGroups = await db.sale.groupBy({
      by: ["customerId"],
      where: { customerId: { not: null }, status: { not: "CANCELLED" } },
      _count: { _all: true },
      _sum: { total: true },
    });
    const grouped = saleGroups
      .filter((g): g is typeof g & { customerId: string } => !!g.customerId)
      .map((g) => ({ customerId: g.customerId, purchases: g._count._all, totalSpent: r2(g._sum.total ?? 0) }));

    const custIds = grouped.map((g) => g.customerId);
    const customers = custIds.length
      ? await db.customer.findMany({ where: { id: { in: custIds } }, select: { id: true, name: true, phone: true } })
      : [];
    const custById = new Map(customers.map((c) => [c.id, c]));

    const repeatCustomers = grouped
      .filter((g) => g.purchases >= 2)
      .sort((a, b) => b.purchases - a.purchases)
      .slice(0, 20)
      .map((g) => ({
        name: custById.get(g.customerId)?.name ?? "—",
        phone: custById.get(g.customerId)?.phone ?? "—",
        purchases: g.purchases,
        totalSpent: g.totalSpent,
      }));

    const topCustomers = [...grouped]
      .sort((a, b) => b.totalSpent - a.totalSpent)
      .slice(0, 10)
      .map((g) => ({
        name: custById.get(g.customerId)?.name ?? "—",
        phone: custById.get(g.customerId)?.phone ?? "—",
        purchases: g.purchases,
        totalSpent: g.totalSpent,
      }));

    // service frequency: customers with >= 2 job cards
    // (JobCard.customerId is required, so no null filter is needed)
    const jobGroups = await db.jobCard.groupBy({
      by: ["customerId"],
      where: { status: { not: "CANCELLED" } },
      _count: { _all: true },
      _max: { date: true },
    });
    const svcGrouped = jobGroups
      .filter((g) => g.customerId && g._count._all >= 2)
      .sort((a, b) => b._count._all - a._count._all)
      .slice(0, 20);
    const svcIds = svcGrouped.map((g) => g.customerId as string);
    const svcCustomers = svcIds.length
      ? await db.customer.findMany({ where: { id: { in: svcIds } }, select: { id: true, name: true, phone: true } })
      : [];
    const svcById = new Map(svcCustomers.map((c) => [c.id, c]));
    const serviceFrequency = svcGrouped.map((g) => ({
      name: svcById.get(g.customerId as string)?.name ?? "—",
      visits: g._count._all,
      lastVisit: g._max.date,
    }));

    return NextResponse.json({
      type,
      from: fromStr,
      to: toStr,
      summary: { total, newInRange },
      newByMonth,
      repeatCustomers,
      topCustomers,
      serviceFrequency,
    });
  } catch (e) {
    return serverError(e);
  }
}
