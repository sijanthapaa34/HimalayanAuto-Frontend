import { api } from "../api";
import type { Brand, CatalogModel, CatalogSpec, CatalogVariant } from "../types";

export interface CreateBrandRequest {
  name: string;
  logoUrl?: string;
  description?: string;
  displayOrder?: number;
}

export interface CreateModelRequest {
  brandSlug: string;
  name: string;
  modelYear: number;
  displacement: number;
  category: string;
  warranty?: string;
  description?: string;
  websiteDescription?: string;
  isActive: boolean;
  isPublished: boolean;
}

export interface UpdateBrandRequest {
  name?: string;
  logoUrl?: string;
  description?: string;
  displayOrder?: number;
  isActive?: boolean;
}

export interface CreateVariantRequest {
  modelId: string;
  name: string;
  color: string;
  colorHex?: string;
  priceNpr: number;
  sellingPrice?: number;
  isPublished: boolean;
  displayOrder?: number;
  specifications: CatalogSpec[];
}

export interface UpdateVariantRequest {
  name?: string;
  color?: string;
  colorHex?: string;
  priceNpr?: number;
  sellingPrice?: number;
  isPublished?: boolean;
  displayOrder?: number;
}

export const catalogApi = {
  brands: () => api.get<Brand[]>("/api/catalog/brands"),
  createBrand: (b: CreateBrandRequest) => api.post<Brand>("/api/catalog/brands", b),
  updateBrand: (slug: string, b: UpdateBrandRequest) =>
    api.put<Brand>(`/api/catalog/brands/${encodeURIComponent(slug)}`, b),
  deleteBrand: (slug: string) =>
    api.del<void>(`/api/catalog/brands/${encodeURIComponent(slug)}`),

  models: () => api.get<CatalogModel[]>("/api/catalog/models"),
  createModel: (m: CreateModelRequest) => api.post<CatalogModel>("/api/catalog/models", m),

  variants: (modelSlug?: string) =>
    api.get<CatalogVariant[]>(
      modelSlug
        ? `/api/catalog/variants/${encodeURIComponent(modelSlug)}`
        : "/api/catalog/variants",
    ),
  createVariant: (v: CreateVariantRequest) =>
    api.post<CatalogVariant>("/api/catalog/variants", v),
  updateVariant: (id: string, v: UpdateVariantRequest) =>
    api.post<CatalogVariant>(`/api/catalog/variants/${encodeURIComponent(id)}/update`, v),
  brandOptions: () => api.get<Record<string, string>>("/api/catalog/brands/options"),
  modelOptions: (brandSlug: string) =>
    api.get<Record<string, string>>(`/api/catalog/models/by-brand/${encodeURIComponent(brandSlug)}`),
  modelBySlug: (slug: string) =>
    api.get<CatalogModel>(`/api/catalog/models/${slug}`),
};

export function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : "Something went wrong";
}