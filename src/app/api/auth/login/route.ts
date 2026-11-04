import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { createHash } from "crypto";

function hash(pw: string) {
  return createHash("sha256").update(`cfmotor:${pw}`).digest("hex");
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { username, password } = body as { username?: string; password?: string };
    if (!username || !password) {
      return NextResponse.json({ error: "Username and password are required" }, { status: 400 });
    }
    const user = await db.user.findFirst({
      where: {
        OR: [{ username: username.trim().toLowerCase() }, { email: username.trim().toLowerCase() }],
      },
    });
    if (!user || user.password !== hash(password)) {
      return NextResponse.json({ error: "Invalid username or password" }, { status: 401 });
    }
    if (!user.active) {
      return NextResponse.json(
        { error: "This account has been deactivated. Contact the administrator." },
        { status: 403 }
      );
    }
    return NextResponse.json({
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        name: user.name,
        role: user.role,
        phone: user.phone,
        permissions: JSON.parse(user.permissions || "[]"),
      },
    });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Login failed" }, { status: 500 });
  }
}
