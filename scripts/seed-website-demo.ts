/**
 * Seed: demo motorcycle with full website listing content.
 * Idempotent — upserts by VIN DEMO-450NK-0001.
 * Run: bun scripts/seed-website-demo.ts
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

const VIN = "DEMO-450NK-0001";

const base = {
  brand: "CFMoto",
  model: "450NK",
  year: 2024,
  variant: "Standard",
  color: "Midnight Black",
  displacement: 449,
  costPrice: 1120000,
  sellingPrice: 1349000,
  discount: 0,
  status: "IN_STOCK",
  description: "Demo unit for website preview",
  location: "Showroom A",
  warranty: "2 years / 30,000 km",
  // ----- website listing -----
  websiteStatus: "PUBLISHED",
  websiteFeatured: true,
  websitePublishedAt: new Date(),
  websiteImages: JSON.stringify(["/uploads/demo-450nk/hero.png"]),
  websiteHighlights: JSON.stringify([
    "449cc liquid-cooled parallel-twin engine",
    "KYB upside-down forks & linkaged mono-shock",
    "5-inch curved TFT dash with phone connectivity",
    "Dual-channel ABS as standard",
    "Full LED lighting package",
  ]),
  websiteDescription:
    "The CFMoto 450NK brings aggressive streetfighter styling and twin-cylinder performance to the streets of Pokhara.",
  websitePrice: null,
  websiteDiscountPercent: 5,
  // ----- 8 detail sections -----
  websiteHeroImage: "/uploads/demo-450nk/hero.png",
  websiteTagline: "Born for the streets. Built for the Himalayas.",
  websiteOverview:
    "The 450NK pairs a punchy 449cc parallel-twin with a lightweight steel chassis, delivering sharp city agility and effortless highway cruising.\n\nAggressive streetfighter styling, a full LED lighting package and a 5-inch curved TFT display with phone connectivity make it the most complete middleweight in its class — serviced and supported right here at CF Motor, Buddha Chowk.",
  websiteDesignGallery: JSON.stringify([
    "/uploads/demo-450nk/design-headlight.png",
    "/uploads/demo-450nk/design-tank.png",
    "/uploads/demo-450nk/design-exhaust.png",
  ]),
  websiteEngineSpecs: JSON.stringify([
    { label: "Displacement", value: "449 cc" },
    { label: "Engine Type", value: "Liquid-cooled parallel twin" },
    { label: "Max Power", value: "45 PS @ 9,500 rpm" },
    { label: "Max Torque", value: "39 Nm @ 7,750 rpm" },
    { label: "Transmission", value: "6-speed constant mesh" },
    { label: "Top Speed", value: "180 km/h (approx)" },
    { label: "Cooling", value: "Liquid-cooled" },
    { label: "Fuel Supply", value: "Bosch EFI" },
  ]),
  websiteFeatures: JSON.stringify([
    {
      title: "5-inch Curved TFT Display",
      description: "Full-color dash with automatic day/night brightness and phone music & navigation mirroring.",
    },
    {
      title: "Full LED Lighting",
      description: "LED headlamp with signature DRL, tail lamp and turn indicators for sharper visibility.",
    },
    {
      title: "Dual-channel ABS",
      description: "Bosch 2-channel ABS with a slipper clutch for confident, controlled braking.",
    },
    {
      title: "KYB Suspension",
      description: "37mm upside-down front forks and a linkaged rear mono-shock tuned for Himalayan roads.",
    },
    {
      title: "Slipper Clutch",
      description: "Assist & slipper clutch reduces lever effort and prevents rear-wheel hop on downshifts.",
    },
    {
      title: "USB Charging Port",
      description: "On-board USB socket keeps your phone charged on every ride.",
    },
  ]),
  websiteLifestyleImages: JSON.stringify([
    "/uploads/demo-450nk/lifestyle-1.png",
    "/uploads/demo-450nk/lifestyle-2.png",
  ]),
  websiteColors: JSON.stringify([
    { name: "Midnight Black", hex: "#17181c", image: "/uploads/demo-450nk/hero.png" },
    { name: "Nardo Grey", hex: "#8a9096" },
    { name: "Inferno Red", hex: "#c22f2f" },
  ]),
  websiteTechSpecs: JSON.stringify([
    { group: "Dimensions & Weight", label: "Length x Width x Height", value: "2,020 x 830 x 1,130 mm" },
    { group: "Dimensions & Weight", label: "Wheelbase", value: "1,360 mm" },
    { group: "Dimensions & Weight", label: "Seat Height", value: "795 mm" },
    { group: "Dimensions & Weight", label: "Ground Clearance", value: "150 mm" },
    { group: "Dimensions & Weight", label: "Kerb Weight", value: "179 kg" },
    { group: "Dimensions & Weight", label: "Fuel Capacity", value: "14 L" },
    { group: "Chassis & Suspension", label: "Frame", value: "Steel tubular trellis" },
    { group: "Chassis & Suspension", label: "Front Suspension", value: "KYB 37 mm USD fork" },
    { group: "Chassis & Suspension", label: "Rear Suspension", value: "Linkaged mono-shock" },
    { group: "Chassis & Suspension", label: "Front Brake", value: "320 mm disc, dual-piston" },
    { group: "Chassis & Suspension", label: "Rear Brake", value: "240 mm disc, single-piston" },
    { group: "Chassis & Suspension", label: "Tyres (F/R)", value: "110/70-R17 / 150/60-R17" },
    { group: "Electrical & Drivetrain", label: "Battery", value: "12V 8Ah" },
    { group: "Electrical & Drivetrain", label: "Headlight", value: "Full LED with DRL" },
    { group: "Electrical & Drivetrain", label: "Clutch", value: "Assist & slipper, multi-plate" },
    { group: "Electrical & Drivetrain", label: "Final Drive", value: "Sealed chain" },
  ]),
};

async function main() {
  const existing = await db.motorcycle.findUnique({ where: { vin: VIN } });

  let motorcycle;
  if (existing) {
    // Only update website content on the demo record itself.
    motorcycle = await db.motorcycle.update({ where: { vin: VIN }, data: base });
    console.log("Updated existing demo motorcycle");
  } else {
    motorcycle = await db.motorcycle.create({
      data: { ...base, vin: VIN, engineNumber: "DEMO-ENG-450NK-0001" },
    });
    console.log("Created demo motorcycle");
  }

  const readBack = await db.motorcycle.findUnique({
    where: { id: motorcycle.id },
    select: {
      id: true,
      websiteStatus: true,
      websiteDesignGallery: true,
      websiteEngineSpecs: true,
      websiteFeatures: true,
      websiteLifestyleImages: true,
      websiteColors: true,
      websiteTechSpecs: true,
    },
  });

  if (!readBack) throw new Error("Read-back failed");
  const lens = (s: string | null) => {
    try {
      return (JSON.parse(s ?? "[]") as unknown[]).length;
    } catch {
      return -1;
    }
  };

  console.log(JSON.stringify({
    id: readBack.id,
    vin: VIN,
    websiteStatus: readBack.websiteStatus,
    designGallery: lens(readBack.websiteDesignGallery),
    engineSpecs: lens(readBack.websiteEngineSpecs),
    features: lens(readBack.websiteFeatures),
    lifestyleImages: lens(readBack.websiteLifestyleImages),
    colors: lens(readBack.websiteColors),
    techSpecs: lens(readBack.websiteTechSpecs),
  }, null, 2));

  await db.$disconnect();
}

main().catch(async (e) => {
  console.error(e);
  await db.$disconnect();
  process.exit(1);
});
