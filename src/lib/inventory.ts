import type { InventoryItemRecord, Product } from "./types";

type AttributeMap = Record<string, unknown>;

function isAttributeMap(value: unknown): value is AttributeMap {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function getAttributes(raw?: string | null): AttributeMap {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return isAttributeMap(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function stringAttribute(attributes: AttributeMap, key: string, fallback = ""): string {
  const value = attributes[key];
  return typeof value === "string" ? value : fallback;
}

function numberAttribute(attributes: AttributeMap, key: string, fallback = 0): number {
  const value = attributes[key];
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function jsonArrayAttribute(attributes: AttributeMap, key: string): string {
  const value = attributes[key];
  return Array.isArray(value) ? JSON.stringify(value) : "[]";
}

export function toProduct(item: InventoryItemRecord): Product {
  const attributes = getAttributes(item.attributes);
  const category = item.itemType === "ACCESSORY" ? "ACCESSORY" : "PART";

  return {
    id: item.id,
    name: item.name,
    sku: item.sku,
    color: stringAttribute(attributes, "color") || null,
    barcode: item.barcode ?? null,
    category,
    subCategory: stringAttribute(attributes, "subCategory") || item.categoryName || null,
    brand: item.brand ?? null,
    size: stringAttribute(attributes, "size") || null,
    material: stringAttribute(attributes, "material") || null,
    warrantyMonths: item.warrantyMonths ?? null,
    description: item.description ?? null,
    unit: stringAttribute(attributes, "unit", "pcs"),
    compatibleBrands: jsonArrayAttribute(attributes, "compatibleBrands"),
    compatibleModels: jsonArrayAttribute(attributes, "compatibleModels"),
    costPrice: item.costPrice,
    sellingPrice: item.sellingPrice,
    discountType: stringAttribute(attributes, "discountType", "NONE"),
    discountValue: numberAttribute(attributes, "discountValue"),
    minSellingPrice: item.minPrice ?? null,
    stock: item.qtyOnHand,
    minStock: item.minStock,
    location: item.location ?? null,
    status: stringAttribute(attributes, "status", item.isPublished ? "ACTIVE" : "ARCHIVED"),
    supplierId: item.defaultSupplierId ?? null,
    createdAt: item.createdAt,
    websiteVisible: item.isPublished,
    websiteDescription: stringAttribute(attributes, "websiteDescription") || null,
    websiteImages: jsonArrayAttribute(attributes, "websiteImages"),
    websitePrice: item.sellingPrice,
  };
}
