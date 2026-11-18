"use client";

// Product create/edit dialog — Spare Parts & Accessories.

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Globe2, Plus } from "lucide-react";
import { api } from "@/lib/api";
import { toProduct } from "@/lib/inventory";
import { productFinalPrice, formatNPR } from "@/lib/format";
import type { InventoryItemRecord, Product, Supplier } from "@/lib/types";
import { ImageManager } from "@/components/shared/image-manager";
import { parseImages } from "@/components/website/hooks";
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
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";

export const SUBCATEGORIES = [
  "Engine Oil",
  "Filters",
  "Ignition",
  "Clutch",
  "Brakes",
  "Drive",
  "Suspension",
  "Tyres",
  "Wheels",
  "Electrical",
  "Cables",
  "Fluids",
  "Helmets",
  "Riding Gear",
  "Luggage",
  "Protection",
];

const COMPATIBLE_BRAND_OPTIONS = ["CFMoto", "KTM", "Royal Enfield", "Universal"];

interface FormState {
  name: string;
  sku: string;
  barcode: string;
  category: string;
  subCategory: string;
  brand: string;
  size: string;
  material: string;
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
  minStock: string;
  location: string;
  // Website visibility
  showOnWebsite: boolean;
  websiteImages: string[];
  websiteDescription: string;
  variants: VariantForm[];
}

interface VariantForm {
  key: string;
  color: string;
  stock: string;
  costPrice: string;
  sellingPrice: string;
}

let variantKeySequence = 0;

function nextVariantKey() {
  variantKeySequence += 1;
  return `color-${variantKeySequence}`;
}

function generatedVariantSku(prefix: string, color: string) {
  const normalizedPrefix = prefix.trim().toUpperCase().replace(/[^A-Z0-9-]+/g, "-").replace(/^-|-$/g, "");
  const suffix = color.toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-|-$/g, "");
  return suffix ? `${normalizedPrefix}-${suffix}` : "";
}

function emptyForm(defaultCategory: string): FormState {
  return {
    name: "",
    sku: "",
    barcode: "",
    category: defaultCategory === "ACCESSORY" ? "ACCESSORY" : "SPARE_PART",
    subCategory: "",
    brand: "",
    size: "",
    material: "",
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
    minStock: "5",
    location: "",
    showOnWebsite: true,
    websiteImages: [],
    websiteDescription: "",
    variants: [{ key: "color-initial", color: "", stock: "0", costPrice: "", sellingPrice: "" }],
  };
}

export function ProductFormDialog({
  open,
  onOpenChange,
  product,
  defaultCategory = "SPARE_PART",
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  product?: Product | null;
  defaultCategory?: "SPARE_PART" | "ACCESSORY";
  onSaved?: (p: Product) => void;
}) {
  const qc = useQueryClient();
  const [form, setForm] = useState<FormState>(emptyForm(defaultCategory));
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setErrors({});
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
        barcode: product.barcode ?? "",
        category: product.category === "ACCESSORY" ? "ACCESSORY" : "SPARE_PART",
        subCategory: product.subCategory ?? "",
        brand: product.brand ?? "",
        size: product.size ?? "",
        material: product.material ?? "",
        warrantyMonths: product.warrantyMonths == null ? "" : String(product.warrantyMonths),
        unit: product.unit,
        description: product.description ?? "",
        supplierId: product.supplierId ?? "",
        compatibleBrands: brands,
        status: product.status,
        costPrice: String(product.costPrice ?? 0),
        sellingPrice: String(product.sellingPrice ?? 0),
        discountType: product.discountType,
        discountValue: String(product.discountValue ?? 0),
        minSellingPrice: product.minSellingPrice != null ? String(product.minSellingPrice) : "",
        stock: String(product.stock),
        minStock: String(product.minStock),
        location: product.location ?? "",
        showOnWebsite: product.websiteVisible ?? false,
        websiteImages: parseImages(product.websiteImages),
        websiteDescription: product.websiteDescription ?? "",
        variants: [{
          key: nextVariantKey(),
          color: product.color ?? "",
          stock: String(product.stock),
          costPrice: String(product.costPrice ?? 0),
          sellingPrice: String(product.sellingPrice ?? 0),
        }],
      });
    } else {
      setForm(emptyForm(defaultCategory));
    }
  }, [open, product?.id]);

  const suppliersQ = useQuery({
    queryKey: ["suppliers"],
    queryFn: () => api.get<Supplier[]>("/api/suppliers"),
    enabled: open,
  });

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const updateVariant = (key: string, patch: Partial<VariantForm>) =>
    setForm((f) => ({
      ...f,
      variants: f.variants.map((variant) => variant.key === key ? { ...variant, ...patch } : variant),
    }));

  const addVariant = () =>
    setForm((f) => ({
      ...f,
      variants: [...f.variants, { key: nextVariantKey(), color: "", stock: "0", costPrice: "", sellingPrice: "" }],
    }));

  const removeVariant = (key: string) =>
    setForm((f) => ({
      ...f,
      variants: f.variants.filter((variant) => variant.key !== key),
    }));

  const selling = Number(form.sellingPrice) || 0;
  const discountValue = Number(form.discountValue) || 0;
  const finalPrice = productFinalPrice({
    sellingPrice: selling,
    discountType: form.discountType,
    discountValue,
  });
  const cost = Number(form.costPrice) || 0;
  const profit = finalPrice - cost;
  const margin = finalPrice > 0 ? (profit / finalPrice) * 100 : 0;

  async function save() {
    const errs: Record<string, string> = {};
    if (!form.name.trim()) errs.name = "Name is required";
    if (!form.sku.trim()) errs.sku = "SKU is required";
    if (product && form.sellingPrice !== "" && (isNaN(Number(form.sellingPrice)) || Number(form.sellingPrice) < 0))
      errs.sellingPrice = "Enter a valid price";
    if (form.discountType === "PERCENT" && discountValue > 100)
      errs.discountValue = "Percent discount cannot exceed 100";
    if (
      form.warrantyMonths !== "" &&
      (!Number.isInteger(Number(form.warrantyMonths)) || Number(form.warrantyMonths) < 0)
    ) errs.warrantyMonths = "Enter a whole number of months, 0 or more";
    if (!product) {
      if (form.variants.length === 0) errs.variants = "Add at least one color variant";
      const colors = new Set<string>();
      form.variants.forEach((variant) => {
        const color = variant.color.trim();
        if (!color) errs[`color-${variant.key}`] = "Color is required";
        const normalizedColor = color.toLocaleLowerCase();
        if (color && colors.has(normalizedColor)) errs[`color-${variant.key}`] = "Each color must be unique";
        colors.add(normalizedColor);

        const sku = generatedVariantSku(form.sku, color);
        if (sku.length > 48) errs[`color-${variant.key}`] = "Generated SKU exceeds 48 characters";

        const quantity = Number(variant.stock);
        if (!Number.isInteger(quantity) || quantity < 0) errs[`stock-${variant.key}`] = "Enter a whole quantity of 0 or more";
        for (const [field, value] of [["cost", variant.costPrice], ["selling", variant.sellingPrice]] as const) {
          if (value === "" || !Number.isFinite(Number(value)) || Number(value) < 0) {
            errs[`${field}-${variant.key}`] = "Enter a valid price";
          }
        }
        if (
          form.minSellingPrice !== "" &&
          Number(form.minSellingPrice) > Number(variant.sellingPrice)
        ) {
          errs[`selling-${variant.key}`] = "Minimum selling price cannot exceed selling price";
        }
      });
    }
    setErrors(errs);
    if (Object.keys(errs).length > 0) {
      toast.error("Please fix the highlighted fields");
      return;
    }

    const payload: Record<string, unknown> = {
      name: form.name.trim(),
      sku: form.sku.trim(),
      barcode: form.barcode.trim() || null,
      category: form.category,
      subCategory: form.subCategory || null,
      brand: form.brand || null,
      size: form.size.trim() || null,
      material: form.material.trim() || null,
      warrantyMonths: form.warrantyMonths === "" ? null : Number(form.warrantyMonths),
      unit: form.unit.trim() || "pcs",
      description: form.description || null,
      supplierId: form.supplierId || null,
      compatibleBrands: form.compatibleBrands,
      status: form.status,
      sellingPrice: Number(form.sellingPrice) || 0,
      discountType: form.discountType,
      discountValue: Number(form.discountValue) || 0,
      minSellingPrice: form.minSellingPrice === "" ? null : Number(form.minSellingPrice),
      minStock: Number(form.minStock) || 0,
      location: form.location || null,
      // Website visibility — API auto-hides discontinued/archived products
      websiteVisible: form.showOnWebsite,
      websiteImages: form.websiteImages,
      websiteDescription: form.websiteDescription.trim() || null,
    };

    setSaving(true);
    try {
      if (product) {
        payload.costPrice = cost; // cost editable only for cost-viewers (field hidden otherwise)
        payload.stock = Number(form.stock) || 0;
        const res = await api.patch<{ product: Product }>(
          `/api/product-details?id=${product.id}`,
          payload
        );
        toast.success("Product updated");
        qc.invalidateQueries({ queryKey: ["products"] });
        qc.invalidateQueries({ queryKey: ["product"] });
        qc.invalidateQueries({ queryKey: ["movements"] });
        qc.invalidateQueries({ queryKey: ["website-products"] });
        qc.invalidateQueries({ queryKey: ["website-overview"] });
        onSaved?.(res.product);
      } else {
        const attributes = {
          subCategory: form.subCategory || null,
          unit: form.unit.trim() || "pcs",
          compatibleBrands: form.compatibleBrands,
          discountType: form.discountType,
          discountValue,
          status: form.status,
          minSellingPrice: form.minSellingPrice === "" ? null : Number(form.minSellingPrice),
          websiteVisible: form.showOnWebsite,
          websiteImages: form.websiteImages,
          websiteDescription: form.websiteDescription.trim() || null,
        };
        const created = await api.post<InventoryItemRecord[]>("/api/inventory/variants", {
          itemType: form.category,
          skuPrefix: form.sku.trim(),
          name: form.name.trim(),
          brand: form.brand.trim() || null,
          size: form.size.trim() || null,
          material: form.material.trim() || null,
          warrantyMonths: form.warrantyMonths === "" ? null : Number(form.warrantyMonths),
          description: form.description.trim() || null,
          defaultSupplierId: form.supplierId || null,
          minStock: Number(form.minStock) || 0,
          location: form.location.trim() || null,
          isPublished: form.showOnWebsite,
          attributes,
          variants: form.variants.map((variant) => ({
            color: variant.color.trim(),
            quantity: Number(variant.stock),
            costPrice: Number(variant.costPrice),
            sellingPrice: Number(variant.sellingPrice),
            minPrice: form.minSellingPrice === "" ? null : Number(form.minSellingPrice),
          })),
        });
        toast.success(`Created ${created.length} color variant${created.length === 1 ? "" : "s"}`);
        qc.invalidateQueries({ queryKey: ["products"] });
        qc.invalidateQueries({ queryKey: ["inventory-brands"] });
        qc.invalidateQueries({ queryKey: ["movements"] });
        qc.invalidateQueries({ queryKey: ["website-products"] });
        qc.invalidateQueries({ queryKey: ["website-overview"] });
        if (created[0]) onSaved?.(toProduct(created[0]));
      }
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save product");
    } finally {
      setSaving(false);
    }
  }

  const err = (k: string) =>
    errors[k] ? <p className="text-[11px] text-red-600">{errors[k]}</p> : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base">
            {product ? "Edit Product" : form.category === "ACCESSORY" ? "Add Accessory" : "Add Spare Part"}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {/* Basic info */}
          <section className="space-y-3">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Basic Information</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Name *</Label>
                <Input className="h-8 text-sm" value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Oil Filter — CFMoto 450NK" />
                {err("name")}
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{product ? "SKU *" : "SKU prefix *"}</Label>
                <Input className="h-8 text-sm font-mono" value={form.sku} onChange={(e) => set("sku", e.target.value)} placeholder="e.g. FLT-OIL-450NK" />
                {err("sku")}
              </div>
              {product && (
                <div className="space-y-1">
                  <Label className="text-xs">Barcode</Label>
                  <Input className="h-8 text-sm font-mono" value={form.barcode} onChange={(e) => set("barcode", e.target.value)} placeholder="Optional" />
                </div>
              )}
              <div className="space-y-1">
                <Label className="text-xs">Category</Label>
                <Select value={form.category} onValueChange={(v) => set("category", v)}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="SPARE_PART" className="text-xs">Spare Part</SelectItem>
                    <SelectItem value="ACCESSORY" className="text-xs">Accessory</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Sub-category</Label>
                <Select value={form.subCategory || "__none"} onValueChange={(v) => set("subCategory", v === "__none" ? "" : v)}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none" className="text-xs">— None —</SelectItem>
                    {SUBCATEGORIES.map((s) => (
                      <SelectItem key={s} value={s} className="text-xs">{s}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Brand</Label>
                <Input className="h-8 text-sm" value={form.brand} onChange={(e) => set("brand", e.target.value)} placeholder="e.g. CFMoto" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Size</Label>
                <Input maxLength={60} className="h-8 text-sm" value={form.size} onChange={(e) => set("size", e.target.value)} placeholder="Optional" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Material</Label>
                <Input maxLength={100} className="h-8 text-sm" value={form.material} onChange={(e) => set("material", e.target.value)} placeholder="Optional" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Warranty (months)</Label>
                <Input type="number" min="0" step="1" className="h-8 text-sm" value={form.warrantyMonths} onChange={(e) => set("warrantyMonths", e.target.value)} placeholder="Optional" />
                {err("warrantyMonths")}
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Unit</Label>
                <Input className="h-8 text-sm" value={form.unit} onChange={(e) => set("unit", e.target.value)} placeholder="pcs" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Status</Label>
                <Select value={form.status} onValueChange={(v) => set("status", v)}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ACTIVE" className="text-xs">Active</SelectItem>
                    <SelectItem value="DISCONTINUED" className="text-xs">Discontinued</SelectItem>
                    <SelectItem value="ARCHIVED" className="text-xs">Archived</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Supplier</Label>
                <Select value={form.supplierId || "__none"} onValueChange={(v) => set("supplierId", v === "__none" ? "" : v)}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none" className="text-xs">— None —</SelectItem>
                    {(suppliersQ.data ?? []).map((s) => (
                      <SelectItem key={s.id} value={s.id} className="text-xs">{s.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Compatible brands</Label>
              <div className="flex flex-wrap gap-3 pt-1">
                {COMPATIBLE_BRAND_OPTIONS.map((b) => (
                  <label key={b} className="flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                    <Checkbox
                      checked={form.compatibleBrands.includes(b)}
                      onCheckedChange={(c) =>
                        set(
                          "compatibleBrands",
                          c
                            ? [...form.compatibleBrands, b]
                            : form.compatibleBrands.filter((x) => x !== b)
                        )
                      }
                    />
                    {b}
                  </label>
                ))}
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Description</Label>
              <Textarea className="text-sm min-h-14" value={form.description} onChange={(e) => set("description", e.target.value)} placeholder="Optional notes" />
            </div>
          </section>

          {!product && (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Color variants</p>
                  <p className="text-[11px] text-muted-foreground">Each color gets its own SKU, price, stock quantity, and stock history.</p>
                </div>
                <Button type="button" variant="outline" size="sm" className="h-8 text-xs" onClick={addVariant}>
                  <Plus className="h-3.5 w-3.5 mr-1" /> Add color
                </Button>
              </div>
              {form.variants.map((variant) => {
                const generatedSku = generatedVariantSku(form.sku, variant.color);
                return (
                  <div key={variant.key} className="rounded-md border p-3 space-y-2">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="space-y-1">
                        <Label className="text-xs">Color *</Label>
                        <Input className="h-8 text-sm" value={variant.color} onChange={(e) => updateVariant(variant.key, { color: e.target.value })} placeholder="e.g. Black" />
                        {err(`color-${variant.key}`)}
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Starting quantity *</Label>
                        <Input type="number" min="0" step="1" className="h-8 text-sm" value={variant.stock} onChange={(e) => updateVariant(variant.key, { stock: e.target.value })} />
                        {err(`stock-${variant.key}`)}
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Cost price (Rs.) *</Label>
                        <Input type="number" min="0" step="0.01" className="h-8 text-sm" value={variant.costPrice} onChange={(e) => updateVariant(variant.key, { costPrice: e.target.value })} />
                        {err(`cost-${variant.key}`)}
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Selling price (Rs.) *</Label>
                        <Input type="number" min="0" step="0.01" className="h-8 text-sm" value={variant.sellingPrice} onChange={(e) => updateVariant(variant.key, { sellingPrice: e.target.value })} />
                        {err(`selling-${variant.key}`)}
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-mono text-[11px] text-muted-foreground">
                        SKU: {generatedSku || `${form.sku.trim().toUpperCase()}-COLOR`}
                      </p>
                      {form.variants.length > 1 && (
                        <Button type="button" variant="ghost" size="sm" className="h-7 text-xs text-red-600" onClick={() => removeVariant(variant.key)}>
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

          <Separator />

          {/* Pricing */}
          <section className="space-y-3">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Pricing</p>
            {product ? (
            <>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Cost price (Rs.)</Label>
                <Input type="number" min="0" className="h-8 text-sm" value={form.costPrice} onChange={(e) => set("costPrice", e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Selling price (Rs.) *</Label>
                <Input type="number" min="0" className="h-8 text-sm" value={form.sellingPrice} onChange={(e) => set("sellingPrice", e.target.value)} />
                {err("sellingPrice")}
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Discount type</Label>
                <Select value={form.discountType} onValueChange={(v) => set("discountType", v)}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE" className="text-xs">None</SelectItem>
                    <SelectItem value="PERCENT" className="text-xs">Percent (%)</SelectItem>
                    <SelectItem value="FIXED" className="text-xs">Fixed (Rs.)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Discount value</Label>
                <Input type="number" min="0" className="h-8 text-sm" value={form.discountValue} onChange={(e) => set("discountValue", e.target.value)} disabled={form.discountType === "NONE"} />
                {err("discountValue")}
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Min selling price (Rs.)</Label>
                <Input type="number" min="0" className="h-8 text-sm" value={form.minSellingPrice} onChange={(e) => set("minSellingPrice", e.target.value)} placeholder="Floor for POS bargaining" />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-1 rounded-md border bg-slate-50 px-3 py-2 text-xs">
              <span className="text-muted-foreground">
                Final selling price:{" "}
                <span className="font-semibold text-slate-900">{formatNPR(finalPrice)}</span>
              </span>
              <span className="text-muted-foreground">
                Profit:{" "}
                <span className={profit >= 0 ? "font-semibold text-emerald-700" : "font-semibold text-red-600"}>
                  {formatNPR(profit)}
                </span>
              </span>
              <span className="text-muted-foreground">
                Margin:{" "}
                <span className="font-semibold text-slate-900">{margin.toFixed(1)}%</span>
              </span>
            </div>
            </>
            ) : (
              <p className="text-xs text-muted-foreground">Cost and selling prices are entered separately for each color variant above.</p>
            )}
          </section>

          <Separator />

          {/* Inventory */}
          <section className="space-y-3">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Inventory</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {product && (
                <div className="space-y-1">
                  <Label className="text-xs">Stock qty</Label>
                  <Input type="number" className="h-8 text-sm" value={form.stock} onChange={(e) => set("stock", e.target.value)} />
                  <p className="text-[11px] text-muted-foreground">Changes are logged as stock adjustments</p>
                </div>
              )}
              <div className="space-y-1">
                <Label className="text-xs">Min stock (alert level)</Label>
                <Input type="number" min="0" className="h-8 text-sm" value={form.minStock} onChange={(e) => set("minStock", e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Shelf location</Label>
                <Input className="h-8 text-sm" value={form.location} onChange={(e) => set("location", e.target.value)} placeholder="e.g. Rack A-3" />
              </div>
            </div>
          </section>

          <Separator />

          {/* Website visibility */}
          <section className="space-y-3">
            <div className="flex items-center gap-1.5">
              <Globe2 className="h-3.5 w-3.5 text-orange-600" />
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Website Listing</p>
            </div>

            <div className="flex items-start justify-between gap-3 rounded-md border border-orange-200 bg-orange-50/60 px-3 py-2.5">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-800">Show on website</p>
                <p className="text-[11px] text-muted-foreground">
                  Listed on the public website as soon as it is saved. The website price and discount come from the pricing section above. Discontinued or archived items are hidden automatically.
                </p>
              </div>
              <Switch
                checked={form.showOnWebsite}
                onCheckedChange={(v) => setForm((f) => ({ ...f, showOnWebsite: v }))}
                aria-label="Show on website"
              />
            </div>

            <ImageManager
              images={form.websiteImages}
              onChange={(imgs) => setForm((f) => ({ ...f, websiteImages: imgs }))}
              max={8}
              kind={form.category === "ACCESSORY" ? "accessory" : "part"}
            />

            <div className="space-y-1">
              <Label className="text-xs">Public description</Label>
              <Textarea
                className="text-sm min-h-16"
                value={form.websiteDescription}
                onChange={(e) => set("websiteDescription", e.target.value)}
                placeholder="What customers see on the website — compatibility, fitment, what's in the box..."
              />
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md border bg-slate-50 px-3 py-2 text-xs">
              <span className="text-muted-foreground">
                Website shows: <span className="font-semibold text-slate-900">{product ? formatNPR(finalPrice) : `${form.variants.length} color variant(s)`}</span>
              </span>
              {form.discountType !== "NONE" && discountValue > 0 && (
                <span className="rounded bg-orange-100 px-1.5 py-0.5 text-[10px] font-semibold text-orange-700">
                  {form.discountType === "PERCENT" ? `${discountValue}% OFF` : `${formatNPR(discountValue)} OFF`}
                </span>
              )}
              {(product ? form.stock === "0" || form.stock === "" : form.variants.every((variant) => Number(variant.stock) === 0)) ? (
                <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">Out of stock badge on website</span>
              ) : null}
            </div>
          </section>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button size="sm" className="h-8 text-xs" onClick={save} disabled={saving}>
            {saving ? "Saving..." : product ? "Save changes" : "Create product"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
