import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyToken } from "@/lib/server/jwt";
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

/** Load a user record into the server auth shape. Returns null if missing/inactive. */
async function loadUser(id: string): Promise<ServerAuthUser | null> {
  const user = await db.user.findUnique({ where: { id } });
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

/**
 * Extract the authenticated user. Accepted credentials, in order:
 *   1. Authorization: Bearer <JWT access token> (auth service contract)
 *   2. x-user-id header (internal service calls)
 */
export async function getAuthUser(req: NextRequest): Promise<ServerAuthUser | null> {
  const authHeader = req.headers.get("authorization");
  if (authHeader?.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    const payload = token ? verifyToken(token) : null;
    if (payload && payload.token_type === "access") {
      return loadUser(payload.sub);
    }
    return null;
  }

  const userId = req.headers.get("x-user-id");
  if (!userId) return null;
  return loadUser(userId);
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
