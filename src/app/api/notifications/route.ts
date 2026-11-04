import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth, isErr, serverError } from "@/lib/server/auth";

// GET /api/notifications — notifications visible to the current user's role
export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (isErr(auth)) return auth.error;
  try {
    const role = auth.user.role;
    const rolesFilter = role === "ADMIN" ? ["ADMIN", "SERVICE", "SALES"] : [role, "ALL"];
    const notifications = await db.notification.findMany({
      where: {
        OR: rolesFilter.map((r) => ({ roles: { contains: r } })),
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    const unread = notifications.filter((n) => !n.read).length;
    return NextResponse.json({ items: notifications, unread });
  } catch (e) {
    return serverError(e);
  }
}

// PATCH /api/notifications — mark one or all as read
export async function PATCH(req: NextRequest) {
  const auth = await requireAuth(req);
  if (isErr(auth)) return auth.error;
  try {
    const body = await req.json();
    if (body.id) {
      await db.notification.update({ where: { id: body.id }, data: { read: true } });
    } else if (body.markAll) {
      const role = auth.user.role;
      const rolesFilter = role === "ADMIN" ? ["ADMIN", "SERVICE", "SALES"] : [role, "ALL"];
      await db.notification.updateMany({
        where: { OR: rolesFilter.map((r) => ({ roles: { contains: r } })) },
        data: { read: true },
      });
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return serverError(e);
  }
}
