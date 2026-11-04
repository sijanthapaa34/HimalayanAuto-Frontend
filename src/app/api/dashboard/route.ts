import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth, isErr, serverError } from "@/lib/server/auth";

export const dynamic = "force-dynamic";

/** Nepal Time = UTC+05:45 — plain offset math is fine for this app. */
const KTM_OFFSET_MS = 5.75 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function ktmNow(): Date {
  return new Date(Date.now() + KTM_OFFSET_MS);
}
/** UTC instant of "today 00:00" in Kathmandu. */
function ktmDayStartUtc(): Date {
  const n = ktmNow();
  return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate()) - KTM_OFFSET_MS);
}
/** UTC instant of the 1st of the current month, `monthsBack` months ago (Kathmandu calendar). */
function ktmMonthStartUtc(monthsBack = 0): Date {
  const n = ktmNow();
  return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth() - monthsBack, 1) - KTM_OFFSET_MS);
}
/** "2025-01" style month key of an instant in Kathmandu time. */
function monthKeyOf(d: Date): string {
  const n = new Date(d.getTime() + KTM_OFFSET_MS);
  return `${n.getUTCFullYear()}-${String(n.getUTCMonth() + 1).padStart(2, "0")}`;
}
function r2(n: number): number {
  return Math.round(n * 100) / 100;
}

const ACTIVE_JOB_STATUSES = ["OPEN", "IN_PROGRESS", "WAITING_PARTS", "READY"];

// GET /api/dashboard — role-aware aggregate payload for the three dashboards
export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (isErr(auth)) return auth.error;
  const role = auth.user.role;

  try {
    const dayStart = ktmDayStartUtc();
    const tomorrow = new Date(dayStart.getTime() + DAY_MS);
    const monthStart = ktmMonthStartUtc();
    const d30 = new Date(Date.now() - 30 * DAY_MS);
    const overdueBefore = new Date(Date.now() - 2 * DAY_MS);
    const months12Start = ktmMonthStartUtc(11);
    const months6Start = ktmMonthStartUtc(5);

    // ---------- Common: today's / month's sales ----------
    const [salesTodayAgg, salesMonthAgg, openSalesRows, openJobRows, customersTotal, customersNewMonth, suppliersActive, recentSalesRaw, recentMovementsRaw, pendingApprovalsAgg] =
      await Promise.all([
        db.sale.aggregate({
          _sum: { total: true },
          where: { status: "COMPLETED", date: { gte: dayStart, lt: tomorrow } },
        }),
        db.sale.aggregate({
          _sum: { total: true },
          where: { status: "COMPLETED", date: { gte: monthStart } },
        }),
        db.sale.findMany({
          where: { status: { not: "CANCELLED" } },
          select: { total: true, paidAmount: true, number: true, date: true, walkInName: true, customer: { select: { name: true } } },
        }),
        db.jobCard.findMany({
          where: { status: { not: "CANCELLED" } },
          select: { total: true, paidAmount: true },
        }),
        db.customer.count(),
        db.customer.count({ where: { createdAt: { gte: monthStart } } }),
        db.supplier.count({ where: { status: "ACTIVE" } }),
        db.sale.findMany({
          where: { status: { not: "CANCELLED" } },
          orderBy: { date: "desc" },
          take: 8,
          select: {
            id: true,
            number: true,
            date: true,
            total: true,
            paidAmount: true,
            paymentStatus: true,
            status: true,
            type: true,
            userName: true,
            walkInName: true,
            customer: { select: { name: true } },
          },
        }),
        db.inventoryMovement.findMany({
          orderBy: { createdAt: "desc" },
          // SERVICE dashboard filters these down to PURCHASE_IN receipts,
          // so fetch enough rows for that filter to stay meaningful.
          take: role === "SERVICE" ? 40 : 5,
          include: { product: { select: { id: true, name: true, sku: true } } },
        }),
        db.sale.aggregate({
          _count: { _all: true },
          _sum: { total: true },
          where: { status: "PENDING_APPROVAL" },
        }),
      ]);

    const salesToday = r2(salesTodayAgg._sum.total ?? 0);
    const salesMonth = r2(salesMonthAgg._sum.total ?? 0);
    const pendingPayments = r2(
      openSalesRows.reduce((s, r) => s + Math.max(0, r.total - r.paidAmount), 0) +
        openJobRows.reduce((s, r) => s + Math.max(0, r.total - r.paidAmount), 0)
    );

    const mapSale = (s: (typeof recentSalesRaw)[number]) => ({
      id: s.id,
      number: s.number,
      date: s.date,
      total: s.total,
      paidAmount: s.paidAmount,
      paymentStatus: s.paymentStatus,
      status: s.status,
      type: s.type,
      userName: s.userName,
      customerName: s.customer?.name ?? s.walkInName ?? "Walk-in Customer",
    });

    // ---------- Products (stock health) ----------
    const activeProducts = await db.product.findMany({
      where: { status: "ACTIVE" },
      select: { id: true, name: true, sku: true, category: true, stock: true, minStock: true, costPrice: true, sellingPrice: true },
    });
    const lowStockAll = activeProducts
      .filter((p) => p.stock > 0 && p.stock <= p.minStock)
      .sort((a, b) => a.stock / Math.max(1, a.minStock) - b.stock / Math.max(1, b.minStock));
    const outOfStockCount = activeProducts.filter((p) => p.stock <= 0).length;

    const payload: Record<string, unknown> = {
      salesToday,
      salesMonth,
      pendingPayments,
      customersTotal,
      customersNewMonth,
      suppliersActive,
      lowStockItems:
        role === "SERVICE"
          ? lowStockAll.slice(0, 50)
          : lowStockAll.slice(0, 8).map((p) => ({ id: p.id, name: p.name, sku: p.sku, stock: p.stock, minStock: p.minStock, category: p.category })),
      lowStockCount: lowStockAll.length,
      outOfStockCount,
      recentSales: recentSalesRaw.slice(0, 5).map(mapSale),
      recentMovements: recentMovementsRaw.map((m) => ({
        id: m.id,
        quantity: m.quantity,
        type: m.type,
        reference: m.reference,
        userName: m.userName,
        createdAt: m.createdAt,
        product: m.product ? { id: m.product.id, name: m.product.name, sku: m.product.sku } : null,
      })),
      pendingApprovals: {
        count: pendingApprovalsAgg._count._all,
        total: r2(pendingApprovalsAgg._sum.total ?? 0),
      },
    };

    // ============================================================
    // ADMIN extras
    // ============================================================
    if (role === "ADMIN") {
      const [motoGroups, productGroups, jobRows, salesCat30, monthlyRows, serviceRows, recentJobsRaw, topItems, motoCount] =
        await Promise.all([
          db.motorcycle.groupBy({ by: ["status"], _count: { _all: true } }),
          db.product.groupBy({ by: ["category"], where: { status: "ACTIVE" }, _count: { _all: true } }),
          db.jobCard.findMany({
            where: { status: { not: "CANCELLED" } },
            select: { status: true, date: true, completedAt: true },
          }),
          db.sale.groupBy({
            by: ["type"],
            where: { status: "COMPLETED", date: { gte: d30 } },
            _sum: { total: true },
          }),
          db.sale.findMany({
            where: { status: "COMPLETED", date: { gte: months12Start } },
            select: { date: true, total: true },
          }),
          db.jobCard.findMany({
            where: { status: { not: "CANCELLED" }, date: { gte: months6Start } },
            select: { date: true },
          }),
          db.jobCard.findMany({
            orderBy: { date: "desc" },
            take: 5,
            select: {
              id: true,
              number: true,
              date: true,
              status: true,
              serviceType: true,
              total: true,
              bikeRegNumber: true,
              customer: { select: { name: true } },
              motorcycle: { select: { brand: true, model: true } },
            },
          }),
          db.saleItem.groupBy({
            by: ["productId"],
            where: { productId: { not: null }, sale: { status: "COMPLETED", date: { gte: d30 } } },
            _sum: { quantity: true, total: true },
          }),
          db.motorcycle.count(),
        ]);

      // job card stats
      const jobStats = {
        today: jobRows.filter((j) => j.date >= dayStart && j.date < tomorrow).length,
        pending: jobRows.filter((j) => ACTIVE_JOB_STATUSES.includes(j.status)).length,
        completedToday: jobRows.filter(
          (j) => (j.status === "COMPLETED" || j.status === "DELIVERED") && ((j.completedAt ?? j.date) >= dayStart && (j.completedAt ?? j.date) < tomorrow)
        ).length,
        overdue: jobRows.filter((j) => (j.status === "OPEN" || j.status === "IN_PROGRESS") && j.date < overdueBefore).length,
        open: jobRows.filter((j) => j.status === "OPEN").length,
        inProgress: jobRows.filter((j) => j.status === "IN_PROGRESS").length,
        waitingParts: jobRows.filter((j) => j.status === "WAITING_PARTS").length,
        ready: jobRows.filter((j) => j.status === "READY").length,
      };

      // monthly sales buckets (12 months ascending)
      const monthlySales: { month: string; total: number }[] = [];
      for (let i = 11; i >= 0; i--) {
        const start = ktmMonthStartUtc(i);
        monthlySales.push({ month: monthKeyOf(start), total: 0 });
      }
      const monthIndex = new Map(monthlySales.map((m, i) => [m.month, i]));
      for (const s of monthlyRows) {
        const idx = monthIndex.get(monthKeyOf(new Date(s.date)));
        if (idx !== undefined) monthlySales[idx].total = r2(monthlySales[idx].total + s.total);
      }

      // service jobs monthly (6 months ascending)
      const serviceJobsMonthly: { month: string; count: number }[] = [];
      for (let i = 5; i >= 0; i--) {
        serviceJobsMonthly.push({ month: monthKeyOf(ktmMonthStartUtc(i)), count: 0 });
      }
      const svcIndex = new Map(serviceJobsMonthly.map((m, i) => [m.month, i]));
      for (const j of serviceRows) {
        const idx = svcIndex.get(monthKeyOf(new Date(j.date)));
        if (idx !== undefined) serviceJobsMonthly[idx].count += 1;
      }

      // top products (qty last 30d)
      const topSorted = [...topItems].sort((a, b) => (b._sum.quantity ?? 0) - (a._sum.quantity ?? 0)).slice(0, 5);
      const topIds = topSorted.map((t) => t.productId).filter((x): x is string => !!x);
      const topProductsDb = topIds.length
        ? await db.product.findMany({ where: { id: { in: topIds } }, select: { id: true, name: true } })
        : [];
      const nameById = new Map(topProductsDb.map((p) => [p.id, p.name]));
      const topProducts = topSorted.map((t) => ({
        name: t.productId ? nameById.get(t.productId) ?? "Unknown item" : "Unknown item",
        qty: t._sum.quantity ?? 0,
        revenue: r2(t._sum.total ?? 0),
      }));

      // inventory distribution by category (stock value at cost)
      const distMap = new Map<string, { count: number; stockValue: number }>();
      for (const p of activeProducts) {
        const cur = distMap.get(p.category) ?? { count: 0, stockValue: 0 };
        cur.count += 1;
        cur.stockValue = r2(cur.stockValue + p.stock * p.costPrice);
        distMap.set(p.category, cur);
      }
      const inventoryDistribution = Array.from(distMap.entries()).map(([category, v]) => ({ category, ...v }));

      payload.motorcycles = {
        inStock: motoGroups.find((g) => g.status === "IN_STOCK")?._count._all ?? 0,
        reserved: motoGroups.find((g) => g.status === "RESERVED")?._count._all ?? 0,
        sold: motoGroups.filter((g) => g.status === "SOLD" || g.status === "DELIVERED").reduce((s, g) => s + g._count._all, 0),
        inTransit: motoGroups.find((g) => g.status === "IN_TRANSIT")?._count._all ?? 0,
        total: motoCount,
      };
      payload.productsCount = {
        parts: productGroups.find((g) => g.category === "PART")?._count._all ?? 0,
        accessories: productGroups.find((g) => g.category === "ACCESSORY")?._count._all ?? 0,
      };
      payload.jobCards = jobStats;
      payload.salesByCategory30d = salesCat30.map((g) => ({ category: g.type, total: r2(g._sum.total ?? 0) }));
      payload.monthlySales = monthlySales;
      payload.serviceJobsMonthly = serviceJobsMonthly;
      payload.inventoryDistribution = inventoryDistribution;
      payload.recentJobCards = recentJobsRaw.map((j) => ({
        id: j.id,
        number: j.number,
        date: j.date,
        status: j.status,
        serviceType: j.serviceType,
        total: j.total,
        customerName: j.customer?.name ?? "—",
        bike: j.motorcycle ? `${j.motorcycle.brand} ${j.motorcycle.model}` : j.bikeRegNumber ?? "—",
      }));
      payload.topProducts = topProducts;
    }

    // ============================================================
    // SERVICE extras (no profit figures)
    // ============================================================
    if (role === "SERVICE") {
      const [todayAppointmentsRaw, jobRows, recentPurchasesRaw, todayJobsRaw, activeJobsRaw] = await Promise.all([
        db.serviceAppointment.findMany({
          where: { date: { gte: dayStart, lt: tomorrow } },
          orderBy: { createdAt: "asc" },
          include: { customer: { select: { name: true } } },
          take: 30,
        }),
        db.jobCard.findMany({
          where: { status: { not: "CANCELLED" } },
          select: { status: true, date: true, completedAt: true },
        }),
        db.purchase.findMany({
          orderBy: { date: "desc" },
          take: 3,
          select: { id: true, number: true, date: true, status: true, paymentStatus: true, total: true, supplier: { select: { name: true } } },
        }),
        db.jobCard.findMany({
          where: { date: { gte: dayStart, lt: tomorrow } },
          orderBy: { date: "desc" },
          select: {
            id: true,
            number: true,
            date: true,
            status: true,
            serviceType: true,
            total: true,
            technicianName: true,
            bikeRegNumber: true,
            customer: { select: { name: true } },
            motorcycle: { select: { brand: true, model: true } },
          },
        }),
        db.jobCard.findMany({
          where: { status: { in: ACTIVE_JOB_STATUSES } },
          orderBy: { date: "desc" },
          take: 8,
          select: {
            id: true,
            number: true,
            date: true,
            status: true,
            serviceType: true,
            total: true,
            technicianName: true,
            bikeRegNumber: true,
            customer: { select: { name: true } },
            motorcycle: { select: { brand: true, model: true } },
          },
        }),
      ]);

      const jobStats = {
        today: jobRows.filter((j) => j.date >= dayStart && j.date < tomorrow).length,
        pending: jobRows.filter((j) => ACTIVE_JOB_STATUSES.includes(j.status)).length,
        completedToday: jobRows.filter(
          (j) => (j.status === "COMPLETED" || j.status === "DELIVERED") && ((j.completedAt ?? j.date) >= dayStart && (j.completedAt ?? j.date) < tomorrow)
        ).length,
        overdue: jobRows.filter((j) => (j.status === "OPEN" || j.status === "IN_PROGRESS") && j.date < overdueBefore).length,
        open: jobRows.filter((j) => j.status === "OPEN").length,
        inProgress: jobRows.filter((j) => j.status === "IN_PROGRESS").length,
        waitingParts: jobRows.filter((j) => j.status === "WAITING_PARTS").length,
        ready: jobRows.filter((j) => j.status === "READY").length,
      };

      const mapJob = (j: (typeof todayJobsRaw)[number]) => ({
        id: j.id,
        number: j.number,
        date: j.date,
        status: j.status,
        serviceType: j.serviceType,
        total: j.total,
        technicianName: j.technicianName,
        customerName: j.customer?.name ?? "—",
        bike: j.motorcycle ? `${j.motorcycle.brand} ${j.motorcycle.model}` : j.bikeRegNumber ?? "—",
      });

      payload.jobCards = jobStats;
      payload.todayAppointments = todayAppointmentsRaw.map((a) => ({
        id: a.id,
        number: a.number,
        timeSlot: a.timeSlot,
        serviceType: a.serviceType,
        status: a.status,
        jobCardId: a.jobCardId,
        customerName: a.customer?.name ?? "—",
        bikeReg: a.bikeRegNumber ?? (a.bikeBrand ? `${a.bikeBrand} ${a.bikeModel ?? ""}`.trim() : "—"),
      }));
      payload.recentPurchases = recentPurchasesRaw.map((p) => ({
        id: p.id,
        number: p.number,
        date: p.date,
        status: p.status,
        paymentStatus: p.paymentStatus,
        total: p.total,
        supplierName: p.supplier?.name ?? "—",
      }));
      payload.todayJobs = todayJobsRaw.map(mapJob);
      payload.activeJobCards = activeJobsRaw.map(mapJob);
      // full low-stock list for service staff
      payload.lowStockItems = lowStockAll.slice(0, 50).map((p) => ({
        id: p.id,
        name: p.name,
        sku: p.sku,
        stock: p.stock,
        minStock: p.minStock,
        category: p.category,
      }));
    }

    // ============================================================
    // SALES extras (no cost / profit figures)
    // ============================================================
    if (role === "SALES") {
      const [salesCat30, mySalesAgg, motoAvailable, topItems] = await Promise.all([
        db.sale.groupBy({
          by: ["type"],
          where: { status: "COMPLETED", date: { gte: d30 } },
          _sum: { total: true },
        }),
        db.sale.aggregate({
          _count: { _all: true },
          _sum: { total: true },
          where: { status: "COMPLETED", userId: auth.user.id, date: { gte: dayStart, lt: tomorrow } },
        }),
        db.motorcycle.count({ where: { status: "IN_STOCK" } }),
        db.saleItem.groupBy({
          by: ["productId"],
          where: { productId: { not: null }, sale: { status: "COMPLETED", date: { gte: d30 } } },
          _sum: { quantity: true, total: true },
        }),
      ]);

      const topSorted = [...topItems].sort((a, b) => (b._sum.quantity ?? 0) - (a._sum.quantity ?? 0)).slice(0, 5);
      const topIds = topSorted.map((t) => t.productId).filter((x): x is string => !!x);
      const topProductsDb = topIds.length
        ? await db.product.findMany({ where: { id: { in: topIds } }, select: { id: true, name: true } })
        : [];
      const nameById = new Map(topProductsDb.map((p) => [p.id, p.name]));

      const outstanding = openSalesRows
        .map((s) => ({
          balance: Math.max(0, s.total - s.paidAmount),
          number: s.number,
          date: s.date,
          customerName: s.customer?.name ?? s.walkInName ?? "Walk-in Customer",
        }))
        .filter((s) => s.balance > 0)
        .sort((a, b) => b.balance - a.balance)
        .slice(0, 5);

      // map recent sales rows to ids for navigation
      const recentTxRaw = await db.sale.findMany({
        where: { status: { not: "CANCELLED" } },
        orderBy: { date: "desc" },
        take: 8,
        select: {
          id: true,
          number: true,
          date: true,
          total: true,
          paidAmount: true,
          paymentStatus: true,
          status: true,
          type: true,
          userName: true,
          walkInName: true,
          customer: { select: { name: true } },
        },
      });

      payload.salesByCategory30d = salesCat30.map((g) => ({ category: g.type, total: r2(g._sum.total ?? 0) }));
      payload.recentTransactions = recentTxRaw.map(mapSale);
      payload.mySalesToday = { count: mySalesAgg._count._all, total: r2(mySalesAgg._sum.total ?? 0) };
      payload.topSellingProducts = topSorted.map((t) => ({
        name: t.productId ? nameById.get(t.productId) ?? "Unknown item" : "Unknown item",
        qty: t._sum.quantity ?? 0,
        revenue: r2(t._sum.total ?? 0),
      }));
      payload.motorcyclesAvailable = motoAvailable;
      payload.pendingPaymentsList = outstanding.map((s) => {
        const full = recentTxRaw.find((r) => r.number === s.number);
        return { id: full?.id ?? "", number: s.number, customerName: s.customerName, balance: r2(s.balance), date: s.date };
      });
    }

    return NextResponse.json(payload);
  } catch (e) {
    return serverError(e);
  }
}
