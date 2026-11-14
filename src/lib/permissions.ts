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

const PERMISSION_ALIASES: Record<string, string[]> = {
  view_cost: ["inventory.read_cost", "motorcycles.read"],
  view_profit: ["reports.view_financial"],
  apply_discount: ["sales.apply_discount"],
  adjust_stock: ["inventory.adjust_stock"],
  manage_users: ["users.manage"],
  approve_discounts: ["sales.approve_discount"],
  record_payments: ["payments.record"],
  website_visibility: ["website.visibility"],
  website_publish: ["website.publish"],
};

const VIEW_PERMISSIONS: Partial<Record<string, string[]>> = {
  dashboard: ["daily_log.read", "reports.view_operational"],
  inventory: ["inventory.read", "inventory.read_cost"],
  motorcycles: ["motorcycles.read", "motorcycles.read_public"],
  "motorcycle-details": ["motorcycles.read", "motorcycles.read_public"],
  "product-details": ["inventory.read", "inventory.read_cost"],
  movements: ["inventory.view_movements", "inventory.read"],
  purchases: ["purchasing.read"],
  "purchase-details": ["purchasing.read"],
  suppliers: ["suppliers.manage"],
  customers: ["customers.read"],
  "customer-details": ["customers.read"],
  workshop: ["service.read"],
  jobcards: ["service.read"],
  "jobcard-details": ["service.read"],
  appointments: ["service.read"],
  pos: ["sales.create"],
  sales: ["sales.read"],
  "invoice-details": ["sales.read"],
  payments: ["payments.record"],
  reports: ["reports.view_operational", "reports.view_financial"],
};

function permissionsFor(user: { permissions?: string[] | string }): string[] {
  if (Array.isArray(user.permissions)) return user.permissions;
  if (typeof user.permissions === "string") {
    try {
      const parsed: unknown = JSON.parse(user.permissions);
      return Array.isArray(parsed) ? parsed.filter((p): p is string => typeof p === "string") : [];
    } catch {
      return [];
    }
  }
  return [];
}

function hasPermission(user: AuthUser, permission: string): boolean {
  const permissions = new Set(permissionsFor(user));
  return [permission, ...(PERMISSION_ALIASES[permission] ?? [])].some((key) => permissions.has(key));
};

export function effectivePermissions(user: { role: string; permissions?: string[] | string } | null): string[] {
  return user ? permissionsFor(user) : [];
}

export function can(user: AuthUser | null, permission: string): boolean {
  if (!user) return false;
  if (user.roles?.includes("OWNER")) return true;
  return hasPermission(user, permission);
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
  if (user.roles?.includes("OWNER")) return true;
  const apiRoles = user.roles ?? [];
  if (apiRoles.length > 0) {
    if (apiRoles.includes("MANAGER") && ["dashboard", "settings"].includes(view)) return true;
    if (view === "settings") return false;
    if (view === "users" || view.startsWith("website")) return false;
    return (VIEW_PERMISSIONS[view] ?? []).some((permission) => permissionsFor(user).includes(permission));
  }
  const views = ROLE_VIEWS[user.role] ?? [];
  return views.includes("*") || views.includes(view);
}
