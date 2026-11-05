/**
 * CF Motor — Website Management seed (idempotent, safe to re-run)
 * Adds demo website content WITHOUT touching existing inventory/business data.
 * Run: bun prisma/seed-website.ts
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function main() {
  console.log("Seeding website management data...");

  // ---------- Site settings ----------
  await db.websiteSetting.upsert({
    where: { id: "main" },
    update: {},
    create: {
      id: "main",
      siteTitle: "CF Motor",
      tagline: "Pokhara's trusted motorcycle showroom & service center",
      phone: "061-540888",
      email: "info@cfmotor.com.np",
      address: "Buddha Chowk, Pokhara, Kaski, Nepal",
      facebook: "https://facebook.com/cfmotorpokhara",
      instagram: "https://instagram.com/cfmotorpokhara",
      sitePublished: true,
    },
  });

  // ---------- Hero banners ----------
  if ((await db.websiteBanner.count()) === 0) {
    await db.websiteBanner.createMany({
      data: [
        {
          title: "Ride Home a Brand New Motorcycle",
          subtitle: "Nepal's trusted brands with showroom warranty, exchange offers and easy financing at Buddha Chowk, Pokhara.",
          ctaLabel: "Browse Motorcycles",
          ctaView: "motorcycles",
          sortOrder: 1,
          active: true,
        },
        {
          title: "Genuine Spare Parts & Accessories",
          subtitle: "Helmets, riding gear, engine oils and genuine parts — all stocked in-house and fitted by our technicians.",
          ctaLabel: "Shop Accessories",
          ctaView: "accessories",
          sortOrder: 2,
          active: true,
        },
        {
          title: "Book Your Next Service Online",
          subtitle: "Free servicing for new motorcycles, express oil changes and warranty repairs by certified mechanics.",
          ctaLabel: "Book a Test Ride",
          ctaView: "contact",
          sortOrder: 3,
          active: true,
        },
      ],
    });
  }

  // ---------- Content sections (homepage promos + pages) ----------
  const sections: { key: string; page: string; title: string; body: string; sortOrder: number }[] = [
    {
      key: "home_promo_service",
      page: "HOME",
      title: "Service you can trust",
      body: "Our certified technicians handle everything from free scheduled servicing to accident repairs — with genuine parts and a 30-day workmanship guarantee.",
      sortOrder: 1,
    },
    {
      key: "home_promo_exchange",
      page: "HOME",
      title: "Exchange your old bike",
      body: "Get the best market valuation for your current motorcycle and ride home a new one the same day. Instant paperwork, zero hassle.",
      sortOrder: 2,
    },
    {
      key: "about_intro",
      page: "ABOUT",
      title: "About CF Motor",
      body: "CF Motor is a family-run motorcycle showroom and service center at Buddha Chowk, Pokhara. For over a decade we have helped riders across the Kaski district choose, maintain and enjoy their motorcycles. We stock leading brands, keep a deep inventory of genuine spare parts, and back every sale with honest advice and reliable after-sales service.",
      sortOrder: 1,
    },
    {
      key: "about_why",
      page: "ABOUT",
      title: "Why riders choose us",
      body: "Transparent pricing with no hidden charges.\nGenuine spare parts with manufacturer warranty.\nFactory-trained technicians for every major brand.\nEasy EMI and exchange offers on new motorcycles.",
      sortOrder: 2,
    },
    {
      key: "services_general",
      page: "SERVICES",
      title: "Workshop services",
      body: "General & paid servicing, free scheduled services for new motorcycles, engine diagnostics, oil changes, chain & brake care, tyre replacement, accident repair and insurance claims assistance.",
      sortOrder: 1,
    },
    {
      key: "contact_info",
      page: "CONTACT",
      title: "Visit or call us",
      body: "We are open Sunday to Friday, 9:30 AM to 6:00 PM (Saturday closed). Walk-ins are welcome for sales; service appointments are recommended to avoid waiting.",
      sortOrder: 1,
    },
  ];
  for (const s of sections) {
    await db.websiteSection.upsert({ where: { key: s.key }, update: {}, create: s });
  }

  // ---------- Tag some existing inventory for the website ----------
  const bikes = await db.motorcycle.findMany({
    where: { status: { in: ["IN_STOCK", "IN_TRANSIT", "UNDER_INSPECTION"] } },
    orderBy: { createdAt: "asc" },
    take: 6,
  });
  let i = 0;
  for (const bike of bikes) {
    await db.motorcycle.update({
      where: { id: bike.id },
      data: {
        websiteStatus: "PUBLISHED",
        websiteFeatured: i < 2,
        websiteDescription:
          bike.description?.trim() ||
          `${bike.year} ${bike.brand} ${bike.model}${bike.variant ? ` ${bike.variant}` : ""} in ${bike.color.toLowerCase()}. Showroom-fresh unit with full manufacturer warranty, free first two services and complete documents at delivery.`,
        websiteHighlights: JSON.stringify([
          "Full manufacturer warranty",
          "Free first 2 services",
          "Easy EMI available",
          "Same-day delivery paperwork",
        ]),
      },
    });
    i++;
  }

  const products = await db.product.findMany({
    where: { status: "ACTIVE", category: { in: ["PART", "ACCESSORY"] } },
    orderBy: { createdAt: "asc" },
    take: 10,
  });
  let j = 0;
  for (const p of products) {
    await db.product.update({
      where: { id: p.id },
      data: {
        websiteVisible: true,
        websiteFeatured: j < 3,
        websiteDescription:
          p.description?.trim() ||
          `Genuine ${p.brand || "OEM"} ${p.category === "PART" ? "spare part" : "accessory"} — ${p.name}. Fits as per manufacturer compatibility; supplied with invoice and warranty.`,
      },
    });
    j++;
  }

  // ---------- Demo inquiries (as if submitted through the public website) ----------
  if ((await db.websiteInquiry.count()) === 0) {
    const featured = await db.motorcycle.findMany({ where: { websiteStatus: "PUBLISHED" }, take: 2 });
    const acc = await db.product.findFirst({ where: { websiteVisible: true, category: "ACCESSORY" } });
    const daysAgo = (n: number) => {
      const d = new Date();
      d.setDate(d.getDate() - n);
      d.setHours(11, 30, 0, 0);
      return d;
    };
    await db.websiteInquiry.createMany({
      data: [
        {
          number: "INQ-0001",
          type: "TEST_RIDE",
          name: "Suman Gurung",
          phone: "9846512345",
          email: "suman.gurung@example.com",
          message: "I would like to test ride this bike this Saturday morning if possible.",
          motorcycleId: featured[0]?.id ?? null,
          status: "NEW",
          createdAt: daysAgo(0),
        },
        {
          number: "INQ-0002",
          type: "PRICE_QUOTE",
          name: "Anita Shrestha",
          phone: "9851122334",
          message: "Please share the final on-road price including insurance and registration.",
          motorcycleId: featured[1]?.id ?? null,
          status: "NEW",
          createdAt: daysAgo(1),
        },
        {
          number: "INQ-0003",
          type: "GENERAL",
          name: "Bikash Thapa",
          phone: "9866554433",
          message: "Do you provide home delivery of spare parts within Pokhara valley?",
          productId: acc?.id ?? null,
          status: "CONTACTED",
          internalNotes: "Called back — explained delivery is free above Rs. 2,000.",
          handledBy: "Sita Gurung",
          createdAt: daysAgo(2),
        },
        {
          number: "INQ-0004",
          type: "SERVICE_BOOKING",
          name: "Dorje Lama",
          phone: "9812345678",
          email: "dorje.lama@example.com",
          message: "My bike needs its second free service. Can I book next Monday at 10 AM?",
          status: "TEST_SCHEDULED",
          internalNotes: "Slot booked for Monday 10 AM with technician Hari.",
          handledBy: "Hari Sharma",
          createdAt: daysAgo(3),
        },
        {
          number: "INQ-0005",
          type: "TEST_RIDE",
          name: "Prakash Adhikari",
          phone: "9807654321",
          message: "Visited your showroom last week, still deciding. Can I try the bike once more?",
          motorcycleId: featured[0]?.id ?? null,
          status: "CONVERTED",
          internalNotes: "Booked the motorcycle — sale INV reference in sales history.",
          handledBy: "Ram Bahadur Thapa",
          createdAt: daysAgo(5),
        },
      ],
    });
    // Keep the INQ sequence in sync with the seeded inquiry numbers so the
    // public inquiry endpoint (nextNumber("INQ")) never collides.
    await db.counter.upsert({
      where: { key: "seq:INQ" },
      update: { value: 5 },
      create: { key: "seq:INQ", value: 5 },
    });
  }

  console.log("Website seed complete.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
