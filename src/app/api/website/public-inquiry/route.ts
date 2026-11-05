import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { badRequest, serverError } from "@/lib/server/auth";
import { nextNumber, notify } from "@/lib/server/utils";

const INQUIRY_TYPES = ["TEST_RIDE", "PRICE_QUOTE", "GENERAL", "SERVICE_BOOKING"];

// POST /api/website/public-inquiry — submit an inquiry from the public website (NO AUTH)
// Body: { type, name, phone, email?, message?, motorcycleId?, productId? }
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const type = typeof body.type === "string" ? body.type : "";
    if (!INQUIRY_TYPES.includes(type)) {
      return badRequest("Please select a valid inquiry type");
    }
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (name.length < 2 || name.length > 80) {
      return badRequest("Name must be between 2 and 80 characters");
    }
    const phone = typeof body.phone === "string" ? body.phone.trim() : "";
    if (!/^[0-9+\-() ]{7,20}$/.test(phone) || !/[0-9]/.test(phone)) {
      return badRequest("Please enter a valid phone number");
    }

    let email: string | null = null;
    if (body.email !== undefined && body.email !== null && body.email !== "") {
      if (typeof body.email !== "string") return badRequest("Please enter a valid email address");
      const candidate: string = body.email;
      email = candidate.trim();
      if (!email.includes("@") || email.length > 120) {
        return badRequest("Please enter a valid email address");
      }
    }

    let message: string | null = null;
    if (body.message !== undefined && body.message !== null && body.message !== "") {
      if (typeof body.message !== "string") return badRequest("Message must be text");
      const candidate: string = body.message;
      message = candidate.trim();
      if (message.length > 1000) return badRequest("Message must be at most 1000 characters");
    }

    // Referenced items must actually be published on the website.
    let motorcycleId: string | null = null;
    if (body.motorcycleId) {
      const motorcycle = await db.motorcycle.findUnique({ where: { id: String(body.motorcycleId) } });
      if (!motorcycle || motorcycle.websiteStatus !== "PUBLISHED") {
        return badRequest("Motorcycle not available");
      }
      motorcycleId = motorcycle.id;
    }
    let productId: string | null = null;
    if (body.productId) {
      const product = await db.product.findUnique({ where: { id: String(body.productId) } });
      if (!product || !product.websiteVisible) {
        return badRequest("Product not available");
      }
      productId = product.id;
    }

    const number = await nextNumber("INQ");
    let inquiry;
    try {
      inquiry = await db.websiteInquiry.create({
        data: {
          number,
          type,
          name,
          phone,
          email,
          message,
          motorcycleId,
          productId,
          source: "WEBSITE",
        },
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      if (msg.includes("Unique constraint")) {
        return badRequest("Could not submit your inquiry, please try again");
      }
      throw e;
    }

    await notify({
      type: "NEW_INQUIRY",
      title: "New website inquiry",
      message: `${type.replace("_", " ")} from ${name} (${phone})`,
      roles: ["ADMIN", "SERVICE"],
      refType: "WEBSITE_INQUIRY",
      refId: inquiry.id,
    });

    return NextResponse.json({ ok: true, number }, { status: 201 });
  } catch (e) {
    return serverError(e);
  }
}

// Every other method is rejected — this is a submit-only public endpoint.
export async function GET() {
  return NextResponse.json({ error: "Method not allowed" }, { status: 405 });
}
export async function PUT() {
  return NextResponse.json({ error: "Method not allowed" }, { status: 405 });
}
export async function PATCH() {
  return NextResponse.json({ error: "Method not allowed" }, { status: 405 });
}
export async function DELETE() {
  return NextResponse.json({ error: "Method not allowed" }, { status: 405 });
}
