import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  ACCESS_TOKEN_TTL_SEC,
  REFRESH_TOKEN_TTL_SEC,
  signToken,
  verifyToken,
} from "@/lib/server/jwt";
import { toApiRoles, toJwtRolesClaim } from "@/lib/roles";

function fail(error: string, status: number) {
  return NextResponse.json(
    { success: false, error, timestamp: new Date().toISOString() },
    { status }
  );
}

// POST /api/auth/refresh
// Body: { refreshToken }
// Returns a fresh access + refresh token pair for a still-valid session.
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const token = typeof body.refreshToken === "string" ? body.refreshToken : "";
    if (!token) return fail("refreshToken is required", 400);

    const payload = verifyToken(token);
    if (!payload || payload.token_type !== "refresh") {
      return fail("Invalid or expired refresh token", 401);
    }

    const user = await db.user.findUnique({ where: { id: payload.sub } });
    if (!user || !user.active) {
      return fail("Account no longer active", 401);
    }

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
          lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
        },
      },
      timestamp: new Date().toISOString(),
    });
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Token refresh failed", 500);
  }
}
