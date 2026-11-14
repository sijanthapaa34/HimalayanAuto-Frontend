// Minimal HS256 JWT implementation (sign + verify) using node:crypto.
// Matches the HimalayanAuto auth contract:
//   iss  = "himalayanauto-cfmoto"
//   aud  = ["himalayanauto-api"]
//   claims: sub, email, roles ("ROLE_OWNER"), token_type ("access"|"refresh"),
//           jti, iat, exp  — access token 1h, refresh token 7d.

import { createHmac, randomUUID, timingSafeEqual } from "crypto";

const SECRET = process.env.JWT_SECRET || "himalayanauto-cfmoto-jwt-secret";
const ISSUER = "himalayanauto-cfmoto";
const AUDIENCE = ["himalayanauto-api"];

export const ACCESS_TOKEN_TTL_SEC = 60 * 60; // 1 hour
export const REFRESH_TOKEN_TTL_SEC = 7 * 24 * 60 * 60; // 7 days

export type TokenType = "access" | "refresh";

export interface JwtPayload {
  sub: string;
  email: string;
  roles: string;
  token_type: TokenType;
  jti: string;
  iss: string;
  aud: string[];
  iat: number;
  exp: number;
}

function b64url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function b64urlDecode(input: string): Buffer {
  const pad = input.length % 4 === 0 ? "" : "=".repeat(4 - (input.length % 4));
  return Buffer.from(input.replace(/-/g, "+").replace(/_/g, "/") + pad, "base64");
}

function hmacSign(data: string): string {
  return b64url(createHmac("sha256", SECRET).update(data).digest());
}

export function signToken(opts: {
  subject: string;
  email: string;
  roles: string;
  tokenType: TokenType;
  ttlSec: number;
}): { token: string; payload: JwtPayload } {
  const iat = Math.floor(Date.now() / 1000);
  const payload: JwtPayload = {
    sub: opts.subject,
    email: opts.email,
    roles: opts.roles,
    token_type: opts.tokenType,
    jti: randomUUID(),
    iss: ISSUER,
    aud: AUDIENCE,
    iat,
    exp: iat + opts.ttlSec,
  };
  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64url(JSON.stringify(payload));
  const signature = hmacSign(`${header}.${body}`);
  return { token: `${header}.${body}.${signature}`, payload };
}

/** Verify signature, expiry, issuer and audience. Returns the payload or null. */
export function verifyToken(token: string): JwtPayload | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [header, body, signature] = parts;
  const expected = hmacSign(`${header}.${body}`);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  let payload: JwtPayload;
  try {
    payload = JSON.parse(b64urlDecode(body).toString("utf8")) as JwtPayload;
  } catch {
    return null;
  }
  if (!payload || typeof payload !== "object") return null;
  if (payload.iss !== ISSUER) return null;
  const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!AUDIENCE.some((a) => aud.includes(a))) return null;
  if (typeof payload.exp !== "number" || payload.exp * 1000 < Date.now()) return null;
  if (payload.token_type !== "access" && payload.token_type !== "refresh") return null;
  return payload;
}
