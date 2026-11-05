import type { AuthUser } from "./types";

/** Permission keys used across the system */
export const PERMISSION_KEYS = [
  "view_cost",          // see supplier cost price & profit figures
  "view_profit",        // see profit reports
  "apply_discount",     // apply discounts in POS
  "adjust_stock",       // manual stock adjustments
  "manage_users",       // staff management (admin only by default)
  "approve_discounts",  // approve pending discount sales
  "record_payments",    // record payments
  "website_visibility", // manage what appears on the public website (listings visibility & website info)
  "website_publish",    // publish website content: banners, homepage sections, pages & site settings
] as const;

export type PermissionKey = (typeof PERMISSION_KEYS)[number];

const DEFAULTS: Record<string, string[]> = {
  ADMIN: [
    "view_cost",
    "view_profit",
    "apply_discount",
    "adjust_stock",
    "manage_users",
    "approve_discounts",
    "record_payments",
    "website_visibility",
    "website_publish",
  ],
  SERVICE: ["adjust_stock", "record_payments", "website_visibility"],
  SALES: ["apply_discount", "record_payments"],
};

export function effectivePermissions(user: { role: string; permissions?: string[] | string } | null): string[] {
  if (!user) return [];
  const base = DEFAULTS[user.role] ?? [];
  let extra: string[] = [];
  if (Array.isArray(user.permissions)) extra = user.permissions;
  else if (typeof user.permissions === "string") {
    try {
      extra = JSON.parse(user.permissions);
    } catch {
      extra = [];
    }
  }
  return Array.from(new Set([...base, ...extra]));
}

export function can(user: AuthUser | null, permission: string): boolean {
  if (!user) return false;
  if (user.role === "ADMIN") return true;
  return effectivePermissions(user).includes(permission);
}

export function canViewCost(user: AuthUser | null): boolean {
  return can(user, "view_cost");
}

export function canViewProfit(user: AuthUser | null): boolean {
  return can(user, "view_profit");
}

/** May manage which products/listings appear on the public website + their public info */
export function canManageWebsiteVisibility(user: AuthUser | null): boolean {
  return can(user, "website_visibility");
}

/** May publish website content: banners, homepage sections, pages & site settings */
export function canPublishWebsite(user: AuthUser | null): boolean {
  return can(user, "website_publish");
}

/** Which module views each role may access */
export const ROLE_VIEWS: Record<string, string[]> = {
  ADMIN: ["*"],
  SERVICE: [
    "dashboard",
    "inventory",
    "motorcycles",
    "product-details",
    "motorcycle-details",
    "movements",
    "purchases",
    "purchase-details",
    "suppliers",
    "customers",
    "customer-details",
    "workshop",
    "jobcards",
    "jobcard-details",
    "appointments",
    "sales",
    "invoice-details",
    "payments",
    "reports",
    "notifications",
    // Website Management (limited, visibility-level access)
    "website",
    "website-motorcycles",
    "website-products",
    "website-inquiries",
  ],
  SALES: [
    "dashboard",
    "motorcycles",
    "motorcycle-details",
    "inventory",
    "product-details",
    "customers",
    "customer-details",
    "pos",
    "sales",
    "invoice-details",
    "payments",
    "jobcards",
    "jobcard-details",
    "notifications",
    "reports",
  ],
};

export function canAccessView(user: AuthUser | null, view: string): boolean {
  if (!user) return false;
  const views = ROLE_VIEWS[user.role] ?? [];
  return views.includes("*") || views.includes(view);
}
