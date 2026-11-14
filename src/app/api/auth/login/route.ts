import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { createHash } from "crypto";
import { ACCESS_TOKEN_TTL_SEC, REFRESH_TOKEN_TTL_SEC, signToken } from "@/lib/server/jwt";
import { toApiRoles, toJwtRolesClaim } from "@/lib/roles";

function hash(pw: string) {
  return createHash("sha256").update(`cfmotor:${pw}`).digest("hex");
}

function fail(error: string, status: number) {
  return NextResponse.json(
    { success: false, error, timestamp: new Date().toISOString() },
    { status }
  );
}

// POST /api/auth/login
// Body: { email, password }  (legacy { username, password } still accepted)
// Response: { success, data: { accessToken, refreshToken, user }, timestamp }
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const identifier = (body.email ?? body.username ?? "") as string;
    const password = body.password as string;
    if (!identifier || !password) {
      return fail("Email and password are required", 400);
    }

    const id = identifier.trim().toLowerCase();
    const user = await db.user.findFirst({
      where: { OR: [{ email: id }, { username: id }] },
    });
    if (!user || user.password !== hash(password)) {
      return fail("Invalid email or password", 401);
    }
    if (!user.active) {
      return fail("This account has been deactivated. Contact the administrator.", 403);
    }

    // Record login time
    const lastLoginAt = new Date();
    await db.user.update({ where: { id: user.id }, data: { lastLoginAt } });

    const claims = {
      subject: user.id,
      email: user.email,
      roles: toJwtRolesClaim(user.role),
    };
    const access = signToken({ ...claims, tokenType: "access", ttlSec: ACCESS_TOKEN_TTL_SEC });
    const refresh = signToken({ ...claims, tokenType: "refresh", ttlSec: REFRESH_TOKEN_TTL_SEC });

    let permissions: string[] = [];
    try {
      permissions = JSON.parse(user.permissions || "[]");
    } catch {
      permissions = [];
    }

    return NextResponse.json({
      success: true,
      data: {
        accessToken: access.token,
        refreshToken: refresh.token,
        user: {
          id: user.id,
          email: user.email,
          fullName: user.name,
          phone: user.phone,
          roles: toApiRoles(user.role),
          permissions,
          lastLoginAt: lastLoginAt.toISOString(),
        },
      },
      timestamp: new Date().toISOString(),
    });
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Login failed", 500);
  }
}
