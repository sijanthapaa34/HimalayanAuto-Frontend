"use client";

// Product create/edit dialog — Spare Parts & Accessories.

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Globe2 } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/store";
import { canViewCost } from "@/lib/permissions";
import { productFinalPrice, formatNPR } from "@/lib/format";
import type { Product, Supplier } from "@/lib/types";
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
}

function emptyForm(defaultCategory: string): FormState {
  return {
    name: "",
    sku: "",
    barcode: "",
    category: defaultCategory,
    subCategory: "",
    brand: "",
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
  };
}

export function ProductFormDialog({
  open,
  onOpenChange,
  product,
  defaultCategory = "PART",
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  product?: Product | null;
  defaultCategory?: "PART" | "ACCESSORY";
  onSaved?: (p: Product) => void;
}) {
  const user = useAuth((s) => s.user);
  const seeCost = canViewCost(user);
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
        category: product.category,
        subCategory: product.subCategory ?? "",
        brand: product.brand ?? "",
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
        showOnWebsite: product.websiteVisible,
        websiteImages: parseImages(product.websiteImages),
        websiteDescription: product.websiteDescription ?? "",
      });
    } else {
      setForm(emptyForm(defaultCategory));
    }
  }, [open, product?.id]);

  const suppliersQ = useQuery({
    queryKey: ["suppliers"],
    queryFn: () => api.get<{ items: Supplier[] }>("/api/suppliers"),
    enabled: open && seeCost,
  });

  const set = (k: keyof FormState, v: string | string[]) =>
    setForm((f) => ({ ...f, [k]: v }));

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
    if (form.sellingPrice !== "" && (isNaN(Number(form.sellingPrice)) || Number(form.sellingPrice) < 0))
      errs.sellingPrice = "Enter a valid price";
    if (form.discountType === "PERCENT" && discountValue > 100)
      errs.discountValue = "Percent discount cannot exceed 100";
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
        if (seeCost) payload.costPrice = cost;
        payload.stock = Number(form.stock) || 0;
        const res = await api.post<{ product: Product }>("/api/products", payload);
        toast.success(
          form.showOnWebsite && form.status === "ACTIVE"
            ? "Product created & listed on the website"
            : "Product created"
        );
        qc.invalidateQueries({ queryKey: ["products"] });
        qc.invalidateQueries({ queryKey: ["movements"] });
        qc.invalidateQueries({ queryKey: ["website-products"] });
        qc.invalidateQueries({ queryKey: ["website-overview"] });
        onSaved?.(res.product);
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
                <Label className="text-xs">SKU *</Label>
                <Input className="h-8 text-sm font-mono" value={form.sku} onChange={(e) => set("sku", e.target.value)} placeholder="e.g. FLT-OIL-450NK" />
                {err("sku")}
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Barcode</Label>
                <Input className="h-8 text-sm font-mono" value={form.barcode} onChange={(e) => set("barcode", e.target.value)} placeholder="Optional" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Category</Label>
                <Select value={form.category} onValueChange={(v) => set("category", v)}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="PART" className="text-xs">Spare Part</SelectItem>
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
              {seeCost && (
                <div className="space-y-1">
                  <Label className="text-xs">Supplier</Label>
                  <Select value={form.supplierId || "__none"} onValueChange={(v) => set("supplierId", v === "__none" ? "" : v)}>
                    <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Select" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none" className="text-xs">— None —</SelectItem>
                      {(suppliersQ.data?.items ?? []).map((s) => (
                        <SelectItem key={s.id} value={s.id} className="text-xs">{s.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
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

          <Separator />

          {/* Pricing */}
          <section className="space-y-3">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Pricing</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {seeCost && (
                <div className="space-y-1">
                  <Label className="text-xs">Cost price (Rs.)</Label>
                  <Input type="number" min="0" className="h-8 text-sm" value={form.costPrice} onChange={(e) => set("costPrice", e.target.value)} />
                </div>
              )}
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
              {seeCost && (
                <>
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
                </>
              )}
            </div>
          </section>

          <Separator />

          {/* Inventory */}
          <section className="space-y-3">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Inventory</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Stock qty</Label>
                <Input type="number" className="h-8 text-sm" value={form.stock} onChange={(e) => set("stock", e.target.value)} />
                <p className="text-[11px] text-muted-foreground">Changes are logged as stock adjustments</p>
              </div>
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
                Website shows: <span className="font-semibold text-slate-900">{formatNPR(finalPrice)}</span>
              </span>
              {form.discountType !== "NONE" && discountValue > 0 && (
                <span className="rounded bg-orange-100 px-1.5 py-0.5 text-[10px] font-semibold text-orange-700">
                  {form.discountType === "PERCENT" ? `${discountValue}% OFF` : `${formatNPR(discountValue)} OFF`}
                </span>
              )}
              {form.stock === "0" || form.stock === "" ? (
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
