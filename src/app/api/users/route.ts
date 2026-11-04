import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth, isErr, serverError, badRequest } from "@/lib/server/auth";
import { createHash } from "crypto";

function hash(pw: string) {
  return createHash("sha256").update(`cfmotor:${pw}`).digest("hex");
}

// GET /api/users — staff list (ADMIN only)
export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN"]);
  if (isErr(auth)) return auth.error;
  try {
    const users = await db.user.findMany({ orderBy: { createdAt: "asc" } });
    return NextResponse.json({
      items: users.map((u) => ({
        id: u.id,
        username: u.username,
        email: u.email,
        name: u.name,
        role: u.role,
        phone: u.phone,
        permissions: u.permissions,
        active: u.active,
        createdAt: u.createdAt,
      })),
    });
  } catch (e) {
    return serverError(e);
  }
}

// POST /api/users — create staff account (ADMIN only)
export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN"]);
  if (isErr(auth)) return auth.error;
  try {
    const body = await req.json();
    const { username, email, password, name, role, phone, permissions } = body as {
      username?: string;
      email?: string;
      password?: string;
      name?: string;
      role?: string;
      phone?: string;
      permissions?: string[];
    };
    if (!username || !email || !password || !name || !role) {
      return badRequest("Username, email, password, name and role are required");
    }
    if (!["ADMIN", "SERVICE", "SALES"].includes(role)) {
      return badRequest("Invalid role");
    }
    const exists = await db.user.findFirst({
      where: { OR: [{ username: username.toLowerCase() }, { email: email.toLowerCase() }] },
    });
    if (exists) return badRequest("A user with that username or email already exists");
    const user = await db.user.create({
      data: {
        username: username.toLowerCase().trim(),
        email: email.toLowerCase().trim(),
        password: hash(password),
        name,
        role,
        phone,
        permissions: JSON.stringify(permissions ?? []),
      },
    });
    return NextResponse.json({ user: { id: user.id, username: user.username } });
  } catch (e) {
    return serverError(e);
  }
}

// PATCH /api/users?id=xxx — update staff account (ADMIN only)
export async function PATCH(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN"]);
  if (isErr(auth)) return auth.error;
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return badRequest("User id required");
    const body = await req.json();
    const { name, role, phone, permissions, active, password } = body as {
      name?: string;
      role?: string;
      phone?: string;
      permissions?: string[];
      active?: boolean;
      password?: string;
    };
    if (role && !["ADMIN", "SERVICE", "SALES"].includes(role)) return badRequest("Invalid role");
    // Guard: an admin cannot deactivate their own account
    if (active === false && id === auth.user.id) {
      return badRequest("You cannot deactivate your own account");
    }
    const data: Record<string, unknown> = {};
    if (name !== undefined) data.name = name;
    if (role !== undefined) data.role = role;
    if (phone !== undefined) data.phone = phone;
    if (permissions !== undefined) data.permissions = JSON.stringify(permissions);
    if (active !== undefined) data.active = active;
    if (password) data.password = hash(password);
    const user = await db.user.update({ where: { id }, data });
    return NextResponse.json({ user: { id: user.id, active: user.active } });
  } catch (e) {
    return serverError(e);
  }
}
