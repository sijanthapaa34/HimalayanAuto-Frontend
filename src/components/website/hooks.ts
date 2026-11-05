"use client";

// Website Management — React Query hooks, mutation helpers and small data utilities.
// Query keys follow the module contract:
//   ["website-overview"], ["website-motorcycles", filters], ["website-products", filters],
//   ["website-banners"], ["website-sections", page], ["website-settings"], ["website-inquiries", filters]

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, qs } from "@/lib/api";
import type {
  ColorOption,
  FeatureItem,
  GroupedSpecRow,
  SpecRow,
  WebsiteBanner,
  WebsiteInquiry,
  WebsiteMotorcycle,
  WebsiteOverviewStats,
  WebsiteProduct,
  WebsiteSection,
  WebsiteSetting,
} from "@/lib/types";

// ---------- data helpers ----------

/** Parse the JSON string column websiteImages into a clean array of URLs. */
export function parseImages(json: string | null | undefined): string[] {
  if (!json) return [];
  try {
    const arr = JSON.parse(json);
    return Array.isArray(arr)
      ? arr.filter((x): x is string => typeof x === "string" && x.trim() !== "")
      : [];
  } catch {
    return [];
  }
}

/** Parse the JSON string column websiteHighlights into a clean array of strings. */
export function parseHighlights(json: string | null | undefined): string[] {
  if (!json) return [];
  try {
    const arr = JSON.parse(json);
    return Array.isArray(arr)
      ? arr.filter((x): x is string => typeof x === "string" && x.trim() !== "")
      : [];
  } catch {
    return [];
  }
}

/** Parse a JSON string column into a typed array; invalid JSON or shapes yield []. */
export function parseJsonArray<T>(json: string | null | undefined, isItem: (x: unknown) => x is T): T[] {
  if (!json) return [];
  try {
    const arr = JSON.parse(json);
    return Array.isArray(arr) ? arr.filter(isItem) : [];
  } catch {
    return [];
  }
}

const isStr = (x: unknown): x is string => typeof x === "string";

/** Engine & performance rows ({label, value}). */
export function parseEngineSpecs(json: string | null | undefined): SpecRow[] {
  return parseJsonArray<SpecRow>(
    json,
    (x): x is SpecRow =>
      !!x && typeof x === "object" && isStr((x as SpecRow).label) && isStr((x as SpecRow).value)
  );
}

/** Feature & technology cards ({title, description}). */
export function parseFeatures(json: string | null | undefined): FeatureItem[] {
  return parseJsonArray<FeatureItem>(
    json,
    (x): x is FeatureItem =>
      !!x && typeof x === "object" && isStr((x as FeatureItem).title) && isStr((x as FeatureItem).description)
  );
}

/** Available colors ({name, hex, image?}). */
export function parseColors(json: string | null | undefined): ColorOption[] {
  return parseJsonArray<ColorOption>(
    json,
    (x): x is ColorOption =>
      !!x && typeof x === "object" && isStr((x as ColorOption).name) && isStr((x as ColorOption).hex)
  );
}

/** Technical specification rows ({group, label, value}). */
export function parseTechSpecs(json: string | null | undefined): GroupedSpecRow[] {
  return parseJsonArray<GroupedSpecRow>(
    json,
    (x): x is GroupedSpecRow =>
      !!x &&
      typeof x === "object" &&
      isStr((x as GroupedSpecRow).group) &&
      isStr((x as GroupedSpecRow).label) &&
      isStr((x as GroupedSpecRow).value)
  );
}

/** Best cover image for listing cards: listing photos first, then hero/gallery/lifestyle. */
export function listingCover(m: {
  websiteImages?: string | null;
  websiteHeroImage?: string | null;
  websiteDesignGallery?: string | null;
  websiteLifestyleImages?: string | null;
}): string | undefined {
  return (
    parseImages(m.websiteImages)[0] ??
    m.websiteHeroImage ??
    parseImages(m.websiteDesignGallery)[0] ??
    parseImages(m.websiteLifestyleImages)[0] ??
    undefined
  );
}

/** Base public price: override when set, otherwise the selling price. */
export function publicBasePrice(m: { sellingPrice: number; websitePrice?: number | null }): number {
  return m.websitePrice ?? m.sellingPrice;
}

/** Discount percent shown on the website listing (0-100). */
export function publicDiscountPercent(m: { websiteDiscountPercent?: number | null }): number {
  return Math.min(100, Math.max(0, m.websiteDiscountPercent ?? 0));
}

/** Final public price after the website discount percent is applied. */
export function publicPrice(m: {
  sellingPrice: number;
  websitePrice?: number | null;
  websiteDiscountPercent?: number | null;
}): number {
  const base = publicBasePrice(m);
  const pct = publicDiscountPercent(m);
  return Math.round(base * (1 - pct / 100));
}

// ---------- shared types ----------

export type WebsiteSectionPage = "HOME" | "ABOUT" | "CONTACT" | "SERVICES";

export interface WebsiteTopMotorcycle {
  id: string;
  brand: string;
  model: string;
  year: number;
  color: string;
  variant?: string | null;
  sellingPrice: number;
  websitePrice?: number | null;
  websiteDiscountPercent?: number;
  websiteStatus: string;
  websiteFeatured: boolean;
}

export interface WebsiteMotorcycleFilters {
  search?: string;
  status?: "PUBLISHED" | "UNPUBLISHED";
  featured?: boolean;
}

export interface WebsiteProductFilters {
  search?: string;
  category?: "PART" | "ACCESSORY";
  visible?: boolean;
}

export interface WebsiteInquiryFilters {
  status?: string;
  type?: string;
  search?: string;
}

export interface WebsiteInquiryCounts {
  NEW: number;
  CONTACTED: number;
  TEST_SCHEDULED: number;
  CONVERTED: number;
  CLOSED: number;
  total: number;
}

export const EMPTY_INQUIRY_COUNTS: WebsiteInquiryCounts = {
  NEW: 0,
  CONTACTED: 0,
  TEST_SCHEDULED: 0,
  CONVERTED: 0,
  CLOSED: 0,
  total: 0,
};

// ---------- queries ----------

export function useWebsiteOverview() {
  return useQuery({
    queryKey: ["website-overview"],
    queryFn: () =>
      api.get<{
        stats: WebsiteOverviewStats;
        recentInquiries: WebsiteInquiry[];
        topMotorcycles: WebsiteTopMotorcycle[];
      }>("/api/website/overview"),
  });
}

export function useWebsiteMotorcycles(filters: WebsiteMotorcycleFilters = {}) {
  return useQuery({
    queryKey: ["website-motorcycles", filters],
    queryFn: () =>
      api.get<{ items: WebsiteMotorcycle[] }>(
        `/api/website/motorcycles${qs({
          search: filters.search,
          status: filters.status,
          featured: filters.featured ? 1 : undefined,
        })}`
      ),
  });
}

export function useWebsiteProducts(filters: WebsiteProductFilters = {}) {
  return useQuery({
    queryKey: ["website-products", filters],
    queryFn: () =>
      api.get<{ items: WebsiteProduct[] }>(
        `/api/website/products${qs({
          search: filters.search,
          category: filters.category,
          visible: filters.visible === undefined ? undefined : filters.visible ? 1 : 0,
        })}`
      ),
  });
}

export function useBanners() {
  return useQuery({
    queryKey: ["website-banners"],
    queryFn: () => api.get<{ items: WebsiteBanner[] }>("/api/website/banners"),
  });
}

export function useSections(page: WebsiteSectionPage) {
  return useQuery({
    queryKey: ["website-sections", page],
    queryFn: () => api.get<{ items: WebsiteSection[] }>(`/api/website/sections?page=${page}`),
  });
}

export function useWebsiteSettings() {
  return useQuery({
    queryKey: ["website-settings"],
    queryFn: () => api.get<{ settings: WebsiteSetting }>("/api/website/settings"),
  });
}

export function useWebsiteInquiries(filters: WebsiteInquiryFilters = {}) {
  return useQuery({
    queryKey: ["website-inquiries", filters],
    queryFn: () =>
      api.get<{ items: WebsiteInquiry[]; counts: WebsiteInquiryCounts }>(
        `/api/website/inquiries${qs({
          status: filters.status,
          type: filters.type,
          search: filters.search,
        })}`
      ),
  });
}

// ---------- mutations ----------

export interface WebsiteMotorcyclePatch {
  id: string;
  websiteStatus?: "PUBLISHED" | "UNPUBLISHED";
  websiteFeatured?: boolean;
  websiteDescription?: string | null;
  websiteImages?: string[];
  websiteHighlights?: string[];
  websitePrice?: number | null;
  websiteDiscountPercent?: number;
  // Detail page sections
  websiteHeroImage?: string | null;
  websiteTagline?: string | null;
  websiteOverview?: string | null;
  websiteDesignGallery?: string[];
  websiteEngineSpecs?: SpecRow[];
  websiteFeatures?: FeatureItem[];
  websiteLifestyleImages?: string[];
  websiteColors?: ColorOption[];
  websiteTechSpecs?: GroupedSpecRow[];
}

export function useUpdateWebsiteMotorcycle() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: WebsiteMotorcyclePatch) =>
      api.patch<{ motorcycle: WebsiteMotorcycle }>("/api/website/motorcycles", payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["website-motorcycles"] });
      qc.invalidateQueries({ queryKey: ["website-overview"] });
    },
  });
}

export interface WebsiteProductPatch {
  id: string;
  websiteVisible?: boolean;
  websiteFeatured?: boolean;
  websiteDescription?: string | null;
  websiteImages?: string[];
  websitePrice?: number | null;
}

export function useUpdateWebsiteProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: WebsiteProductPatch) =>
      api.patch<{ product: WebsiteProduct }>("/api/website/products", payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["website-products"] });
      qc.invalidateQueries({ queryKey: ["website-overview"] });
    },
  });
}

/** Create (no id) or update (with id) a hero banner. */
export function useSaveBanner() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: Partial<WebsiteBanner> & { id?: string }) => {
      const { id, title, subtitle, imageUrl, ctaLabel, ctaView, sortOrder, active } = payload;
      if (id) {
        return api.patch<{ banner: WebsiteBanner }>("/api/website/banners", {
          id,
          title,
          subtitle,
          imageUrl,
          ctaLabel,
          ctaView,
          sortOrder,
          active,
        });
      }
      return api.post<{ banner: WebsiteBanner }>("/api/website/banners", {
        title,
        subtitle,
        imageUrl,
        ctaLabel,
        ctaView,
        sortOrder,
        active,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["website-banners"] });
      qc.invalidateQueries({ queryKey: ["website-overview"] });
    },
  });
}

export function useDeleteBanner() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.del<{ ok: boolean }>(`/api/website/banners?id=${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["website-banners"] });
      qc.invalidateQueries({ queryKey: ["website-overview"] });
    },
  });
}

/** Create (no id, requires key+page) or update (with id) a website section. */
export function useSaveSection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: Partial<WebsiteSection> & { id?: string }) => {
      const { id, key, page, title, body, imageUrl, ctaLabel, ctaView, sortOrder, published } =
        payload;
      if (id) {
        return api.patch<{ section: WebsiteSection }>("/api/website/sections", {
          id,
          title,
          body,
          imageUrl,
          ctaLabel,
          ctaView,
          sortOrder,
          published,
        });
      }
      return api.post<{ section: WebsiteSection }>("/api/website/sections", {
        key,
        page,
        title,
        body,
        imageUrl,
        ctaLabel,
        ctaView,
        sortOrder,
        published,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["website-sections"] });
      qc.invalidateQueries({ queryKey: ["website-overview"] });
    },
  });
}

export function useDeleteSection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.del<{ ok: boolean }>(`/api/website/sections?id=${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["website-sections"] });
      qc.invalidateQueries({ queryKey: ["website-overview"] });
    },
  });
}

export type WebsiteSettingsPatch = Partial<
  Pick<
    WebsiteSetting,
    "siteTitle" | "tagline" | "phone" | "email" | "address" | "facebook" | "instagram" | "sitePublished"
  >
>;

export function useUpdateWebsiteSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: WebsiteSettingsPatch) =>
      api.patch<{ settings: WebsiteSetting }>("/api/website/settings", payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["website-settings"] });
      qc.invalidateQueries({ queryKey: ["website-overview"] });
    },
  });
}

export function useUpdateWebsiteInquiry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: { id: string; status?: string; internalNotes?: string | null; handledBy?: string | null }) =>
      api.patch<{ inquiry: WebsiteInquiry }>("/api/website/inquiries", payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["website-inquiries"] });
      qc.invalidateQueries({ queryKey: ["website-overview"] });
    },
  });
}

export function useDeleteWebsiteInquiry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.del<{ ok: boolean }>(`/api/website/inquiries?id=${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["website-inquiries"] });
      qc.invalidateQueries({ queryKey: ["website-overview"] });
    },
  });
}

/** Invalidate every website query — used by the preview refresh button. */
export function useRefreshWebsite() {
  const qc = useQueryClient();
  return () => {
    for (const key of [
      "website-overview",
      "website-motorcycles",
      "website-products",
      "website-banners",
      "website-sections",
      "website-settings",
      "website-inquiries",
    ]) {
      qc.invalidateQueries({ queryKey: [key] });
    }
  };
}
