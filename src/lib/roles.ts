// Role mapping between the internal roles (ADMIN/SERVICE/SALES) used across the
// app and the API role slugs exposed by the auth contract (OWNER/MANAGER/
// SALESPERSON/SERVICEPERSON). Safe to import from both client and server code.

import type { AuthUser, Role } from "./types";

/** API role slugs (the values returned in `user.roles[]` and JWT `roles` claim) */
export const API_ROLE_SLUGS = {
  OWNER: "OWNER",
  MANAGER: "MANAGER",
  SALESPERSON: "SALESPERSON",
  SERVICEPERSON: "SERVICEPERSON",
} as const;

/** Internal role -> API slug(s). ADMIN maps to OWNER (top-level account). */
export function toApiRoles(role: string): string[] {
  switch (role) {
    case "ADMIN":
      return [API_ROLE_SLUGS.OWNER];
    case "SALES":
      return [API_ROLE_SLUGS.SALESPERSON];
    case "SERVICE":
      return [API_ROLE_SLUGS.SERVICEPERSON];
    default:
      return [];
  }
}

/** JWT `roles` claim format used by the auth service, e.g. "ROLE_OWNER" */
export function toJwtRolesClaim(role: string): string {
  return toApiRoles(role)
    .map((r) => `ROLE_${r}`)
    .join(",");
}

/**
 * API slug(s) -> internal Role. Legacy values (ADMIN/SALES/SERVICE) pass
 * through so old persisted sessions keep working.
 */
export function fromApiRoles(roles?: string[] | null): Role | null {
  if (!roles || roles.length === 0) return null;
  const set = new Set(roles.map((r) => String(r).trim().toUpperCase()));
  if (set.has("OWNER") || set.has("MANAGER") || set.has("ADMIN")) return "ADMIN";
  if (set.has("SALESPERSON") || set.has("SALES")) return "SALES";
  if (set.has("SERVICEPERSON") || set.has("SERVICE")) return "SERVICE";
  return null;
}

/**
 * Normalize the auth-service user object (data.user from /api/auth/login)
 * into the internal AuthUser shape the app uses everywhere.
 */
export function normalizeAuthUser(u: {
  id: string;
  email: string;
  fullName?: string | null;
  phone?: string | null;
  roles?: string[];
  permissions?: string[];
  lastLoginAt?: string | null;
}): AuthUser {
  const role = fromApiRoles(u.roles) ?? "SALES"; // least privilege on unknown roles
  const fullName = u.fullName?.trim() || u.email;
  return {
    id: u.id,
    username: u.email.split("@")[0] || u.email,
    email: u.email,
    name: fullName,
    fullName,
    role,
    phone: u.phone ?? null,
    permissions: Array.isArray(u.permissions) ? u.permissions : [],
    roles: Array.isArray(u.roles) ? u.roles : [],
    lastLoginAt: u.lastLoginAt ?? null,
  };
}
