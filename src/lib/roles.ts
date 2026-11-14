// Maps Spring Boot role slugs to the role labels used by the existing UI.

import type { AuthUser, Role } from "./types";

/**
 * Spring Boot role slugs -> internal UI role. Preserve the raw slugs on
 * AuthUser.roles so authorization checks can distinguish OWNER from MANAGER.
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
  const role = fromApiRoles(u.roles) ?? "UNKNOWN";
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
