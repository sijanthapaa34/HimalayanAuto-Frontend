"use client";

// Product create/edit dialog — Spare Parts & Accessories.

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { api, qs } from "@/lib/api";
import { getAttributes, inventoryDetailToProduct, toProduct } from "@/lib/inventory";
import { productFinalPrice, formatNPR } from "@/lib/format";
import type {
  InventoryItemRecord,
  InventoryItemResponse,
  Product,
  Supplier,
} from "@/lib/types";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Separator } from "@/components/ui/separator";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";


interface FormState {
  name: string;
  sku: string;
  manufacturerPartNo: string;
  barcode: string;
  category: string;
  subCategory: string;
  brand: string;
  brandSlug: string;
  brandIsNew: boolean;
  brandLogoUrl: string;
  brandDescription: string;
  brandDisplayOrder: string;
  warrantyMonths: string;
  unit: string;
  description: string;
  supplierId: string;
  compatibleBrands: string[];
  status: string;
  costPrice: string;
  sellingPrice: string;
  discountType: string;
  discountValue: string;
  minSellingPrice: string;
  stock: string;
  stockAdjustmentReason: string;
  minStock: string;
  maxStock: string;
  location: string;
  secondaryLocation: string;
  categorySlug: string;
  subcategorySlug: string;
  variants: VariantForm[];
  attributes: AttributeRow[];
}

interface VariantForm {
  key: string;
  color: string;
  colorHex: string;
  size: string;
  barcode: string;
  stock: string;
  costPrice: string;
  sellingPrice: string;
  minPrice: string;
}

interface AttributeRow {
  key: string;
  name: string;
  value: string;
}

let variantKeySequence = 0;
let attributeKeySequence = 0;

function nextVariantKey() {
  variantKeySequence += 1;
  return `color-${variantKeySequence}`;
}

function nextAttributeKey() {
  attributeKeySequence += 1;
  return `attribute-${attributeKeySequence}`;
}

function generatedVariantSku(prefix: string, color: string) {
  const normalizedPrefix = prefix
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]+/g, "-")
    .replace(/^-|-$/g, "");

  const suffix = color
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  return suffix ? `${normalizedPrefix}-${suffix}` : "";
}

function parseAttributeValue(value: string): string | number | boolean {
  const trimmed = value.trim();

  if (/^(true|false)$/i.test(trimmed)) {
    return trimmed.toLowerCase() === "true";
  }

  if (/^-?\d+(?:\.\d+)?$/.test(trimmed)) {
    return Number(trimmed);
  }

  return trimmed;
}

function emptyForm(defaultCategory: string): FormState {
  const category =
    defaultCategory === "ACCESSORY" ? "ACCESSORY" : "SPARE_PART";

  return {
    name: "",
    sku: "",
    manufacturerPartNo: "",
    barcode: "",
    category,
    subCategory: "",
    brand: "",
    brandSlug: "",
    brandIsNew: false,
    brandLogoUrl: "",
    brandDescription: "",
    brandDisplayOrder: "",
    warrantyMonths: "",
    unit: "pcs",
    description: "",
    supplierId: "",
    compatibleBrands: [],
    status: "ACTIVE",
    costPrice: "",
    sellingPrice: "",
    discountType: "NONE",
    discountValue: "0",
    minSellingPrice: "",
    stock: "0",
    stockAdjustmentReason: "",
    minStock: "5",
    maxStock: "",
    location: "",
    secondaryLocation: "",
    categorySlug: "",
    subcategorySlug: "",
    variants: [
      {
        key: "color-initial",
        color: "",
        colorHex: "",
        size: "",
        barcode: "",
        stock: "0",
        costPrice: "",
        sellingPrice: "",
        minPrice: "",
      },
    ],
    attributes: [],
  };
}

export function ProductFormDialog({
  open,
  onOpenChange,
  product,
  defaultCategory = "SPARE_PART",
  onSaved,
  purchaseMode = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product?: Product | null;
  defaultCategory?: "SPARE_PART" | "ACCESSORY";
  onSaved?: (product: Product) => void;
  purchaseMode?: boolean;
}) {
  const qc = useQueryClient();

  const [form, setForm] = useState<FormState>(
    emptyForm(defaultCategory),
  );

  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [newBrandOpen, setNewBrandOpen] = useState(false);
  const [newBrandName, setNewBrandName] = useState("");
  const [newBrandLogoUrl, setNewBrandLogoUrl] = useState("");
  const [newBrandDescription, setNewBrandDescription] = useState("");
  const [newBrandDisplayOrder, setNewBrandDisplayOrder] = useState("");

  useEffect(() => {
    if (!open) return;

    const resetTimer = window.setTimeout(() => {
      if (product) {
        let brands: string[] = [];

        try {
          brands = JSON.parse(product.compatibleBrands || "[]");
        } catch {
          brands = [];
        }

        setForm({
          name: product.name,
          sku: product.sku,
          manufacturerPartNo: product.sku,
          barcode: product.barcode ?? "",
          category:
            product.category === "ACCESSORY"
              ? "ACCESSORY"
              : "SPARE_PART",
          subCategory: product.subCategory ?? "",
          brand: product.brand ?? "",
          brandSlug: "",
          brandIsNew: false,
          brandLogoUrl: "",
          brandDescription: "",
          brandDisplayOrder: "",
          warrantyMonths:
            product.warrantyMonths == null
              ? ""
              : String(product.warrantyMonths),
          unit: product.unit,
          description: product.description ?? "",
          supplierId: product.supplierId ?? "",
          compatibleBrands: brands,
          status: product.status,
          costPrice: String(product.costPrice ?? 0),
          sellingPrice: String(product.sellingPrice ?? 0),
          discountType: product.discountType,
          discountValue: String(product.discountValue ?? 0),
          minSellingPrice:
            product.minSellingPrice != null
              ? String(product.minSellingPrice)
              : "",
          stock: String(product.stock),
          stockAdjustmentReason: "",
          minStock: String(product.minStock),
          maxStock: "",
          location: product.location ?? "",
          secondaryLocation: "",
          categorySlug:
            product.category === "ACCESSORY"
              ? "accessories"
              : "spare-parts",
          subcategorySlug: "",
          variants: [
            {
              key: nextVariantKey(),
              color: product.color ?? "",
              colorHex: "",
              size: product.size ?? "",
              barcode: product.barcode ?? "",
              stock: String(product.stock),
              costPrice: String(product.costPrice ?? 0),
              sellingPrice: String(product.sellingPrice ?? 0),
              minPrice:
                product.minSellingPrice != null
                  ? String(product.minSellingPrice)
                  : "",
            },
          ],
          attributes: [],
        });
      } else {
        setForm(emptyForm(defaultCategory));
      }

      setErrors({});
    }, 0);

    return () => window.clearTimeout(resetTimer);
  }, [open, product?.id, defaultCategory]);

const suppliersQ = useQuery({
  queryKey: ["suppliers"],
  queryFn: () =>
    api.get<{
      content: Supplier[];
      totalPages: number;
      totalElements: number;
      number: number;
      size: number;
    }>("/api/suppliers"),
});

  const brandsQ = useQuery({
    queryKey: ["inventory-brands", form.category],
    queryFn: () =>
      api.get<Record<string, string>>(
        `/api/inventory/brands?itemType=${encodeURIComponent(form.category)}`,
      ),
    enabled: open && !product,
  });

  const categoriesQ = useQuery({
    queryKey: ["inventory-categories", form.category],
    queryFn: () =>
      api.get<Record<string, string>>(
        `/api/inventory/categories${qs({ itemType: form.category })}`,
      ),
    enabled: open && !product,
  });

  const subcategoriesQ = useQuery({
    queryKey: [
      "inventory-subcategories",
      form.category,
      form.categorySlug,
    ],
    queryFn: () =>
      api.get<Record<string, string>>(
        `/api/inventory/categories/${encodeURIComponent(
          form.categorySlug,
        )}/subcategories${qs({ itemType: form.category })}`,
      ),
    enabled: open && !product && !!form.categorySlug,
  });

  const set = <K extends keyof FormState>(
    key: K,
    value: FormState[K],
  ) => {
    setForm((current) => ({
      ...current,
      [key]: value,
    }));
  };

  const updateVariant = (
    key: string,
    patch: Partial<VariantForm>,
  ) => {
    setForm((current) => ({
      ...current,
      variants: current.variants.map((variant) =>
        variant.key === key
          ? { ...variant, ...patch }
          : variant,
      ),
    }));
  };

  const addVariant = () => {
    setForm((current) => ({
      ...current,
      variants: [
        ...current.variants,
        {
          key: nextVariantKey(),
          color: "",
          colorHex: "",
          size: "",
          barcode: "",
          stock: "0",
          costPrice: "",
          sellingPrice: "",
          minPrice: "",
        },
      ],
    }));
  };

  const removeVariant = (key: string) => {
    setForm((current) => ({
      ...current,
      variants: current.variants.filter(
        (variant) => variant.key !== key,
      ),
    }));
  };

  const addAttribute = () => {
    setForm((current) => ({
      ...current,
      attributes: [
        ...current.attributes,
        {
          key: nextAttributeKey(),
          name: "",
          value: "",
        },
      ],
    }));
  };

  const updateAttribute = (
    key: string,
    patch: Partial<AttributeRow>,
  ) => {
    setForm((current) => ({
      ...current,
      attributes: current.attributes.map((attribute) =>
        attribute.key === key
          ? { ...attribute, ...patch }
          : attribute,
      ),
    }));
  };

  const removeAttribute = (key: string) => {
    setForm((current) => ({
      ...current,
      attributes: current.attributes.filter(
        (attribute) => attribute.key !== key,
      ),
    }));
  };

  function openNewBrandDialog() {
    setNewBrandName("");
    setNewBrandLogoUrl("");
    setNewBrandDescription("");
    setNewBrandDisplayOrder("");

    setErrors((current) => ({
      ...current,
      brand: "",
    }));

    setNewBrandOpen(true);
  }

  function cancelNewBrand() {
    setNewBrandOpen(false);
    setNewBrandName("");
    setNewBrandLogoUrl("");
    setNewBrandDescription("");
    setNewBrandDisplayOrder("");
  }

  function saveNewBrand() {
    const name = newBrandName.trim();

    if (!name) {
      setErrors((current) => ({
        ...current,
        brand: "Brand is required",
      }));
      return;
    }

    if (name.length > 100) {
      setErrors((current) => ({
        ...current,
        brand: "Brand name cannot exceed 100 characters",
      }));
      return;
    }

    if (
      newBrandDisplayOrder !== "" &&
      (!Number.isInteger(Number(newBrandDisplayOrder)) ||
        Number(newBrandDisplayOrder) < 0)
    ) {
      toast.error("Display order must be a whole number of 0 or more");
      return;
    }

    setErrors((current) => ({
      ...current,
      brand: "",
    }));

    setForm((current) => ({
      ...current,
      brand: name,
      brandSlug: "",
      brandIsNew: true,
      brandLogoUrl: newBrandLogoUrl.trim(),
      brandDescription: newBrandDescription.trim(),
      brandDisplayOrder: newBrandDisplayOrder,
    }));

    setNewBrandOpen(false);
  }

  const selling = Number(form.sellingPrice) || 0;
  const discountValue = Number(form.discountValue) || 0;

  const finalPrice = productFinalPrice({
    sellingPrice: selling,
    discountType: form.discountType,
    discountValue,
  });

  const cost = Number(form.costPrice) || 0;
  const profit = finalPrice - cost;
  const margin = finalPrice > 0
    ? (profit / finalPrice) * 100
    : 0;

  async function save() {
    const errs: Record<string, string> = {};

    if (!form.name.trim()) {
      errs.name = "Name is required";
    }

    if (!form.sku.trim()) {
      errs.sku = "SKU is required";
    }

    if (!product && !form.brand.trim()) {
      errs.brand = "Brand is required";
    }

    if (!product && !form.categorySlug) {
      errs.category = "Category is required";
    }

    if (!product && !form.subCategory.trim()) {
      errs.subCategory = "Sub-category is required";
    }

    if (!product) {
      const attributeNames = new Set<string>();

      form.attributes.forEach((attribute) => {
        const name = attribute.name.trim();

        if (!name) {
          errs[`attribute-name-${attribute.key}`] =
            "Attribute name is required";
        }

        if (
          name &&
          attributeNames.has(name.toLowerCase())
        ) {
          errs[`attribute-name-${attribute.key}`] =
            "Attribute names must be unique";
        }

        if (name) {
          attributeNames.add(name.toLowerCase());
        }
      });
    }

    if (!product && form.sku.trim().length > 20) {
      errs.sku = "SKU prefix cannot exceed 20 characters";
    }

    if (
      !product &&
      form.manufacturerPartNo.trim().length > 60
    ) {
      errs.manufacturerPartNo =
        "Manufacturer part number cannot exceed 60 characters";
    }

    if (form.location.trim().length > 40) {
      errs.location = "Location cannot exceed 40 characters";
    }

    if (
      product &&
      (!Number.isInteger(Number(form.stock)) || Number(form.stock) < 0)
    ) {
      errs.stock = "Stock must be a whole number of 0 or more";
    }

    if (
      product &&
      (Number(form.stock) !== product.stock ||
        form.location.trim() !== (product.location ?? "").trim()) &&
      !form.stockAdjustmentReason.trim()
    ) {
      errs.stockAdjustmentReason =
        "Enter a reason for changing stock or location";
    }

    if (product && form.stockAdjustmentReason.length > 100) {
      errs.stockAdjustmentReason = "Reason cannot exceed 100 characters";
    }

    if (product && (!Number.isFinite(cost) || cost < 0)) {
      errs.costPrice = "Enter a valid cost price";
    }

    if (
      !product &&
      form.secondaryLocation.trim().length > 40
    ) {
      errs.secondaryLocation =
        "Secondary location cannot exceed 40 characters";
    }

    if (
      form.minStock !== "" &&
      (!Number.isInteger(Number(form.minStock)) ||
        Number(form.minStock) < 0)
    ) {
      errs.minStock =
        "Min stock must be a whole number of 0 or more";
    }

    if (
      !product &&
      form.maxStock !== "" &&
      (!Number.isInteger(Number(form.maxStock)) ||
        Number(form.maxStock) < 0)
    ) {
      errs.maxStock =
        "Max stock must be a whole number of 0 or more";
    }

    if (
      product &&
      form.sellingPrice !== "" &&
      (isNaN(Number(form.sellingPrice)) ||
        Number(form.sellingPrice) < 0)
    ) {
      errs.sellingPrice = "Enter a valid price";
    }

    if (
      form.discountType === "PERCENT" &&
      discountValue > 100
    ) {
      errs.discountValue =
        "Percent discount cannot exceed 100";
    }

    if (
      form.warrantyMonths !== "" &&
      (!Number.isInteger(Number(form.warrantyMonths)) ||
        Number(form.warrantyMonths) < 0)
    ) {
      errs.warrantyMonths =
        "Enter a whole number of months, 0 or more";
    }

    if (!product) {
      if (form.variants.length === 0) {
        errs.variants = "Add at least one color variant";
      }

      const variantIdentities = new Set<string>();

      form.variants.forEach((variant) => {
        const color = variant.color.trim();

        if (!color) {
          errs[`color-${variant.key}`] = "Color is required";
        }

        if (
          form.category === "ACCESSORY" &&
          !variant.size.trim()
        ) {
          errs[`size-${variant.key}`] = "Size is required";
        }

        if (
          variant.colorHex.trim() &&
          !/^#[0-9A-Fa-f]{6}$/.test(variant.colorHex.trim())
        ) {
          errs[`colorHex-${variant.key}`] =
            "Use hex format such as #000000";
        }

        if (variant.barcode.trim().length > 48) {
          errs[`barcode-${variant.key}`] =
            "Barcode cannot exceed 48 characters";
        }

        const normalizedColor = color.toLocaleLowerCase();

        const variantIdentity =
          form.category === "ACCESSORY"
            ? `${normalizedColor}:${variant.size
                .trim()
                .toLocaleLowerCase()}`
            : normalizedColor;

        if (
          color &&
          variantIdentities.has(variantIdentity)
        ) {
          errs[`color-${variant.key}`] =
            "Each color and size combination must be unique";
        }

        variantIdentities.add(variantIdentity);

        const sizeSuffix =
          form.category === "ACCESSORY"
            ? variant.size
                .trim()
                .toUpperCase()
                .replace(/[^A-Z0-9]+/g, "-")
                .replace(/^-|-$/g, "")
            : "";

        const baseSku = generatedVariantSku(
          form.sku,
          color,
        );

        const sku = sizeSuffix
          ? `${baseSku}-${sizeSuffix}`
          : baseSku;

        if (sku.length > 48) {
          errs[`color-${variant.key}`] =
            "Generated SKU exceeds 48 characters";
        }

        // Starting quantity is only relevant when creating
        // a product directly from Inventory Management.
        // Purchase-created products must start with zero stock.
        if (!purchaseMode) {
          const quantity = Number(variant.stock);

          if (
            !Number.isInteger(quantity) ||
            quantity < 0
          ) {
            errs[`stock-${variant.key}`] =
              "Enter a whole quantity of 0 or more";
          }
        }

        for (const [field, value] of [
          ["cost", variant.costPrice],
          ["selling", variant.sellingPrice],
        ] as const) {
          if (
            value === "" ||
            !Number.isFinite(Number(value)) ||
            Number(value) < 0
          ) {
            errs[`${field}-${variant.key}`] =
              "Enter a valid price";
          }
        }

        if (
          form.minSellingPrice !== "" &&
          Number(form.minSellingPrice) >
            Number(variant.sellingPrice)
        ) {
          errs[`selling-${variant.key}`] =
            "Minimum selling price cannot exceed selling price";
        }
      });
    }

    setErrors(errs);

    if (Object.keys(errs).length > 0) {
      toast.error("Please fix the highlighted fields");
      return;
    }

    setSaving(true);

    try {
      if (product) {
        const currentItem = await api.get<InventoryItemResponse>(
          `/api/inventory/${product.id}`,
        );
        const updated = await api.put<InventoryItemResponse>(
          `/api/inventory/${product.id}`,
          {
            name: form.name.trim(),
            manufacturerPartNo: currentItem.manufacturerPartNo,
            barcode: form.barcode.trim(),
            minStock: Number(form.minStock) || 0,
            maxStock: currentItem.maxStock,
            location: form.location,
            secondaryLocation: currentItem.secondaryLocation,
            warrantyMonths:
              form.warrantyMonths === ""
                ? null
                : Number(form.warrantyMonths),
            description: form.description,
            attributes: JSON.stringify({
              ...getAttributes(currentItem.attributes),
              unit: form.unit.trim() || "pcs",
              compatibleBrands: form.compatibleBrands,
              discountType: form.discountType,
              discountValue: Number(form.discountValue) || 0,
              status: form.status,
            }),
            defaultSupplierId:
              form.supplierId || currentItem.defaultSupplierId,
            isPublished: form.status === "ACTIVE",
            costPrice: cost,
            sellingPrice: Number(form.sellingPrice) || 0,
            minPrice:
              form.minSellingPrice === ""
                ? null
                : Number(form.minSellingPrice),
            clearMinPrice: form.minSellingPrice === "",
            qtyOnHand: Number(form.stock),
            stockAdjustmentReason: form.stockAdjustmentReason.trim(),
          },
        );

        toast.success("Product updated");

        qc.invalidateQueries({ queryKey: ["products"] });
        qc.invalidateQueries({ queryKey: ["product"] });
        qc.invalidateQueries({ queryKey: ["inventory"] });
        qc.invalidateQueries({ queryKey: ["movements"] });
        qc.invalidateQueries({ queryKey: ["website-products"] });
        qc.invalidateQueries({ queryKey: ["website-overview"] });

        onSaved?.(inventoryDetailToProduct(updated));
      } else {
        const attributes = Object.fromEntries(
          form.attributes
            .filter((attribute) => attribute.name.trim())
            .map((attribute) => [
              attribute.name.trim(),
              parseAttributeValue(attribute.value),
            ]),
        );

        const created = await api.post<InventoryItemRecord[]>(
          "/api/inventory",
          {
            brand: {
              name: form.brand.trim(),
              logoUrl:
                form.brandIsNew && form.brandLogoUrl
                  ? form.brandLogoUrl
                  : null,
              description:
                form.brandIsNew && form.brandDescription
                  ? form.brandDescription
                  : null,
              displayOrder:
                form.brandIsNew &&
                form.brandDisplayOrder !== ""
                  ? Number(form.brandDisplayOrder)
                  : null,
            },

            category: {
              itemType: form.category,
              slug: form.categorySlug,
            },

            subcategory: {
              slug: form.subcategorySlug,
            },

            product: {
              name: form.name.trim(),
              manufacturerPartNo:
                form.manufacturerPartNo.trim() ||
                form.sku.trim(),
              minStock: Number(form.minStock) || 0,
              maxStock:
                form.maxStock === ""
                  ? null
                  : Number(form.maxStock),
              skuPrefix: form.sku.trim(),
              location: form.location.trim() || null,
              secondaryLocation:
                form.secondaryLocation.trim() || null,
              warrantyMonths:
                form.warrantyMonths === ""
                  ? null
                  : Number(form.warrantyMonths),
              description: form.description.trim() || null,
              attributes,
              defaultSupplierId: form.supplierId || null,
              isPublished: form.status === "ACTIVE",
            },

            variants: form.variants.map((variant) => ({
              color: variant.color.trim(),
              colorHex: variant.colorHex.trim() || null,
              size:
                form.category === "ACCESSORY"
                  ? variant.size.trim() || null
                  : null,
              barcode: variant.barcode.trim() || null,

              // Critical purchase-flow behavior:
              // Inventory Management uses entered stock.
              // Purchase Order creation always starts at zero.
              initialQuantity: purchaseMode
                ? 0
                : Number(variant.stock),

              costPrice: Number(variant.costPrice),
              sellingPrice: Number(variant.sellingPrice),
              minPrice:
                variant.minPrice === ""
                  ? form.minSellingPrice === ""
                    ? null
                    : Number(form.minSellingPrice)
                  : Number(variant.minPrice),
            })),

            compatibilities: [],
          },
        );

        toast.success(
          `Created ${created.length} color variant${
            created.length === 1 ? "" : "s"
          }`,
        );

        qc.invalidateQueries({ queryKey: ["products"] });
        qc.invalidateQueries({ queryKey: ["inventory-brands"] });
        qc.invalidateQueries({ queryKey: ["movements"] });
        qc.invalidateQueries({ queryKey: ["website-products"] });
        qc.invalidateQueries({ queryKey: ["website-overview"] });
        qc.invalidateQueries({ queryKey: ["inventory"] });

        // Preserve the existing callback contract.
        // The first created variant is returned to the caller.
        if (created[0]) {
          onSaved?.(toProduct(created[0]));
        }
      }

      onOpenChange(false);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Failed to save product",
      );
    } finally {
      setSaving(false);
    }
  }

  const err = (key: string) =>
    errors[key] ? (
      <p className="text-[11px] text-red-600">
        {errors[key]}
      </p>
    ) : null;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-4xl max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base">
              {product
                ? "Edit Product"
                : form.category === "ACCESSORY"
                  ? "Add Accessory"
                  : "Add Spare Part"}
            </DialogTitle>

            {purchaseMode && !product && (
              <p className="text-xs text-muted-foreground">
                This product will be created with zero stock.
                Stock will be added when the purchase is received.
              </p>
            )}
          </DialogHeader>

          <div className="space-y-4">
            {/* Basic information */}
            <section className="space-y-3">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                Basic Information
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Name *</Label>
                  <Input
                    className="h-8 text-sm"
                    value={form.name}
                    onChange={(e) => set("name", e.target.value)}
                    placeholder="e.g. Oil Filter — CFMoto 450NK"
                  />
                  {err("name")}
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">
                    {product ? "SKU *" : "SKU prefix *"}
                  </Label>
                  <Input
                    className="h-8 text-sm font-mono"
                    value={form.sku}
                    onChange={(e) => set("sku", e.target.value)}
                    placeholder="e.g. FLT-OIL-450NK"
                  />
                  {err("sku")}
                </div>

                {!product && (
                  <>
                    <div className="space-y-1">
                      <Label className="text-xs">
                        Manufacturer part number
                      </Label>
                      <Input
                        className="h-8 text-sm font-mono"
                        value={form.manufacturerPartNo}
                        onChange={(e) =>
                          set("manufacturerPartNo", e.target.value)
                        }
                        placeholder="Optional"
                      />
                      {err("manufacturerPartNo")}
                    </div>

                  </>
                )}

                {product && (
                  <div className="space-y-1">
                    <Label className="text-xs">Barcode</Label>
                    <Input
                      className="h-8 text-sm font-mono"
                      value={form.barcode}
                      onChange={(e) =>
                        set("barcode", e.target.value)
                      }
                      placeholder="Optional"
                    />
                  </div>
                )}

                <div className="space-y-1">
                  <Label className="text-xs">Category</Label>
                  <Select
                    value={form.category}
                    onValueChange={(value) =>
                      setForm((current) => ({
                        ...current,
                        category: value,
                        categorySlug: "",
                        subcategorySlug: "",
                        subCategory: "",
                        brand: "",
                        brandSlug: "",
                        brandIsNew: false,
                      }))
                    }
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="SPARE_PART" className="text-xs">
                        Spare Part
                      </SelectItem>
                      <SelectItem value="ACCESSORY" className="text-xs">
                        Accessory
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">
                    Inventory category *
                  </Label>

                  {product ? (
                    <Input
                      className="h-8 text-sm"
                      value={form.categorySlug}
                      disabled
                    />
                  ) : (
                    <Select
                      value={form.categorySlug || "__none"}
                      onValueChange={(slug) =>
                        setForm((current) => ({
                          ...current,
                          categorySlug:
                            slug === "__none" ? "" : slug,
                          subcategorySlug: "",
                          subCategory: "",
                        }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="Select category" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none" className="text-xs">
                          — Select category —
                        </SelectItem>
                        {Object.entries(categoriesQ.data ?? {}).map(
                          ([slug, name]) => (
                            <SelectItem
                              key={slug}
                              value={slug}
                              className="text-xs"
                            >
                              {name}
                            </SelectItem>
                          ),
                        )}
                      </SelectContent>
                    </Select>
                  )}

                  {!product && err("category")}
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Sub-category</Label>

                  {product ? (
                    <Input
                      className="h-8 text-sm"
                      value={form.subCategory || form.subcategorySlug}
                      disabled
                    />
                  ) : (
                    <Select
                      value={form.subcategorySlug || "__none"}
                      onValueChange={(slug) =>
                        setForm((current) => ({
                          ...current,
                          subcategorySlug:
                            slug === "__none" ? "" : slug,
                          subCategory:
                            slug === "__none"
                              ? ""
                              : subcategoriesQ.data?.[slug] ?? "",
                        }))
                      }
                      disabled={!form.categorySlug}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="Select sub-category" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none" className="text-xs">
                          — None —
                        </SelectItem>
                        {Object.entries(
                          subcategoriesQ.data ?? {},
                        ).map(([slug, name]) => (
                          <SelectItem
                            key={slug}
                            value={slug}
                            className="text-xs"
                          >
                            {name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}

                  {!product && err("subCategory")}
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Brand</Label>

                  {product ? (
                    <Input
                      className="h-8 text-sm"
                      value={form.brand}
                      onChange={(e) => set("brand", e.target.value)}
                      placeholder="e.g. CFMoto"
                      disabled={Boolean(product)}
                    />
                  ) : (
                    <Select
                      value={
                        form.brandIsNew
                          ? "__new_brand_selected"
                          : form.brandSlug || "__none"
                      }
                      onValueChange={(value) => {
                        if (value === "__new_brand") {
                          openNewBrandDialog();
                          return;
                        }

                        if (value === "__new_brand_selected") {
                          return;
                        }

                        if (value === "__none") {
                          setForm((current) => ({
                            ...current,
                            brand: "",
                            brandSlug: "",
                            brandIsNew: false,
                          }));
                          return;
                        }

                        setForm((current) => ({
                          ...current,
                          brand: brandsQ.data?.[value] ?? "",
                          brandSlug: value,
                          brandIsNew: false,
                        }));
                      }}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="Select brand" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none" className="text-xs">
                          — No brand —
                        </SelectItem>

                        {form.brandIsNew && form.brand && (
                          <SelectItem
                            value="__new_brand_selected"
                            className="text-xs"
                          >
                            New: {form.brand}
                          </SelectItem>
                        )}

                        {Object.entries(brandsQ.data ?? {}).map(
                          ([slug, name]) => (
                            <SelectItem
                              key={slug}
                              value={slug}
                              className="text-xs"
                            >
                              {name}
                            </SelectItem>
                          ),
                        )}

                        <SelectSeparator />

                        <SelectItem
                          value="__new_brand"
                          className="text-xs"
                        >
                          + New brand
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  )}

                  {err("brand")}
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">
                    Warranty (months)
                  </Label>
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    className="h-8 text-sm"
                    value={form.warrantyMonths}
                    onChange={(e) =>
                      set("warrantyMonths", e.target.value)
                    }
                    placeholder="Optional"
                  />
                  {err("warrantyMonths")}
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Unit</Label>
                  <Input
                    className="h-8 text-sm"
                    value={form.unit}
                    onChange={(e) => set("unit", e.target.value)}
                    placeholder="pcs"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Status</Label>
                  <Select
                    value={form.status}
                    onValueChange={(value) => set("status", value)}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ACTIVE" className="text-xs">
                        Active
                      </SelectItem>
                      <SelectItem
                        value="DISCONTINUED"
                        className="text-xs"
                      >
                        Discontinued
                      </SelectItem>
                      <SelectItem value="ARCHIVED" className="text-xs">
                        Archived
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Supplier</Label>
                  <Select
                    value={form.supplierId || "__none"}
                    onValueChange={(value) =>
                      set(
                        "supplierId",
                        value === "__none" ? "" : value,
                      )
                    }
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="Select" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none" className="text-xs">
                        — None —
                      </SelectItem>

                      {(suppliersQ.data?.content ?? []).map((supplier) => (
                        <SelectItem
                          key={supplier.id}
                          value={supplier.id}
                          className="text-xs"
                        >
                          {supplier.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* <div className="space-y-1">
                <Label className="text-xs">
                  Compatible brands
                </Label>

                <div className="flex flex-wrap gap-3 pt-1">
                  {COMPATIBLE_BRAND_OPTIONS.map((brand) => (
                    <label
                      key={brand}
                      className="flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer"
                    >
                      <Checkbox
                        checked={form.compatibleBrands.includes(brand)}
                        onCheckedChange={(checked) =>
                          set(
                            "compatibleBrands",
                            checked
                              ? [...form.compatibleBrands, brand]
                              : form.compatibleBrands.filter(
                                  (item) => item !== brand,
                                ),
                          )
                        }
                      />
                      {brand}
                    </label>
                  ))}
                </div>
              </div> */}

              <div className="space-y-1">
                <Label className="text-xs">Description</Label>
                <Textarea
                  className="text-sm min-h-14"
                  value={form.description}
                  onChange={(e) =>
                    set("description", e.target.value)
                  }
                  placeholder="Optional notes"
                />
              </div>

              {!product && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs">Attributes</Label>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={addAttribute}
                    >
                      <Plus className="h-3 w-3 mr-1" />
                      Add attribute
                    </Button>
                  </div>

                  {form.attributes.length === 0 && (
                    <p className="text-[11px] text-muted-foreground">
                      Optional. Add fields such as shellMaterial,
                      visorType or material.
                    </p>
                  )}

                  {form.attributes.length > 0 && (
                    <div className="overflow-x-auto rounded-md border">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-slate-600">
                          <tr>
                            <th className="px-2 py-2 font-medium">
                              Attribute
                            </th>
                            <th className="px-2 py-2 font-medium">
                              Value
                            </th>
                            <th className="w-20 px-2 py-2" />
                          </tr>
                        </thead>

                        <tbody className="divide-y">
                          {form.attributes.map((attribute) => (
                            <tr key={attribute.key}>
                              <td className="px-2 py-2 align-top">
                                <Input
                                  className="h-8 text-sm"
                                  value={attribute.name}
                                  onChange={(e) =>
                                    updateAttribute(attribute.key, {
                                      name: e.target.value,
                                    })
                                  }
                                  placeholder="e.g. shellMaterial"
                                  aria-label="Attribute name"
                                />
                                {err(
                                  `attribute-name-${attribute.key}`,
                                )}
                              </td>

                              <td className="px-2 py-2 align-top">
                                <Input
                                  className="h-8 text-sm"
                                  value={attribute.value}
                                  onChange={(e) =>
                                    updateAttribute(attribute.key, {
                                      value: e.target.value,
                                    })
                                  }
                                  placeholder="Attribute value"
                                  aria-label="Attribute value"
                                />
                              </td>

                              <td className="px-2 py-2 text-right align-top">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  className="h-8 text-xs text-red-600"
                                  onClick={() =>
                                    removeAttribute(attribute.key)
                                  }
                                >
                                  Remove
                                </Button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Color variants */}
            {!product && (
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                      Color variants
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Each color gets its own SKU, price, and stock history.
                    </p>
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 text-xs"
                    onClick={addVariant}
                  >
                    <Plus className="h-3.5 w-3.5 mr-1" />
                    Add color
                  </Button>
                </div>

                {form.variants.map((variant) => {
                  const generatedSku = generatedVariantSku(
                    form.sku,
                    variant.color,
                  );

                  const sizeSku =
                    form.category === "ACCESSORY"
                      ? variant.size
                          .trim()
                          .toUpperCase()
                          .replace(/[^A-Z0-9]+/g, "-")
                          .replace(/^-|-$/g, "")
                      : "";

                  const fullGeneratedSku = sizeSku
                    ? `${generatedSku}-${sizeSku}`
                    : generatedSku;

                  return (
                    <div
                      key={variant.key}
                      className="rounded-md border p-3 space-y-2"
                    >
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="space-y-1">
                          <Label className="text-xs">Color *</Label>
                          <Input
                            className="h-8 text-sm"
                            value={variant.color}
                            onChange={(e) =>
                              updateVariant(variant.key, {
                                color: e.target.value,
                              })
                            }
                            placeholder="e.g. Black"
                          />
                          {err(`color-${variant.key}`)}
                        </div>

                        {form.category === "ACCESSORY" && (
                          <div className="space-y-1">
                            <Label className="text-xs">Size *</Label>
                            <Input
                              className="h-8 text-sm"
                              value={variant.size}
                              onChange={(e) =>
                                updateVariant(variant.key, {
                                  size: e.target.value,
                                })
                              }
                              placeholder="e.g. M"
                            />
                            {err(`size-${variant.key}`)}
                          </div>
                        )}

                        <div className="space-y-1">
                          <Label className="text-xs">Color hex</Label>
                          <Input
                            className="h-8 text-sm font-mono"
                            value={variant.colorHex}
                            onChange={(e) =>
                              updateVariant(variant.key, {
                                colorHex: e.target.value,
                              })
                            }
                            placeholder="#000000"
                          />
                          {err(`colorHex-${variant.key}`)}
                        </div>

                        <div className="space-y-1">
                          <Label className="text-xs">Barcode</Label>
                          <Input
                            className="h-8 text-sm font-mono"
                            value={variant.barcode}
                            onChange={(e) =>
                              updateVariant(variant.key, {
                                barcode: e.target.value,
                              })
                            }
                            placeholder="Optional"
                          />
                          {err(`barcode-${variant.key}`)}
                        </div>

                        {!purchaseMode && (
                          <div className="space-y-1">
                            <Label className="text-xs">
                              Starting quantity *
                            </Label>
                            <Input
                              type="number"
                              min="0"
                              step="1"
                              className="h-8 text-sm"
                              value={variant.stock}
                              onChange={(e) =>
                                updateVariant(variant.key, {
                                  stock: e.target.value,
                                })
                              }
                            />
                            {err(`stock-${variant.key}`)}
                          </div>
                        )}

                        <div className="space-y-1">
                          <Label className="text-xs">
                            Cost price (Rs.) *
                          </Label>
                          <Input
                            type="number"
                            min="0"
                            step="0.01"
                            className="h-8 text-sm"
                            value={variant.costPrice}
                            onChange={(e) =>
                              updateVariant(variant.key, {
                                costPrice: e.target.value,
                              })
                            }
                          />
                          {err(`cost-${variant.key}`)}
                        </div>

                        <div className="space-y-1">
                          <Label className="text-xs">
                            Selling price (Rs.) *
                          </Label>
                          <Input
                            type="number"
                            min="0"
                            step="0.01"
                            className="h-8 text-sm"
                            value={variant.sellingPrice}
                            onChange={(e) =>
                              updateVariant(variant.key, {
                                sellingPrice: e.target.value,
                              })
                            }
                          />
                          {err(`selling-${variant.key}`)}
                        </div>

                        <div className="space-y-1">
                          <Label className="text-xs">
                            Minimum price (Rs.)
                          </Label>
                          <Input
                            type="number"
                            min="0"
                            step="0.01"
                            className="h-8 text-sm"
                            value={variant.minPrice}
                            onChange={(e) =>
                              updateVariant(variant.key, {
                                minPrice: e.target.value,
                              })
                            }
                            placeholder="Optional"
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <p className="font-mono text-[11px] text-muted-foreground">
                          SKU:{" "}
                          {fullGeneratedSku ||
                            `${form.sku.trim().toUpperCase()}-COLOR${
                              sizeSku ? `-${sizeSku}` : ""
                            }`}
                        </p>

                        {form.variants.length > 1 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 text-xs text-red-600"
                            onClick={() =>
                              removeVariant(variant.key)
                            }
                          >
                            Remove
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}

                {err("variants")}
              </section>
            )}

            {/* Pricing */}
            <section className="space-y-3">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                Pricing
              </p>

              {product ? (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs">
                        Cost price (Rs.)
                      </Label>
                      <Input
                        type="number"
                        min="0"
                        className="h-8 text-sm"
                        value={form.costPrice}
                        onChange={(e) =>
                          set("costPrice", e.target.value)
                        }
                      />
                      {err("costPrice")}
                    </div>

                    <div className="space-y-1">
                      <Label className="text-xs">
                        Selling price (Rs.) *
                      </Label>
                      <Input
                        type="number"
                        min="0"
                        className="h-8 text-sm"
                        value={form.sellingPrice}
                        onChange={(e) =>
                          set("sellingPrice", e.target.value)
                        }
                      />
                      {err("sellingPrice")}
                    </div>

                    <div className="space-y-1">
                      <Label className="text-xs">Discount type</Label>
                      <Select
                        value={form.discountType}
                        onValueChange={(value) =>
                          set("discountType", value)
                        }
                      >
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="NONE" className="text-xs">
                            None
                          </SelectItem>
                          <SelectItem
                            value="PERCENT"
                            className="text-xs"
                          >
                            Percent (%)
                          </SelectItem>
                          <SelectItem
                            value="FIXED"
                            className="text-xs"
                          >
                            Fixed (Rs.)
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1">
                      <Label className="text-xs">
                        Discount value
                      </Label>
                      <Input
                        type="number"
                        min="0"
                        className="h-8 text-sm"
                        value={form.discountValue}
                        onChange={(e) =>
                          set("discountValue", e.target.value)
                        }
                        disabled={form.discountType === "NONE"}
                      />
                      {err("discountValue")}
                    </div>

                    <div className="space-y-1">
                      <Label className="text-xs">
                        Min selling price (Rs.)
                      </Label>
                      <Input
                        type="number"
                        min="0"
                        className="h-8 text-sm"
                        value={form.minSellingPrice}
                        onChange={(e) =>
                          set("minSellingPrice", e.target.value)
                        }
                        placeholder="Floor for POS bargaining"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-6 gap-y-1 rounded-md border bg-slate-50 px-3 py-2 text-xs">
                    <span className="text-muted-foreground">
                      Final selling price:{" "}
                      <span className="font-semibold text-slate-900">
                        {formatNPR(finalPrice)}
                      </span>
                    </span>

                    <span className="text-muted-foreground">
                      Profit:{" "}
                      <span
                        className={
                          profit >= 0
                            ? "font-semibold text-emerald-700"
                            : "font-semibold text-red-600"
                        }
                      >
                        {formatNPR(profit)}
                      </span>
                    </span>

                    <span className="text-muted-foreground">
                      Margin:{" "}
                      <span className="font-semibold text-slate-900">
                        {margin.toFixed(1)}%
                      </span>
                    </span>
                  </div>
                </>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Cost and selling prices are entered separately
                  for each color variant above.
                </p>
              )}
            </section>

            <Separator />

            {/* Inventory */}
            <section className="space-y-3">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                Inventory
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {product && (
                  <div className="space-y-1">
                    <Label className="text-xs">Stock qty</Label>
                    <Input
                      type="number"
                      min="0"
                      className="h-8 text-sm"
                      value={form.stock}
                      onChange={(e) =>
                        set("stock", e.target.value)
                      }
                    />
                    <p className="text-[11px] text-muted-foreground">
                      Changes are logged as stock adjustments.
                    </p>
                    <Input
                      className="h-8 text-sm"
                      value={form.stockAdjustmentReason}
                      onChange={(e) =>
                        set("stockAdjustmentReason", e.target.value)
                      }
                      placeholder="Reason for stock or location changes"
                    />
                    {err("stock")}
                    {err("stockAdjustmentReason")}
                  </div>
                )}

                <div className="space-y-1">
                  <Label className="text-xs">
                    Min stock (alert level)
                  </Label>
                  <Input
                    type="number"
                    min="0"
                    className="h-8 text-sm"
                    value={form.minStock}
                    onChange={(e) =>
                      set("minStock", e.target.value)
                    }
                  />
                  {err("minStock")}
                </div>

                {!product && (
                  <div className="space-y-1">
                    <Label className="text-xs">Max stock</Label>
                    <Input
                      type="number"
                      min="0"
                      className="h-8 text-sm"
                      value={form.maxStock}
                      onChange={(e) =>
                        set("maxStock", e.target.value)
                      }
                      placeholder="Optional"
                    />
                    {err("maxStock")}
                  </div>
                )}

                <div className="space-y-1">
                  <Label className="text-xs">Shelf location</Label>
                  <Input
                    className="h-8 text-sm"
                    value={form.location}
                    onChange={(e) =>
                      set("location", e.target.value)
                    }
                    placeholder="e.g. Rack A-3"
                  />
                  {err("location")}
                </div>

                {!product && (
                  <div className="space-y-1">
                    <Label className="text-xs">
                      Secondary location
                    </Label>
                    <Input
                      className="h-8 text-sm"
                      value={form.secondaryLocation}
                      onChange={(e) =>
                        set("secondaryLocation", e.target.value)
                      }
                      placeholder="e.g. Warehouse 1"
                    />
                    {err("secondaryLocation")}
                  </div>
                )}
              </div>
            </section>
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              Cancel
            </Button>

            <Button
              type="button"
              size="sm"
              className="h-8 text-xs"
              onClick={save}
              disabled={saving}
            >
              {saving
                ? "Saving..."
                : product
                  ? "Save changes"
                  : "Create product"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* New brand dialog */}
      <Dialog
        open={newBrandOpen}
        onOpenChange={(isOpen) =>
          !isOpen && cancelNewBrand()
        }
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">
              New Brand
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs">Brand name *</Label>
              <Input
                className="h-8 text-sm"
                value={newBrandName}
                onChange={(e) =>
                  setNewBrandName(e.target.value)
                }
                placeholder="e.g. CFMoto"
                autoFocus
              />
              {err("brand")}
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Logo URL</Label>
              <Input
                className="h-8 text-sm"
                value={newBrandLogoUrl}
                onChange={(e) =>
                  setNewBrandLogoUrl(e.target.value)
                }
                placeholder="https://..."
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Description</Label>
              <Textarea
                className="text-sm min-h-14"
                value={newBrandDescription}
                onChange={(e) =>
                  setNewBrandDescription(e.target.value)
                }
                placeholder="Optional brand description"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Display order</Label>
              <Input
                type="number"
                min="0"
                step="1"
                className="h-8 text-sm"
                value={newBrandDisplayOrder}
                onChange={(e) =>
                  setNewBrandDisplayOrder(e.target.value)
                }
                placeholder="Optional"
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              onClick={cancelNewBrand}
            >
              Cancel
            </Button>

            <Button
              type="button"
              size="sm"
              className="h-8 text-xs"
              onClick={saveNewBrand}
            >
              Use brand
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
