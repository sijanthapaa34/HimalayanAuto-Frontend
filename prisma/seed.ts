/**
 * CF Motor — Database seed script
 * Run: bun prisma/seed.ts
 */
import { PrismaClient } from "@prisma/client";
import { createHash } from "crypto";

const db = new PrismaClient();

function hash(pw: string) {
  return createHash("sha256").update(`cfmotor:${pw}`).digest("hex");
}

function daysAgo(n: number, hour = 10, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(hour, minute, 0, 0);
  return d;
}

function daysAhead(n: number, hour = 10, minute = 0) {
  return daysAgo(-n, hour, minute);
}

async function main() {
  console.log("Seeding CF Motor database...");

  // Wipe (order matters for FKs)
  await db.payment.deleteMany();
  await db.saleItem.deleteMany();
  await db.sale.deleteMany();
  await db.jobCardPart.deleteMany();
  await db.jobCard.deleteMany();
  await db.serviceAppointment.deleteMany();
  await db.vehicleOwnership.deleteMany();
  await db.purchaseItem.deleteMany();
  await db.purchase.deleteMany();
  await db.inventoryMovement.deleteMany();
  await db.motorcycle.deleteMany();
  await db.product.deleteMany();
  await db.supplier.deleteMany();
  await db.customer.deleteMany();
  await db.notification.deleteMany();
  await db.setting.deleteMany();
  await db.counter.deleteMany();
  await db.user.deleteMany();

  // ---------- Users ----------
  const admin = await db.user.create({
    data: {
      username: "admin",
      email: "admin@cfmotor.com.np",
      password: hash("admin123"),
      name: "Ram Bahadur Thapa",
      role: "ADMIN",
      phone: "9856012345",
    },
  });
  const serviceMgr = await db.user.create({
    data: {
      username: "service",
      email: "service@cfmotor.com.np",
      password: hash("service123"),
      name: "Suman Shrestha",
      role: "SERVICE",
      phone: "9856023456",
    },
  });
  const technician = await db.user.create({
    data: {
      username: "technician",
      email: "bikash@cfmotor.com.np",
      password: hash("tech123"),
      name: "Bikash Tamang",
      role: "SERVICE",
      phone: "9856034567",
    },
  });
  const sales1 = await db.user.create({
    data: {
      username: "sales",
      email: "sales@cfmotor.com.np",
      password: hash("sales123"),
      name: "Anita Gurung",
      role: "SALES",
      phone: "9856045678",
    },
  });
  const sales2 = await db.user.create({
    data: {
      username: "sales2",
      email: "prakash@cfmotor.com.np",
      password: hash("sales123"),
      name: "Prakash Magar",
      role: "SALES",
      phone: "9856056789",
    },
  });

  // ---------- Suppliers ----------
  const supCF = await db.supplier.create({
    data: { name: "CFMoto Nepal Distributor", company: "CFMoto Nepal Pvt. Ltd.", contactPerson: "Rajesh Manandhar", phone: "01-4471188", email: "sales@cfmotonepal.com", address: "Naxal, Kathmandu", category: "MOTORCYCLE", status: "ACTIVE" },
  });
  const supKTM = await db.supplier.create({
    data: { name: "KTM Nepal Agency", company: "Hansraj Hulaschand & Co.", contactPerson: "Deepak Rauniyar", phone: "01-4271099", email: "ktm@hulaschand.com", address: "New Road, Kathmandu", category: "MOTORCYCLE", status: "ACTIVE" },
  });
  const supRE = await db.supplier.create({
    data: { name: "Royal Enfield Distributor Nepal", company: "Sagar Group", contactPerson: "Bikash Sagar Shrestha", phone: "01-4782233", email: "info@resagargroup.com", address: "Teku, Kathmandu", category: "MOTORCYCLE", status: "ACTIVE" },
  });
  const supParts = await db.supplier.create({
    data: { name: "Shree Balaji Trading", contactPerson: "Mahesh Agrawal", phone: "9851044322", email: "balajitrading@gmail.com", address: "Bagbazar, Kathmandu", category: "PARTS", status: "ACTIVE" },
  });
  const supAcc = await db.supplier.create({
    data: { name: "Himalayan Helmet House", contactPerson: "Tenzing Sherpa", phone: "9856077889", email: "helmethouse@himal.com", address: "Lakeside, Pokhara", category: "ACCESSORIES", status: "ACTIVE" },
  });
  const supOil = await db.supplier.create({
    data: { name: "Motul Oil Distributor Nepal", company: "Vluboil Nepal", contactPerson: "Kiran Bhandari", phone: "9801100223", email: "motul@vluboil.com.np", address: "Biratnagar", category: "OIL", status: "ACTIVE" },
  });

  // ---------- Motorcycles ----------
  const bikes: { brand: string; model: string; year: number; cc: number; color: string; variant?: string; vin: string; engine: string; cost: number; price: number; status: string; supplier: string; reg?: string; days: number; loc?: string }[] = [
    { brand: "CFMoto", model: "450NK", year: 2024, cc: 449, color: "Nebula Black", vin: "LC6PCBK1X00010021", engine: "EN449NK10021", cost: 1150000, price: 1399000, status: "IN_STOCK", supplier: supCF.id, days: 20, loc: "Showroom A" },
    { brand: "CFMoto", model: "450NK", year: 2024, cc: 449, color: "Zircon White", vin: "LC6PCBK1X00010022", engine: "EN449NK10022", cost: 1150000, price: 1399000, status: "IN_STOCK", supplier: supCF.id, days: 20, loc: "Showroom A" },
    { brand: "CFMoto", model: "450MT", year: 2025, cc: 449, color: "Traverse Blue", vin: "LC6PCMT1X00020031", engine: "EN449MT20031", cost: 1420000, price: 1749000, status: "IN_STOCK", supplier: supCF.id, days: 12, loc: "Showroom A" },
    { brand: "CFMoto", model: "800MT", year: 2024, cc: 799, color: "Sport Black", vin: "LC6P800T1X00030044", engine: "EN79980044", cost: 2380000, price: 2899000, status: "IN_STOCK", supplier: supCF.id, days: 45, loc: "Showroom B" },
    { brand: "CFMoto", model: "675SR-R", year: 2025, cc: 674, color: "Racing Red", vin: "LC6P675S1X00040051", engine: "EN67467551", cost: 1850000, price: 2299000, status: "IN_TRANSIT", supplier: supCF.id, days: 3, loc: "In transit from Kathmandu" },
    { brand: "KTM", model: "Duke 200", year: 2024, cc: 199, color: "Electronic Orange", vin: "MD2GCNL1X00050062", engine: "EN199DK62", cost: 430000, price: 529900, status: "SOLD", supplier: supKTM.id, days: 60 },
    { brand: "KTM", model: "Duke 200", year: 2025, cc: 199, color: "Electronic Orange", vin: "MD2GCNL1X00050063", engine: "EN199DK63", cost: 435000, price: 534900, status: "IN_STOCK", supplier: supKTM.id, days: 15, loc: "Showroom A" },
    { brand: "KTM", model: "Duke 390", year: 2024, cc: 373, color: "Dark Galvano", vin: "MD2GC39KX00060071", engine: "EN37339071", cost: 850000, price: 1049000, status: "IN_STOCK", supplier: supKTM.id, days: 30, loc: "Showroom A" },
    { brand: "KTM", model: "RC 390", year: 2023, cc: 373, color: "GP Blue", vin: "MD2RC39KX00070081", engine: "EN373RC81", cost: 870000, price: 1099000, status: "RESERVED", supplier: supKTM.id, days: 90, loc: "Showroom B" },
    { brand: "Royal Enfield", model: "Classic 350", year: 2024, cc: 349, color: "Halcyon Black", vin: "ME3U3J5C1X00080091", engine: "EN349CL91", cost: 590000, price: 729900, status: "IN_STOCK", supplier: supRE.id, days: 25, loc: "Showroom B" },
    { brand: "Royal Enfield", model: "Classic 350", year: 2024, cc: 349, color: "Chrome Red", vin: "ME3U3J5C1X00080092", engine: "EN349CL92", cost: 590000, price: 729900, status: "IN_STOCK", supplier: supRE.id, days: 25, loc: "Showroom B" },
    { brand: "Royal Enfield", model: "Hunter 350", year: 2025, cc: 349, color: "Dapper Grey", vin: "ME3UHNTR1X00090101", engine: "EN349HN101", cost: 520000, price: 649900, status: "IN_STOCK", supplier: supRE.id, days: 8, loc: "Showroom A" },
    { brand: "Royal Enfield", model: "Hunter 350", year: 2025, cc: 349, color: "Rebel Blue", vin: "ME3UHNTR1X00090102", engine: "EN349HN102", cost: 520000, price: 649900, status: "IN_STOCK", supplier: supRE.id, days: 8, loc: "Showroom A" },
    { brand: "Royal Enfield", model: "Himalayan 450", year: 2024, cc: 452, color: "Kaza Brown", vin: "ME3UH4501X00100111", engine: "EN452HM111", cost: 850000, price: 1059000, status: "DELIVERED", supplier: supRE.id, days: 75 },
  ];
  const bikeIds: Record<string, string> = {};
  for (const b of bikes) {
    const m = await db.motorcycle.create({
      data: {
        brand: b.brand,
        model: b.model,
        year: b.year,
        displacement: b.cc,
        color: b.color,
        vin: b.vin,
        engineNumber: b.engine,
        costPrice: b.cost,
        sellingPrice: b.price,
        status: b.status,
        supplierId: b.supplier,
        purchaseDate: daysAgo(b.days),
        soldDate: b.status === "SOLD" || b.status === "DELIVERED" ? daysAgo(Math.max(1, b.days - 30)) : null,
        location: b.loc ?? null,
        warranty: "2 years / 30,000 km manufacturer warranty",
        description: `${b.brand} ${b.model} ${b.year} — ${b.cc}cc, ${b.color}`,
      },
    });
    bikeIds[`${b.vin}`] = m.id;
  }
  const soldDuke = bikeIds["MD2GCNL1X00050062"];
  const deliveredHimalayan = bikeIds["ME3UH4501X00100111"];
  const reservedRC = bikeIds["MD2RC39KX00070081"];

  // ---------- Products ----------
  type P = { name: string; sku: string; cat: "PART" | "ACCESSORY"; sub: string; brand?: string; cost: number; price: number; stock: number; min: number; unit?: string; brands?: string[]; models?: string[]; loc?: string; supplier: string; discType?: string; discVal?: number; status?: string };
  const products: P[] = [
    // Engine & service parts
    { name: "Motul 7100 10W-40 Engine Oil (1L)", sku: "OIL-MOT-1040-1L", cat: "PART", sub: "Engine Oil", brand: "Motul", cost: 1150, price: 1550, stock: 42, min: 12, brands: ["CFMoto", "KTM", "Royal Enfield"], loc: "Rack A1", supplier: supOil.id },
    { name: "Motul 5100 10W-50 Engine Oil (1L)", sku: "OIL-MOT-1050-1L", cat: "PART", sub: "Engine Oil", brand: "Motul", cost: 980, price: 1320, stock: 8, min: 12, brands: ["CFMoto", "KTM"], loc: "Rack A1", supplier: supOil.id },
    { name: "Engine Oil 20W-50 (1L) — Generic", sku: "OIL-GEN-2050-1L", cat: "PART", sub: "Engine Oil", cost: 520, price: 750, stock: 35, min: 10, brands: ["Royal Enfield"], loc: "Rack A1", supplier: supOil.id },
    { name: "Oil Filter — CFMoto 450NK/450MT", sku: "FLT-OIL-CF450", cat: "PART", sub: "Filters", cost: 220, price: 380, stock: 26, min: 10, brands: ["CFMoto"], models: ["450NK", "450MT"], loc: "Rack A2", supplier: supParts.id },
    { name: "Oil Filter — KTM Duke/RC 200/390", sku: "FLT-OIL-KTM20", cat: "PART", sub: "Filters", cost: 260, price: 420, stock: 18, min: 10, brands: ["KTM"], models: ["Duke 200", "Duke 390", "RC 390"], loc: "Rack A2", supplier: supParts.id },
    { name: "Air Filter — Royal Enfield Classic 350", sku: "FLT-AIR-RE350", cat: "PART", sub: "Filters", cost: 340, price: 560, stock: 3, min: 6, brands: ["Royal Enfield"], models: ["Classic 350"], loc: "Rack A2", supplier: supParts.id },
    { name: "Air Filter — KTM Duke 200", sku: "FLT-AIR-KTM200", cat: "PART", sub: "Filters", cost: 380, price: 620, stock: 11, min: 6, brands: ["KTM"], models: ["Duke 200"], loc: "Rack A2", supplier: supParts.id },
    { name: "NGK Spark Plug IR8 (Iridium)", sku: "SPK-NGK-IR8", cat: "PART", sub: "Ignition", brand: "NGK", cost: 420, price: 650, stock: 24, min: 10, loc: "Rack A3", supplier: supParts.id },
    { name: "Spark Plug CR8E (Standard)", sku: "SPK-NGK-CR8E", cat: "PART", sub: "Ignition", brand: "NGK", cost: 230, price: 380, stock: 30, min: 10, loc: "Rack A3", supplier: supParts.id },
    { name: "Clutch Plate Set — CFMoto 450", sku: "CLT-SET-CF450", cat: "PART", sub: "Clutch", cost: 1650, price: 2400, stock: 5, min: 4, brands: ["CFMoto"], models: ["450NK", "450MT"], loc: "Rack B1", supplier: supParts.id },
    { name: "Clutch Plate Set — Royal Enfield 350", sku: "CLT-SET-RE350", cat: "PART", sub: "Clutch", cost: 1250, price: 1900, stock: 2, min: 4, brands: ["Royal Enfield"], models: ["Classic 350", "Hunter 350"], loc: "Rack B1", supplier: supParts.id, status: "ACTIVE" },
    // Brake system
    { name: "EBC Brake Pads (Front) — KTM Duke 390", sku: "BRK-PAD-EBCK390", cat: "PART", sub: "Brakes", brand: "EBC", cost: 1450, price: 2100, stock: 9, min: 6, brands: ["KTM"], models: ["Duke 390", "RC 390"], loc: "Rack B2", supplier: supParts.id },
    { name: "Brake Pads (Front) — CFMoto 450NK", sku: "BRK-PAD-CF450", cat: "PART", sub: "Brakes", cost: 980, price: 1500, stock: 4, min: 6, brands: ["CFMoto"], models: ["450NK"], loc: "Rack B2", supplier: supParts.id },
    { name: "Brake Pads (Rear) — Royal Enfield 350", sku: "BRK-PAD-RE350R", cat: "PART", sub: "Brakes", cost: 620, price: 980, stock: 14, min: 6, brands: ["Royal Enfield"], loc: "Rack B2", supplier: supParts.id },
    { name: "Brake Disc Rotor (Front) — Duke 200", sku: "BRK-DSC-KTM200", cat: "PART", sub: "Brakes", cost: 3200, price: 4600, stock: 3, min: 2, brands: ["KTM"], models: ["Duke 200"], loc: "Rack B3", supplier: supParts.id },
    { name: "Brake Fluid DOT 4 (500ml)", sku: "BRK-FLD-DOT4", cat: "PART", sub: "Brakes", cost: 380, price: 550, stock: 22, min: 8, loc: "Rack B2", supplier: supParts.id },
    { name: "Brake Shoe Set (Rear) — Hunter 350", sku: "BRK-SHO-HN350", cat: "PART", sub: "Brakes", cost: 540, price: 850, stock: 0, min: 4, brands: ["Royal Enfield"], models: ["Hunter 350"], loc: "Rack B2", supplier: supParts.id },
    // Drive & transmission
    { name: "Chain Sprocket Kit — Duke 200 (420H)", sku: "DRV-KIT-KTM200", cat: "PART", sub: "Drive", cost: 4200, price: 5900, stock: 6, min: 3, brands: ["KTM"], models: ["Duke 200"], loc: "Rack C1", supplier: supParts.id },
    { name: "Chain Sprocket Kit — Classic 350 (525)", sku: "DRV-KIT-RE350", cat: "PART", sub: "Drive", cost: 4800, price: 6800, stock: 4, min: 3, brands: ["Royal Enfield"], models: ["Classic 350"], loc: "Rack C1", supplier: supParts.id },
    { name: "Drive Chain 428H (120 Links)", sku: "DRV-CHN-428H", cat: "PART", sub: "Drive", cost: 1850, price: 2700, stock: 10, min: 5, loc: "Rack C1", supplier: supParts.id },
    { name: "Chain Lubricant Spray (150ml)", sku: "DRV-LUB-150", cat: "PART", sub: "Drive", cost: 320, price: 520, stock: 28, min: 10, loc: "Counter", supplier: supParts.id },
    // Suspension & wheels
    { name: "Front Shock Absorber — Classic 350", sku: "SUS-FRT-RE350", cat: "PART", sub: "Suspension", cost: 5600, price: 7800, stock: 2, min: 2, brands: ["Royal Enfield"], models: ["Classic 350"], loc: "Rack C2", supplier: supParts.id },
    { name: "MRF Nylogrip Zapper Tyre 110/70-17", sku: "TYR-MRF-1107017", cat: "PART", sub: "Tyres", brand: "MRF", cost: 3400, price: 4600, stock: 8, min: 4, brands: ["KTM", "CFMoto"], loc: "Tyre Bay", supplier: supParts.id },
    { name: "MRF Meteor Tyre 140/70-17 (Rear)", sku: "TYR-MRF-1407017", cat: "PART", sub: "Tyres", brand: "MRF", cost: 5800, price: 7600, stock: 5, min: 4, brands: ["KTM", "CFMoto"], loc: "Tyre Bay", supplier: supParts.id },
    { name: "CEAT Tyre 90/90-19 (Front)", sku: "TYR-CEAT-909019", cat: "PART", sub: "Tyres", brand: "CEAT", cost: 2900, price: 3900, stock: 6, min: 4, brands: ["Royal Enfield"], loc: "Tyre Bay", supplier: supParts.id },
    { name: "Butyl Tube 90/90-19", sku: "TUB-BTL-909019", cat: "PART", sub: "Tyres", cost: 550, price: 850, stock: 16, min: 8, loc: "Tyre Bay", supplier: supParts.id },
    { name: "Wheel Bearing Kit (6202/6203)", sku: "BRG-KIT-6202", cat: "PART", sub: "Wheels", cost: 480, price: 780, stock: 12, min: 6, loc: "Rack C3", supplier: supParts.id },
    // Electrical
    { name: "Exide Bike Battery 12V 9Ah", sku: "BAT-EXD-12V9", cat: "PART", sub: "Electrical", brand: "Exide", cost: 2900, price: 3900, stock: 4, min: 4, loc: "Rack D1", supplier: supParts.id },
    { name: "Amaron Battery 12V 7Ah", sku: "BAT-AMR-12V7", cat: "PART", sub: "Electrical", brand: "Amaron", cost: 2450, price: 3350, stock: 1, min: 4, loc: "Rack D1", supplier: supParts.id },
    { name: "LED Headlight Bulb H4 (Pair)", sku: "ELC-LED-H4", cat: "PART", sub: "Electrical", cost: 780, price: 1250, stock: 15, min: 6, loc: "Rack D1", supplier: supParts.id },
    { name: "Indicator Bulb Set (4 pcs)", sku: "ELC-BLB-IND4", cat: "PART", sub: "Electrical", cost: 160, price: 320, stock: 20, min: 8, loc: "Rack D1", supplier: supParts.id },
    { name: "Throttle Cable — Duke 200", sku: "CBL-THR-KTM200", cat: "PART", sub: "Cables", cost: 340, price: 560, stock: 7, min: 4, brands: ["KTM"], models: ["Duke 200"], loc: "Rack D2", supplier: supParts.id },
    { name: "Clutch Cable — Classic 350", sku: "CBL-CLU-RE350", cat: "PART", sub: "Cables", cost: 320, price: 520, stock: 9, min: 4, brands: ["Royal Enfield"], models: ["Classic 350"], loc: "Rack D2", supplier: supParts.id },
    { name: "Speedometer Cable (Universal)", sku: "CBL-SPD-UNI", cat: "PART", sub: "Cables", cost: 180, price: 320, stock: 0, min: 5, loc: "Rack D2", supplier: supParts.id },
    // Fluids & consumables
    { name: "Fork Oil 15W (1L)", sku: "FLD-FRK-15W", cat: "PART", sub: "Fluids", cost: 650, price: 950, stock: 6, min: 4, loc: "Rack A1", supplier: supOil.id },
    { name: "Coolant (1L) — Long Life", sku: "FLD-CLN-1L", cat: "PART", sub: "Fluids", cost: 560, price: 890, stock: 11, min: 5, brands: ["CFMoto", "KTM"], loc: "Rack A1", supplier: supOil.id },
    { name: "Grease Tube (500g)", sku: "FLD-GRE-500", cat: "PART", sub: "Fluids", cost: 340, price: 520, stock: 9, min: 4, loc: "Counter", supplier: supParts.id },
    // Accessories
    { name: "Vega Cliff CLF-LK Full Face Helmet", sku: "ACC-VGA-CLF-LK", cat: "ACCESSORY", sub: "Helmets", brand: "Vega", cost: 3400, price: 4800, stock: 12, min: 5, loc: "Display 1", supplier: supAcc.id, discType: "PERCENT", discVal: 10 },
    { name: "Studds Chrome Elite Helmet", sku: "ACC-STD-CHRM-EL", cat: "ACCESSORY", sub: "Helmets", brand: "Studds", cost: 4200, price: 5900, stock: 8, min: 4, loc: "Display 1", supplier: supAcc.id },
    { name: "MT Thunder 3 SV Helmet", sku: "ACC-MT-THN3-SV", cat: "ACCESSORY", sub: "Helmets", brand: "MT", cost: 9800, price: 13500, stock: 3, min: 2, loc: "Display 1", supplier: supAcc.id },
    { name: "Riding Jacket — Mesh (Size L)", sku: "ACC-JKT-MSH-L", cat: "ACCESSORY", sub: "Riding Gear", cost: 4200, price: 6200, stock: 6, min: 3, loc: "Display 2", supplier: supAcc.id },
    { name: "Riding Gloves — Full Finger", sku: "ACC-GLV-FF-01", cat: "ACCESSORY", sub: "Riding Gear", cost: 1150, price: 1850, stock: 18, min: 8, loc: "Display 2", supplier: supAcc.id },
    { name: "Riding Gloves — Half Finger", sku: "ACC-GLV-HF-01", cat: "ACCESSORY", sub: "Riding Gear", cost: 750, price: 1250, stock: 14, min: 8, loc: "Display 2", supplier: supAcc.id },
    { name: "Riding Boots — Touring", sku: "ACC-BTS-TR-41", cat: "ACCESSORY", sub: "Riding Gear", cost: 6800, price: 9500, stock: 2, min: 2, loc: "Display 3", supplier: supAcc.id },
    { name: "Knee & Elbow Guard Set", sku: "ACC-GRD-KE-01", cat: "ACCESSORY", sub: "Riding Gear", cost: 1350, price: 2200, stock: 10, min: 5, loc: "Display 2", supplier: supAcc.id },
    { name: "Motorcycle Rain Cover (Universal)", sku: "ACC-COV-UNI", cat: "ACCESSORY", sub: "Protection", cost: 640, price: 1050, stock: 22, min: 10, loc: "Counter", supplier: supAcc.id },
    { name: "Phone Mount Holder (Aluminium)", sku: "ACC-PHM-AL-01", cat: "ACCESSORY", sub: "Luggage", cost: 820, price: 1400, stock: 11, min: 5, loc: "Counter", supplier: supAcc.id },
    { name: "Tank Bag 12L — Magnetic", sku: "ACC-TKB-12L", cat: "ACCESSORY", sub: "Luggage", cost: 2400, price: 3600, stock: 4, min: 3, loc: "Display 3", supplier: supAcc.id },
    { name: "Tail Bag 20L — Waterproof", sku: "ACC-TLB-20L", cat: "ACCESSORY", sub: "Luggage", cost: 3200, price: 4800, stock: 5, min: 3, loc: "Display 3", supplier: supAcc.id },
    { name: "Bike Body Cover — CFMoto (Dust proof)", sku: "ACC-COV-CF", cat: "ACCESSORY", sub: "Protection", cost: 780, price: 1250, stock: 9, min: 5, brands: ["CFMoto"], loc: "Counter", supplier: supAcc.id },
    { name: "Helmet Lock (Universal)", sku: "ACC-HLK-UNI", cat: "ACCESSORY", sub: "Protection", cost: 480, price: 850, stock: 7, min: 4, loc: "Counter", supplier: supAcc.id },
  ];
  const prodIds: Record<string, string> = {};
  for (const p of products) {
    const prod = await db.product.create({
      data: {
        name: p.name,
        sku: p.sku,
        barcode: `CF${Math.floor(Math.random() * 900000 + 100000)}`,
        category: p.cat,
        subCategory: p.sub,
        brand: p.brand ?? null,
        unit: p.unit ?? "pcs",
        compatibleBrands: JSON.stringify(p.brands ?? []),
        compatibleModels: JSON.stringify(p.models ?? []),
        costPrice: p.cost,
        sellingPrice: p.price,
        discountType: p.discType ?? "NONE",
        discountValue: p.discVal ?? 0,
        minSellingPrice: Math.round(p.price * 0.9),
        stock: p.stock,
        minStock: p.min,
        location: p.loc ?? null,
        status: p.status ?? "ACTIVE",
        supplierId: p.supplier,
      },
    });
    prodIds[p.sku] = prod.id;
  }

  // ---------- Customers ----------
  const custData = [
    { name: "Rajesh Karki", phone: "9856011111", email: "rajesh.karki@gmail.com", address: "Zero KM, Pokhara", province: "Gandaki", district: "Kaski", municipality: "Pokhara Metropolitan", ward: "8" },
    { name: "Sita Adhikari", phone: "9856022222", email: "sita.adhikari@gmail.com", address: "Lakeside, Pokhara", province: "Gandaki", district: "Kaski", municipality: "Pokhara Metropolitan", ward: "6" },
    { name: "Bishnu Prasad Bhandari", phone: "9856033333", email: null, address: "Bagar, Pokhara", province: "Gandaki", district: "Kaski", municipality: "Pokhara Metropolitan", ward: "12" },
    { name: "Deepak Gurung", phone: "9856044444", email: "deepak.gurung@yahoo.com", address: "Mahendrapul, Pokhara", province: "Gandaki", district: "Kaski", municipality: "Pokhara Metropolitan", ward: "7" },
    { name: "Maya Tamang", phone: "9856055555", email: null, address: "Hemja, Pokhara", province: "Gandaki", district: "Kaski", municipality: "Pokhara Metropolitan", ward: "25" },
    { name: "Krishna Bahadur Shahi", phone: "9856066666", email: "kbshahi@gmail.com", address: "Prithvi Chowk, Pokhara", province: "Gandaki", district: "Kaski", municipality: "Pokhara Metropolitan", ward: "9" },
    { name: "Sunita Poudel", phone: "9856077777", email: null, address: "Srijana Chowk, Pokhara", province: "Gandaki", district: "Kaski", municipality: "Pokhara Metropolitan", ward: "11" },
    { name: "Hari Sharma", phone: "9856088888", email: "hari.sharma@gmail.com", address: "Chipledhunga, Pokhara", province: "Gandaki", district: "Kaski", municipality: "Pokhara Metropolitan", ward: "5" },
    { name: "Nabin Chaudhary", phone: "9856099999", email: null, address: "Chipledhunga, Pokhara", province: "Gandaki", district: "Kaski", municipality: "Pokhara Metropolitan", ward: "4" },
    { name: "Prakash Thapa", phone: "9856101010", email: "prakash.thapa@gmail.com", address: "Birauta, Pokhara", province: "Gandaki", district: "Kaski", municipality: "Pokhara Metropolitan", ward: "17" },
    { name: "Sarmila Bhattarai", phone: "9856111111", email: null, address: "Nadipur, Pokhara", province: "Gandaki", district: "Kaski", municipality: "Pokhara Metropolitan", ward: "3" },
    { name: "Ganesh Pariyar", phone: "9856121212", email: "ganesh.p@gmail.com", address: "Ramghat, Pokhara", province: "Gandaki", district: "Kaski", municipality: "Pokhara Metropolitan", ward: "10" },
    { name: "Laxmi Banjara", phone: "9856131313", email: null, address: "Bus Park, Pokhara", province: "Gandaki", district: "Kaski", municipality: "Pokhara Metropolitan", ward: "2" },
    { name: "Everest Adventure Tours Pvt. Ltd.", phone: "061-540888", email: "fleet@everestadventure.com", address: "Baidam, Lakeside", province: "Gandaki", district: "Kaski", municipality: "Pokhara Metropolitan", ward: "6", type: "BUSINESS" },
  ];
  const custIds: string[] = [];
  for (const c of custData) {
    const cust = await db.customer.create({
      data: {
        name: c.name,
        phone: c.phone,
        email: c.email,
        address: c.address,
        province: c.province,
        district: c.district,
        municipality: c.municipality,
        ward: c.ward,
        type: c.type ?? "INDIVIDUAL",
        createdAt: daysAgo(120 + Math.floor(Math.random() * 200)),
      },
    });
    custIds.push(cust.id);
  }

  // ---------- Ownership records ----------
  // Rajesh Karki bought the sold Duke 200
  await db.vehicleOwnership.create({
    data: {
      motorcycleId: soldDuke,
      customerId: custIds[0],
      startDate: daysAgo(32),
      regNumber: "GA 2 PA 4521",
      notes: "Purchased from CF Motor showroom",
    },
  });
  await db.vehicleOwnership.create({
    data: {
      motorcycleId: deliveredHimalayan,
      customerId: custIds[13],
      startDate: daysAgo(45),
      regNumber: "GA 3 CH 1102",
      notes: "Fleet vehicle for Everest Adventure Tours",
    },
  });

  // ---------- Purchases ----------
  const purchase1 = await db.purchase.create({
    data: {
      number: "PUR-0001",
      supplierId: supParts.id,
      date: daysAgo(18),
      invoiceNumber: "SBT-2411",
      status: "RECEIVED",
      paymentStatus: "PAID",
      total: 45000,
      userName: serviceMgr.name,
      userId: serviceMgr.id,
      notes: "Monthly spare parts restock",
    },
  });
  const p1items = [
    { sku: "FLT-OIL-CF450", qty: 20, cost: 220 },
    { sku: "SPK-NGK-CR8E", qty: 30, cost: 230 },
    { sku: "BRK-FLD-DOT4", qty: 12, cost: 380 },
  ];
  let p1total = 0;
  for (const it of p1items) {
    const prod = await db.product.findUnique({ where: { sku: it.sku } });
    const total = it.qty * it.cost;
    p1total += total;
    await db.purchaseItem.create({
      data: {
        purchaseId: purchase1.id,
        productId: prod!.id,
        description: prod!.name,
        quantity: it.qty,
        receivedQty: it.qty,
        costPrice: it.cost,
        sellingPrice: prod!.sellingPrice,
        total,
      },
    });
    await db.inventoryMovement.create({
      data: {
        productId: prod!.id,
        quantity: it.qty,
        type: "PURCHASE_IN",
        reference: "PUR-0001",
        reason: "Stock received from purchase",
        userId: serviceMgr.id,
        userName: serviceMgr.name,
        createdAt: daysAgo(18),
      },
    });
  }
  await db.purchase.update({ where: { id: purchase1.id }, data: { total: p1total } });

  const purchase2 = await db.purchase.create({
    data: {
      number: "PUR-0002",
      supplierId: supOil.id,
      date: daysAgo(9),
      invoiceNumber: "VLB-8891",
      status: "RECEIVED",
      paymentStatus: "PARTIALLY_PAID",
      total: 25000,
      userName: serviceMgr.name,
      userId: serviceMgr.id,
      notes: "Engine oil & coolant stock",
    },
  });
  const p2items = [
    { sku: "OIL-MOT-1040-1L", qty: 24, cost: 1150 },
    { sku: "FLD-CLN-1L", qty: 10, cost: 560 },
  ];
  let p2total = 0;
  for (const it of p2items) {
    const prod = await db.product.findUnique({ where: { sku: it.sku } });
    const total = it.qty * it.cost;
    p2total += total;
    await db.purchaseItem.create({
      data: {
        purchaseId: purchase2.id,
        productId: prod!.id,
        description: prod!.name,
        quantity: it.qty,
        receivedQty: it.qty,
        costPrice: it.cost,
        sellingPrice: prod!.sellingPrice,
        total,
      },
    });
    await db.inventoryMovement.create({
      data: {
        productId: prod!.id,
        quantity: it.qty,
        type: "PURCHASE_IN",
        reference: "PUR-0002",
        reason: "Stock received from purchase",
        userId: serviceMgr.id,
        userName: serviceMgr.name,
        createdAt: daysAgo(9),
      },
    });
  }
  await db.purchase.update({ where: { id: purchase2.id }, data: { total: p2total } });

  const purchase3 = await db.purchase.create({
    data: {
      number: "PUR-0003",
      supplierId: supAcc.id,
      date: daysAgo(4),
      invoiceNumber: "HHH-1123",
      status: "PENDING",
      paymentStatus: "UNPAID",
      total: 30000,
      userName: admin.name,
      userId: admin.id,
      notes: "Helmet and riding gear order — awaiting delivery",
    },
  });
  const p3items = [
    { sku: "ACC-MT-THN3-SV", qty: 5, cost: 9800 },
    { sku: "ACC-JKT-MSH-L", qty: 8, cost: 4200 },
  ];
  let p3total = 0;
  for (const it of p3items) {
    const prod = await db.product.findUnique({ where: { sku: it.sku } });
    const total = it.qty * it.cost;
    p3total += total;
    await db.purchaseItem.create({
      data: {
        purchaseId: purchase3.id,
        productId: prod!.id,
        description: prod!.name,
        quantity: it.qty,
        receivedQty: 0,
        costPrice: it.cost,
        sellingPrice: prod!.sellingPrice,
        total,
      },
    });
  }
  await db.purchase.update({ where: { id: purchase3.id }, data: { total: p3total } });

  const purchase4 = await db.purchase.create({
    data: {
      number: "PUR-0004",
      supplierId: supCF.id,
      date: daysAgo(2),
      invoiceNumber: "CFN-2025-118",
      status: "PARTIALLY_RECEIVED",
      paymentStatus: "PAID",
      total: 1850000,
      userName: admin.name,
      userId: admin.id,
      notes: "1 unit CFMoto 675SR-R — in transit",
    },
  });
  const moto675 = await db.motorcycle.findUnique({ where: { vin: "LC6P675S1X00040051" } });
  await db.purchaseItem.create({
    data: {
      purchaseId: purchase4.id,
      motorcycleId: moto675!.id,
      description: "CFMoto 675SR-R Racing Red 2025",
      quantity: 1,
      receivedQty: 0,
      costPrice: 1850000,
      sellingPrice: 2299000,
      total: 1850000,
    },
  });

  // ---------- Sales (last 30 days) ----------
  const parts = await db.product.findMany({ where: { category: "PART" } });
  const accs = await db.product.findMany({ where: { category: "ACCESSORY" } });
  function pick<T>(arr: T[], i: number): T {
    return arr[i % arr.length];
  }

  async function createSale(opts: {
    n: number;
    days: number;
    items: { productSku?: string; motoVin?: string; qty: number; unitPrice: number; discount?: number }[];
    customerId?: string | null;
    walkInName?: string;
    type: string;
    user: { id: string; name: string };
    paymentStatus?: string;
    status?: string;
    method?: string;
  }) {
    const subtotal = opts.items.reduce((s, i) => s + i.qty * i.unitPrice, 0);
    const discountTotal = opts.items.reduce((s, i) => s + (i.discount ?? 0), 0);
    const total = subtotal - discountTotal;
    const number = `INV-${String(opts.n).padStart(4, "0")}`;
    const sale = await db.sale.create({
      data: {
        number,
        customerId: opts.customerId ?? null,
        walkInName: opts.walkInName ?? null,
        type: opts.type,
        date: daysAgo(opts.days, 11 + (opts.n % 6)),
        subtotal,
        discountTotal,
        total,
        paidAmount: opts.paymentStatus === "PAID" || !opts.paymentStatus ? total : 0,
        paymentStatus: opts.paymentStatus ?? "PAID",
        status: opts.status ?? "COMPLETED",
        userId: opts.user.id,
        userName: opts.user.name,
      },
    });
    for (const it of opts.items) {
      const prod = it.productSku ? await db.product.findUnique({ where: { sku: it.productSku } }) : null;
      const moto = it.motoVin ? await db.motorcycle.findUnique({ where: { vin: it.motoVin } }) : null;
      await db.saleItem.create({
        data: {
          saleId: sale.id,
          productId: prod?.id ?? null,
          motorcycleId: moto?.id ?? null,
          name: prod?.name ?? (moto ? `${moto!.brand} ${moto!.model} ${moto!.year}` : "Item"),
          sku: prod?.sku ?? moto?.vin ?? null,
          quantity: it.qty,
          unitPrice: it.unitPrice,
          discount: it.discount ?? 0,
          total: it.qty * it.unitPrice - (it.discount ?? 0),
        },
      });
      if (prod) {
        await db.inventoryMovement.create({
          data: {
            productId: prod.id,
            quantity: -it.qty,
            type: "SALE_OUT",
            reference: number,
            reason: "Sold to customer",
            userId: opts.user.id,
            userName: opts.user.name,
            createdAt: daysAgo(opts.days, 11 + (opts.n % 6)),
          },
        });
      }
    }
    const paid = opts.paymentStatus === "PAID" || !opts.paymentStatus ? total : 0;
    if (paid > 0) {
      await db.payment.create({
        data: {
          number: `PAY-${String(opts.n).padStart(4, "0")}`,
          saleId: sale.id,
          amount: paid,
          method: opts.method ?? "CASH",
          userId: opts.user.id,
          userName: opts.user.name,
          date: daysAgo(opts.days, 11 + (opts.n % 6)),
        },
      });
    }
    return sale;
  }

  await createSale({ n: 1, days: 28, items: [{ productSku: "OIL-MOT-1040-1L", qty: 2, unitPrice: 1550 }, { productSku: "FLT-OIL-CF450", qty: 1, unitPrice: 380 }], customerId: custIds[0], type: "PARTS", user: sales1 });
  await createSale({ n: 2, days: 27, items: [{ productSku: "ACC-VGA-CLF-LK", qty: 1, unitPrice: 4320 }], walkInName: "Walk-in Customer", type: "ACCESSORIES", user: sales2, method: "QR_WALLET" });
  await createSale({ n: 3, days: 24, items: [{ productSku: "DRV-KIT-KTM200", qty: 1, unitPrice: 5900 }, { productSku: "DRV-LUB-150", qty: 1, unitPrice: 520 }], customerId: custIds[3], type: "PARTS", user: sales1 });
  await createSale({ n: 4, days: 21, items: [{ productSku: "BAT-EXD-12V9", qty: 1, unitPrice: 3900 }], customerId: custIds[6], type: "PARTS", user: sales1, method: "BANK_TRANSFER" });
  await createSale({ n: 5, days: 18, items: [{ productSku: "ACC-GLV-FF-01", qty: 2, unitPrice: 1850 }, { productSku: "ACC-GLV-HF-01", qty: 1, unitPrice: 1250 }], customerId: custIds[4], type: "ACCESSORIES", user: sales2 });
  await createSale({ n: 6, days: 15, items: [{ productSku: "TYR-MRF-1107017", qty: 1, unitPrice: 4600 }, { productSku: "TUB-BTL-909019", qty: 1, unitPrice: 850 }], customerId: custIds[8], type: "PARTS", user: sales1 });
  await createSale({ n: 7, days: 12, items: [{ productSku: "OIL-GEN-2050-1L", qty: 3, unitPrice: 750 }, { productSku: "FLT-AIR-RE350", qty: 1, unitPrice: 560 }], customerId: custIds[13], type: "PARTS", user: sales2, method: "BANK_TRANSFER" });
  await createSale({ n: 8, days: 10, items: [{ productSku: "ACC-JKT-MSH-L", qty: 1, unitPrice: 6200 }, { productSku: "ACC-GRD-KE-01", qty: 1, unitPrice: 2200 }], customerId: custIds[5], type: "ACCESSORIES", user: sales1 });
  await createSale({ n: 9, days: 7, items: [{ productSku: "SPK-NGK-IR8", qty: 2, unitPrice: 650 }, { productSku: "OIL-MOT-1050-1L", qty: 1, unitPrice: 1320 }], customerId: custIds[9], type: "PARTS", user: sales2, method: "QR_WALLET" });
  await createSale({ n: 10, days: 5, items: [{ productSku: "ACC-COV-UNI", qty: 1, unitPrice: 1050 }, { productSku: "ACC-PHM-AL-01", qty: 1, unitPrice: 1400 }], walkInName: "Walk-in Customer", type: "ACCESSORIES", user: sales1 });
  await createSale({ n: 11, days: 3, items: [{ productSku: "BRK-PAD-RE350R", qty: 1, unitPrice: 980 }, { productSku: "CBL-CLU-RE350", qty: 1, unitPrice: 520 }], customerId: custIds[2], type: "PARTS", user: sales1 });
  await createSale({ n: 12, days: 1, items: [{ productSku: "ACC-STD-CHRM-EL", qty: 1, unitPrice: 5900 }, { productSku: "ACC-TKB-12L", qty: 1, unitPrice: 3600 }], customerId: custIds[10], type: "ACCESSORIES", user: sales2, method: "CARD" });
  await createSale({ n: 13, days: 0, items: [{ productSku: "OIL-MOT-1040-1L", qty: 1, unitPrice: 1550 }, { productSku: "FLT-OIL-KTM20", qty: 1, unitPrice: 420 }, { productSku: "SPK-NGK-CR8E", qty: 1, unitPrice: 380 }], customerId: custIds[7], type: "PARTS", user: sales1 });
  await createSale({ n: 14, days: 0, items: [{ productSku: "ACC-GLV-FF-01", qty: 1, unitPrice: 1850 }], walkInName: "Walk-in Customer", type: "ACCESSORIES", user: sales2 });
  // Motorcycle sale: Duke 200 to Rajesh Karki
  const duke = await db.motorcycle.findUnique({ where: { vin: "MD2GCNL1X00050062" } });
  await createSale({ n: 15, days: 32, items: [{ motoVin: "MD2GCNL1X00050062", qty: 1, unitPrice: 529900 }], customerId: custIds[0], type: "MOTORCYCLE", user: sales1, method: "BANK_TRANSFER" });

  // ---------- Job cards ----------
  async function createJob(opts: {
    n: number;
    days: number;
    customerId: string;
    motorcycleId?: string | null;
    bikeReg?: string;
    serviceType: string;
    status: string;
    complaints: string[];
    diagnosis?: string;
    work?: string[];
    parts?: { sku: string; qty: number }[];
    laborCharge: number;
    laborDesc?: string;
    technician?: { id: string; name: string };
    odometer?: number;
    generated?: boolean;
  }) {
    const cust = await db.customer.findUnique({ where: { id: opts.customerId } });
    const moto = opts.motorcycleId ? await db.motorcycle.findUnique({ where: { id: opts.motorcycleId } }) : null;
    let partsTotal = 0;
    const job = await db.jobCard.create({
      data: {
        number: `JC-${String(opts.n).padStart(4, "0")}`,
        customerId: opts.customerId,
        motorcycleId: opts.motorcycleId ?? null,
        bikeBrand: moto?.brand ?? null,
        bikeModel: moto?.model ?? null,
        bikeColor: moto?.color ?? null,
        bikeRegNumber: opts.bikeReg ?? moto?.regNumber ?? null,
        bikeChassis: moto?.vin ?? null,
        bikeEngine: moto?.engineNumber ?? null,
        date: daysAgo(opts.days, 9 + (opts.n % 5)),
        odometer: opts.odometer ?? null,
        serviceType: opts.serviceType,
        technicianId: opts.technician?.id ?? null,
        technicianName: opts.technician?.name ?? null,
        status: opts.status,
        complaints: JSON.stringify(opts.complaints),
        diagnosis: opts.diagnosis ?? null,
        workPerformed: JSON.stringify(opts.work ?? []),
        laborDesc: opts.laborDesc ?? null,
        laborCharge: opts.laborCharge,
        generated: opts.generated ?? false,
        completedAt: ["COMPLETED", "DELIVERED"].includes(opts.status) ? daysAgo(opts.days, 16) : null,
        deliveredAt: opts.status === "DELIVERED" ? daysAgo(opts.days, 17) : null,
      },
    });
    for (const p of opts.parts ?? []) {
      const prod = await db.product.findUnique({ where: { sku: p.sku } });
      const total = prod!.sellingPrice * p.qty;
      partsTotal += total;
      await db.jobCardPart.create({
        data: {
          jobId: job.id,
          productId: prod!.id,
          name: prod!.name,
          sku: prod!.sku,
          quantity: p.qty,
          unitPrice: prod!.sellingPrice,
          total,
          deducted: ["COMPLETED", "DELIVERED"].includes(opts.status),
        },
      });
      if (["COMPLETED", "DELIVERED"].includes(opts.status)) {
        await db.inventoryMovement.create({
          data: {
            productId: prod!.id,
            quantity: -p.qty,
            type: "SERVICE_USE",
            reference: job.number,
            reason: "Parts used in service",
            userId: serviceMgr.id,
            userName: serviceMgr.name,
            createdAt: daysAgo(opts.days, 15),
          },
        });
      }
    }
    const total = partsTotal + opts.laborCharge;
    await db.jobCard.update({
      where: { id: job.id },
      data: { partsTotal, total, paidAmount: ["COMPLETED", "DELIVERED"].includes(opts.status) ? total : 0 },
    });
    if (["COMPLETED", "DELIVERED"].includes(opts.status) && total > 0) {
      await db.payment.create({
        data: {
          number: `PAY-${String(100 + opts.n).padStart(4, "0")}`,
          jobCardId: job.id,
          amount: total,
          method: "CASH",
          userId: serviceMgr.id,
          userName: serviceMgr.name,
          date: daysAgo(opts.days, 16),
        },
      });
    }
    return job;
  }

  const tech = { id: technician.id, name: technician.name };
  const techMgr = { id: serviceMgr.id, name: serviceMgr.name };

  await createJob({ n: 1, days: 14, customerId: custIds[0], motorcycleId: soldDuke, bikeReg: "GA 2 PA 4521", serviceType: "PAID_SERVICE", status: "DELIVERED", complaints: ["Engine noise at high RPM", "Chain loose"], diagnosis: "Chain slack beyond limit, engine mount bolts slightly loose", work: ["Chain adjustment", "Engine mount tightening", "General inspection"], parts: [{ sku: "DRV-LUB-150", qty: 1 }], laborCharge: 850, laborDesc: "Chain service + inspection", technician: tech, odometer: 8420 });
  await createJob({ n: 2, days: 12, customerId: custIds[13], motorcycleId: deliveredHimalayan, bikeReg: "GA 3 CH 1102", serviceType: "FREE_SERVICE", status: "COMPLETED", complaints: ["First free service"], diagnosis: "Normal wear, no issues", work: ["Oil replacement", "Filter cleaning", "Chain lubrication", "Torque check"], parts: [{ sku: "OIL-GEN-2050-1L", qty: 2 }], laborCharge: 0, laborDesc: "Free service", technician: techMgr, odometer: 3150 });
  await createJob({ n: 3, days: 9, customerId: custIds[5], motorcycleId: null, bikeReg: "GA 5 KHA 2233", serviceType: "REPAIR", status: "DELIVERED", complaints: ["Electric starter not working", "Headlight dim"], diagnosis: "Battery dead, charging system OK", work: ["Battery replacement", "Terminal cleaning", "Charging test"], parts: [{ sku: "BAT-AMR-12V7", qty: 1 }], laborCharge: 400, laborDesc: "Battery replacement labor", technician: tech, odometer: 12750 });
  await createJob({ n: 4, days: 7, customerId: custIds[7], motorcycleId: null, bikeReg: "GA 1 JA 8871", serviceType: "PAID_SERVICE", status: "COMPLETED", complaints: ["Brake noise from front", "Poor mileage"], diagnosis: "Front brake pads worn out, tyre pressure incorrect", work: ["Front brake pad replacement", "Tyre pressure adjustment", "Brake cleaning"], parts: [{ sku: "BRK-PAD-EBCK390", qty: 1 }], laborCharge: 600, laborDesc: "Brake service", technician: tech, odometer: 15300 });
  await createJob({ n: 5, days: 4, customerId: custIds[3], motorcycleId: null, bikeReg: "GA 4 KHA 5510", serviceType: "OIL_CHANGE", status: "DELIVERED", complaints: ["Regular oil change"], work: ["Engine oil replacement", "Oil filter replacement"], parts: [{ sku: "OIL-MOT-1040-1L", qty: 1 }, { sku: "FLT-OIL-CF450", qty: 1 }], laborCharge: 300, laborDesc: "Oil change labor", technician: techMgr, odometer: 4320 });
  await createJob({ n: 6, days: 2, customerId: custIds[9], motorcycleId: null, bikeReg: "GA 2 CHA 1190", serviceType: "REPAIR", status: "WAITING_PARTS", complaints: ["Front fork oil leakage"], diagnosis: "Fork seal damaged, needs seal replacement", work: ["Fork seal ordered — awaiting parts"], laborCharge: 0, technician: tech, odometer: 20150 });
  await createJob({ n: 7, days: 1, customerId: custIds[6], motorcycleId: null, bikeReg: "GA 6 PA 3320", serviceType: "GENERAL_SERVICE", status: "IN_PROGRESS", complaints: ["General servicing", "Chain noise"], diagnosis: "Chain and sprocket wear visible", work: ["Ongoing — general service"], parts: [{ sku: "DRV-LUB-150", qty: 1 }], laborCharge: 850, laborDesc: "General service labor", technician: techMgr, odometer: 9840 });
  const jc8 = await createJob({ n: 8, days: 0, customerId: custIds[1], motorcycleId: null, bikeReg: "GA 3 PA 7742", serviceType: "REPAIR", status: "OPEN", complaints: ["Clutch hard to pull"], generated: false, laborCharge: 0, technician: tech, odometer: 11400 });
  const jc9 = await createJob({ n: 9, days: 0, customerId: custIds[11], motorcycleId: null, bikeReg: "GA 2 JA 4401", serviceType: "PAID_SERVICE", status: "OPEN", complaints: ["Brake adjustment", "Chain lubrication"], generated: false, laborCharge: 0 });

  // ---------- Appointments (today & upcoming) ----------
  async function createAppt(opts: { n: number; daysOffset: number; hour: number; customerId: string; motorcycleId?: string | null; bikeReg?: string; serviceType: string; status?: string; complaints?: string; jobCardId?: string }) {
    const cust = await db.customer.findUnique({ where: { id: opts.customerId } });
    return db.serviceAppointment.create({
      data: {
        number: `APPT-${String(opts.n).padStart(4, "0")}`,
        customerId: opts.customerId,
        motorcycleId: opts.motorcycleId ?? null,
        bikeRegNumber: opts.bikeReg ?? null,
        date: opts.daysOffset === 0 ? new Date(new Date().setHours(opts.hour, 0, 0, 0)) : (opts.daysOffset > 0 ? daysAhead(opts.daysOffset, opts.hour) : daysAgo(-opts.daysOffset, opts.hour)),
        timeSlot: `${String(opts.hour).padStart(2, "0")}:00`,
        serviceType: opts.serviceType,
        complaints: opts.complaints ?? null,
        status: opts.status ?? "SCHEDULED",
        jobCardId: opts.jobCardId ?? null,
      },
    });
  }
  await createAppt({ n: 1, daysOffset: 0, hour: 9, customerId: custIds[1], bikeReg: "GA 3 PA 7742", serviceType: "REPAIR", status: "CONFIRMED", complaints: "Clutch hard to pull", jobCardId: jc8.id });
  await createAppt({ n: 2, daysOffset: 0, hour: 11, customerId: custIds[11], bikeReg: "GA 2 JA 4401", serviceType: "PAID_SERVICE", status: "CONFIRMED", complaints: "Brake adjustment and chain lubrication", jobCardId: jc9.id });
  await createAppt({ n: 3, daysOffset: 0, hour: 13, customerId: custIds[0], bikeReg: "GA 2 PA 4521", serviceType: "GENERAL_SERVICE", status: "SCHEDULED", complaints: "20,000 km scheduled service" });
  await createAppt({ n: 4, daysOffset: 0, hour: 15, customerId: custIds[13], bikeReg: "GA 3 CH 1102", serviceType: "INSPECTION", status: "SCHEDULED", complaints: "Fleet bike periodic inspection" });
  await createAppt({ n: 5, daysOffset: 1, hour: 10, customerId: custIds[4], bikeReg: "GA 4 CH 9921", serviceType: "OIL_CHANGE", status: "SCHEDULED" });
  await createAppt({ n: 6, daysOffset: 1, hour: 12, customerId: custIds[8], bikeReg: "GA 1 KHA 6612", serviceType: "REPAIR", status: "SCHEDULED", complaints: "Rear tyre puncture" });
  await createAppt({ n: 7, daysOffset: 2, hour: 11, customerId: custIds[2], bikeReg: "GA 5 JA 2214", serviceType: "PAID_SERVICE", status: "SCHEDULED" });
  await createAppt({ n: 8, daysOffset: -3, hour: 11, customerId: custIds[7], bikeReg: "GA 1 JA 8871", serviceType: "PAID_SERVICE", status: "COMPLETED" });
  await createAppt({ n: 9, daysOffset: -1, hour: 10, customerId: custIds[3], bikeReg: "GA 4 KHA 5510", serviceType: "OIL_CHANGE", status: "COMPLETED" });

  // ---------- Notifications ----------
  const lowStockProducts = await db.product.findMany({ where: { stock: { lte: 4 }, category: "PART" } });
  await db.notification.create({
    data: {
      type: "DISCOUNT_APPROVAL",
      title: "Discount approval required",
      message: "A sale with discount above the limit is pending approval.",
      roles: "ADMIN",
    },
  });
  await db.notification.create({
    data: {
      type: "APPOINTMENT_TODAY",
      title: "Service appointments today",
      message: "4 service appointments are scheduled for today.",
      roles: "ADMIN,SERVICE",
    },
  });
  await db.notification.create({
    data: {
      type: "PURCHASE_RECEIVED",
      title: "Parts restock received",
      message: "PUR-0002 engine oil stock received from Motul Oil Distributor Nepal.",
      roles: "ADMIN,SERVICE",
      createdAt: daysAgo(9),
    },
  });
  await db.notification.create({
    data: {
      type: "MOTORCYCLE_SOLD",
      title: "Motorcycle sold",
      message: "KTM Duke 200 (VIN MD2GCNL1X00050062) sold to Rajesh Karki.",
      roles: "ADMIN,SALES",
      createdAt: daysAgo(32),
    },
  });
  for (const p of lowStockProducts.slice(0, 3)) {
    await db.notification.create({
      data: {
        type: "LOW_STOCK",
        title: "Low stock alert",
        message: `${p.name} (${p.sku}) is low on stock: ${p.stock} left (min ${p.minStock}).`,
        roles: "ADMIN,SERVICE",
        createdAt: daysAgo(1),
      },
    });
  }
  const outOfStock = await db.product.findMany({ where: { stock: 0 } });
  for (const p of outOfStock.slice(0, 2)) {
    await db.notification.create({
      data: {
        type: "OUT_OF_STOCK",
        title: "Out of stock",
        message: `${p.name} (${p.sku}) is out of stock.`,
        roles: "ADMIN,SERVICE",
        createdAt: daysAgo(2),
      },
    });
  }

  // ---------- Settings ----------
  const settings = [
    { key: "shop_name", value: "CF Motor" },
    { key: "shop_address", value: "Buddha Chowk, Pokhara, Nepal" },
    { key: "shop_phone", value: "061-560888" },
    { key: "currency", value: "NPR" },
    { key: "jobcard_gen_enabled", value: "true" },
    { key: "jobcard_gen_time", value: "10:00" },
    { key: "jobcard_gen_last_date", value: "" },
    { key: "sales_max_discount_percent", value: "10" },
    { key: "default_tax_percent", value: "0" },
    { key: "invoice_footer", value: "Thank you for your business! Warranty claims require original invoice." },
  ];
  for (const s of settings) {
    await db.setting.create({ data: s });
  }

  // Counters already used above start at next values
  await db.counter.upsert({ where: { key: "seq:INV" }, update: { value: 20 }, create: { key: "seq:INV", value: 20 } });
  await db.counter.upsert({ where: { key: "seq:JC" }, update: { value: 10 }, create: { key: "seq:JC", value: 10 } });
  await db.counter.upsert({ where: { key: "seq:PUR" }, update: { value: 5 }, create: { key: "seq:PUR", value: 5 } });
  await db.counter.upsert({ where: { key: "seq:PAY" }, update: { value: 120 }, create: { key: "seq:PAY", value: 120 } });
  await db.counter.upsert({ where: { key: "seq:APPT" }, update: { value: 10 }, create: { key: "seq:APPT", value: 10 } });

  console.log("Seed complete.");
  console.log("Users: admin/admin123, service/service123, sales/sales123, technician/tech123, sales2/sales123");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
