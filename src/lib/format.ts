// Formatting helpers for Himalayan Auto Nexus

export function formatNPR(amount: number | null | undefined): string {
  const n = typeof amount === "number" && isFinite(amount) ? amount : 0;
  return "Rs. " + n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

export function formatDate(date: string | Date | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export function formatDateTime(date: string | Date | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  if (isNaN(d.getTime())) return "—";
  return (
    d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) +
    ", " +
    d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
  );
}

export function formatNepalDate(date: string | Date | null | undefined): string {
  if (!date) return "—";
  const parsed = typeof date === "string" ? new Date(date) : date;
  if (isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kathmandu",
  });
}

export function formatNepalDateTime(date: string | Date | null | undefined): string {
  if (!date) return "—";
  const parsed = typeof date === "string" ? new Date(date) : date;
  if (isNaN(parsed.getTime())) return "—";
  return (
    parsed.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "Asia/Kathmandu",
    }) +
    ", " +
    parsed.toLocaleTimeString("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Kathmandu",
    })
  );
}

export function timeAgo(date: string | Date | null | undefined): string {
  if (!date) return "";
  const d = typeof date === "string" ? new Date(date) : date;
  const diff = Date.now() - d.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return formatDate(d);
}

/** Human label for status keys like IN_STOCK -> In Stock */
export function humanize(status: string | null | undefined): string {
  if (!status) return "—";
  return status
    .toLowerCase()
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/** Compute final selling price given product discount config */
export function productFinalPrice(p: {
  sellingPrice: number;
  discountType: string;
  discountValue: number;
}): number {
  if (p.discountType === "PERCENT") {
    return Math.max(0, p.sellingPrice - (p.sellingPrice * p.discountValue) / 100);
  }
  if (p.discountType === "FIXED") {
    return Math.max(0, p.sellingPrice - p.discountValue);
  }
  return p.sellingPrice;
}

/** Stock status of a product */
export function stockStatus(p: { stock: number; minStock: number; status: string }): string {
  if (p.status === "DISCONTINUED") return "DISCONTINUED";
  if (p.status === "ARCHIVED") return "ARCHIVED";
  if (p.stock <= 0) return "OUT_OF_STOCK";
  if (p.stock <= p.minStock) return "LOW_STOCK";
  return "IN_STOCK";
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}
