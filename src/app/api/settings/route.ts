import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth, isErr, serverError, forbidden } from "@/lib/server/auth";
import { getSettings } from "@/lib/server/utils";

// GET /api/settings — all settings (all roles need read for basic config)
export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (isErr(auth)) return auth.error;
  try {
    const settings = await getSettings();
    return NextResponse.json({ settings });
  } catch (e) {
    return serverError(e);
  }
}

// PATCH /api/settings — update settings (ADMIN only)
export async function PATCH(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN"]);
  if (isErr(auth)) return auth.error;
  try {
    const body = await req.json();
    const entries: [string, string][] = Object.entries(body as Record<string, string>);
    for (const [key, value] of entries) {
      await db.setting.upsert({
        where: { key },
        update: { value: String(value) },
        create: { key, value: String(value) },
      });
    }
    const settings = await getSettings();
    return NextResponse.json({ settings });
  } catch (e) {
    return serverError(e);
  }
}
