// Maps Spring Boot role slugs to the role labels used by the existing UI.

import type { AuthUser, Role, RoleSlug } from "./types";

/** Normalize the API role list to the supported RBAC role. */
export function fromApiRoles(roles?: RoleSlug[] | null): Role | null {
  if (!roles || roles.length === 0) return null;
  const set = new Set(roles);
  if (set.has("ADMIN")) return "ADMIN";
  if (set.has("SALES")) return "SALES";
  if (set.has("SERVICE")) return "SERVICE";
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
  roles?: RoleSlug[];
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
    lastLoginAt: u.lastLoginAt ?? null,
  };
}
