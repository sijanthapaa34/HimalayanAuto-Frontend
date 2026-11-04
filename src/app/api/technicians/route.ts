import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth, isErr, serverError } from "@/lib/server/auth";

// GET /api/technicians — active SERVICE users for technician assignment dropdowns
export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN", "SERVICE"]);
  if (isErr(auth)) return auth.error;
  try {
    const users = await db.user.findMany({
      where: { role: "SERVICE", active: true },
      select: { id: true, name: true, role: true },
      orderBy: { name: "asc" },
    });
    return NextResponse.json({ items: users });
  } catch (e) {
    return serverError(e);
  }
}
