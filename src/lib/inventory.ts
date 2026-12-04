import type {
  InventoryItemListResponse,
  InventoryItemRecord,
  InventoryItemResponse,
  Product,
} from "./types";

type AttributeMap = Record<string, unknown>;

function isAttributeMap(value: unknown): value is AttributeMap {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function getAttributes(
  value: string | Record<string, unknown> | null | undefined
): Record<string, unknown> {
  if (!value) return {};

  if (typeof value === "object") {
    return value;
  }

  try {
    const parsed: unknown = JSON.parse(value);

    if (
      parsed !== null &&
      typeof parsed === "object" &&
      !Array.isArray(parsed)
    ) {
      return parsed as Record<string, unknown>;
    }

    return {};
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

export function inventoryListToProduct(item: InventoryItemListResponse): Product {
  return {
    id: item.id,
    name: item.name,
    sku: item.sku,
    barcode: null,
    size: item.size,
    category: "PART",
    subCategory: null,
    brand: item.brandName,
    unit: "pcs",
    compatibleBrands: "[]",
    compatibleModels: "[]",
    costPrice: item.costPrice,
    sellingPrice: item.sellingPrice,
    discountType: "NONE",
    discountValue: 0,
    minSellingPrice: null,
    stock: item.qtyOnHand,
    minStock: item.minStock,
    location: item.location ?? null,
    status: item.statusCategories.includes("OUT_OF_STOCK")
      ? "OUT_OF_STOCK"
      : item.statusCategories.includes("LOW_STOCK")
        ? "LOW_STOCK"
        : "IN_STOCK",
    supplierId: null,
    createdAt: "",
    websiteVisible: false,
  };
}

export function inventoryDetailToProduct(item: InventoryItemResponse): Product {
  const attributes = getAttributes(item.attributes);
  return {
    id: item.id,
    name: item.name,
    sku: item.sku,
    barcode: item.barcode,
    size: item.size,
    category: item.itemType === "ACCESSORY" ? "ACCESSORY" : "PART",
    subCategory: item.subcategoryName,
    brand: item.brandName,
    warrantyMonths: item.warrantyMonths,
    description: item.description,
    unit: stringAttribute(attributes, "unit", "pcs"),
    compatibleBrands: JSON.stringify(
      (item.compatibilities ?? []).map((compatibility) => compatibility.modelName),
    ),
    compatibleModels: "[]",
    costPrice: item.costPrice,
    sellingPrice: item.sellingPrice,
    discountType: stringAttribute(attributes, "discountType", "NONE"),
    discountValue: numberAttribute(attributes, "discountValue"),
    minSellingPrice: item.minPrice,
    stock: item.qtyOnHand,
    minStock: item.minStock,
    location: item.location,
    status: item.isPublished ? "ACTIVE" : "ARCHIVED",
    supplierId: item.defaultSupplierId,
    createdAt: item.createdAt,
    websiteVisible: item.isPublished,
    websiteDescription: stringAttribute(attributes, "websiteDescription") || null,
    websiteImages: jsonArrayAttribute(attributes, "websiteImages"),
    websitePrice: item.sellingPrice,
  };
} 
