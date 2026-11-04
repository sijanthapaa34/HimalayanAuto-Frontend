import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import type { Role } from "@/lib/types";

export interface ServerAuthUser {
  id: string;
  username: string;
  email: string;
  name: string;
  role: Role;
  phone: string | null;
  permissions: string[];
}

/** Extract the authenticated user from the x-user-id header. Returns null if invalid. */
export async function getAuthUser(req: NextRequest): Promise<ServerAuthUser | null> {
  const userId = req.headers.get("x-user-id");
  if (!userId) return null;
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user || !user.active) return null;
  let perms: string[] = [];
  try {
    perms = JSON.parse(user.permissions || "[]");
  } catch {
    perms = [];
  }
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    name: user.name,
    role: user.role as Role,
    phone: user.phone,
    permissions: perms,
  };
}

/** Require an authenticated user, optionally with one of the given roles. Returns user or throws a Response. */
export async function requireAuth(
  req: NextRequest,
  roles?: Role[]
): Promise<{ user: ServerAuthUser } | { error: NextResponse }> {
  const user = await getAuthUser(req);
  if (!user) {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  if (roles && roles.length > 0 && !roles.includes(user.role)) {
    return { error: NextResponse.json({ error: "Forbidden: insufficient role" }, { status: 403 }) };
  }
  return { user };
}

export function isErr<T>(r: { user: T } | { error: NextResponse }): r is { error: NextResponse } {
  return (r as { error?: NextResponse }).error !== undefined;
}

export function unauthorized() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

export function forbidden(msg = "Forbidden") {
  return NextResponse.json({ error: msg }, { status: 403 });
}

export function badRequest(msg: string) {
  return NextResponse.json({ error: msg }, { status: 400 });
}

export function notFound(msg = "Not found") {
  return NextResponse.json({ error: msg }, { status: 404 });
}

export function serverError(e: unknown) {
  const message = e instanceof Error ? e.message : "Internal server error";
  return NextResponse.json({ error: message }, { status: 500 });
}
