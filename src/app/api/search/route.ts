import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth, isErr, serverError } from "@/lib/server/auth";

// GET /api/search?q=... — global search across customers, motorcycles, products, job cards, sales
export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (isErr(auth)) return auth.error;
  try {
    const q = req.nextUrl.searchParams.get("q")?.trim();
    if (!q || q.length < 2) return NextResponse.json({ results: [] });
    const role = auth.user.role;

    const customers = await db.customer.findMany({
      where: { OR: [{ name: { contains: q } }, { phone: { contains: q } }] },
      take: 5,
    });

    const motorcycles = await db.motorcycle.findMany({
      where: {
        OR: [
          { vin: { contains: q } },
          { engineNumber: { contains: q } },
          { regNumber: { contains: q } },
          { model: { contains: q } },
          { brand: { contains: q } },
        ],
      },
      take: 6,
    });

    let products = null;
    if (role === "ADMIN" || role === "SERVICE" || role === "SALES") {
      products = await db.product.findMany({
        where: {
          OR: [{ name: { contains: q } }, { sku: { contains: q } }, { barcode: { contains: q } }],
          status: { not: "ARCHIVED" },
        },
        take: 6,
      });
    }

    const jobCards = await db.jobCard.findMany({
      where: { OR: [{ number: { contains: q } }, { bikeRegNumber: { contains: q } }] },
      take: 5,
      include: { customer: true },
    });

    const sales = await db.sale.findMany({
      where: { number: { contains: q } },
      take: 5,
      include: { customer: true },
    });

    const results = [
      ...customers.map((c) => ({ type: "customer", id: c.id, title: c.name, subtitle: c.phone })),
      ...motorcycles.map((m) => ({
        type: "motorcycle",
        id: m.id,
        title: `${m.brand} ${m.model} ${m.year}`,
        subtitle: `${m.regNumber ?? "Unregistered"} · ${m.vin}`,
      })),
      ...(products ?? []).map((p) => ({ type: "product", id: p.id, title: p.name, subtitle: p.sku })),
      ...jobCards.map((j) => ({
        type: "jobcard",
        id: j.id,
        title: j.number,
        subtitle: `${j.customer?.name ?? ""} · ${j.bikeRegNumber ?? ""}`,
      })),
      ...sales.map((s) => ({
        type: "sale",
        id: s.id,
        title: s.number,
        subtitle: s.customer?.name ?? s.walkInName ?? "Walk-in",
      })),
    ];
    return NextResponse.json({ results });
  } catch (e) {
    return serverError(e);
  }
}
