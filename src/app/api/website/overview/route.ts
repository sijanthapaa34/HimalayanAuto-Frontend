import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth, isErr, serverError } from "@/lib/server/auth";

const TOP_MOTORCYCLE_SELECT = {
  id: true,
  brand: true,
  model: true,
  year: true,
  color: true,
  variant: true,
  sellingPrice: true,
  websitePrice: true,
  websiteStatus: true,
  websiteFeatured: true,
};

// GET /api/website/overview — Website Management dashboard summary (ADMIN, SERVICE)
export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN", "SERVICE"]);
  if (isErr(auth)) return auth.error;
  try {
    const [
      publishedMotorcycles,
      featuredMotorcycles,
      visibleProducts,
      featuredProducts,
      activeBanners,
      publishedSections,
      newInquiries,
      openInquiries,
      totalInquiries,
      settings,
      recentInquiries,
      topPublished,
    ] = await Promise.all([
      db.motorcycle.count({ where: { websiteStatus: "PUBLISHED" } }),
      db.motorcycle.count({ where: { websiteFeatured: true } }),
      db.product.count({ where: { websiteVisible: true } }),
      db.product.count({ where: { websiteFeatured: true } }),
      db.websiteBanner.count({ where: { active: true } }),
      db.websiteSection.count({ where: { published: true } }),
      db.websiteInquiry.count({ where: { status: "NEW" } }),
      db.websiteInquiry.count({ where: { status: { in: ["NEW", "CONTACTED", "TEST_SCHEDULED"] } } }),
      db.websiteInquiry.count(),
      db.websiteSetting.findUnique({ where: { id: "main" } }),
      db.websiteInquiry.findMany({
        orderBy: { createdAt: "desc" },
        take: 5,
        include: {
          motorcycle: { select: { id: true, brand: true, model: true, color: true, year: true } },
          product: { select: { id: true, name: true, sku: true } },
        },
      }),
      db.motorcycle.findMany({
        where: { websiteStatus: "PUBLISHED" },
        orderBy: [{ websiteFeatured: "desc" }, { websitePublishedAt: "desc" }, { createdAt: "desc" }],
        take: 4,
        select: TOP_MOTORCYCLE_SELECT,
      }),
    ]);

    // Fill remaining slots with unpublished bikes (published ones come first).
    let topMotorcycles = topPublished;
    if (topMotorcycles.length < 4) {
      const fill = await db.motorcycle.findMany({
        where: { websiteStatus: "UNPUBLISHED" },
        orderBy: [{ websiteFeatured: "desc" }, { createdAt: "desc" }],
        take: 4 - topMotorcycles.length,
        select: TOP_MOTORCYCLE_SELECT,
      });
      topMotorcycles = [...topPublished, ...fill];
    }

    return NextResponse.json({
      stats: {
        publishedMotorcycles,
        featuredMotorcycles,
        visibleProducts,
        featuredProducts,
        activeBanners,
        publishedSections,
        newInquiries,
        openInquiries,
        totalInquiries,
        sitePublished: settings?.sitePublished ?? true,
      },
      recentInquiries,
      topMotorcycles,
    });
  } catch (e) {
    return serverError(e);
  }
}
