"use client";

// Motorcycle (individual unit) create/edit dialog.

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { catalogApi } from "@/lib/api/catalog";
import { formatNPR, todayISO } from "@/lib/format";
import type { Motorcycle, Supplier } from "@/lib/types";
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
import { humanize } from "@/lib/format";

interface SpecificationForm {
  key: string;
  value: string;
  unit: string;
  group: string;
  displayOrder: string;
}

interface FormState {
  brandSlug: string;
  brandName: string;
  brandIsNew: boolean;
  brandLogoUrl: string;
  brandDescription: string;
  brandDisplayOrder: string;
  modelSlug: string;
  modelName: string;
  modelIsNew: boolean;
  year: string;
  displacement: string;
  modelCategory: string;
  modelWarranty: string;
  modelDescription: string;
  websiteDescription: string;
  modelIsActive: boolean;
  modelIsPublished: boolean;
  color: string;
  colorHex: string;
  variantPriceNpr: string;
  variantSellingPrice: string;
  variantSlug: string;
  variantName: string;
  variantIsNew: boolean;
  variantIsPublished: boolean;
  variantDisplayOrder: string;
  specifications: SpecificationForm[];
  vin: string;
  engineNo: string;
  regNo : string;
  costPrice: string;
  sellingPrice: string;
  isPricePublished: boolean;
  discount: string;
  warranty: string;
  supplierId: string;
  purchaseDate: string;
  description: string;
}

type NewCatalogEntity = "brandName" | "modelName" | "variantName" | null;

function catalogEntityLabel(entity: Exclude<NewCatalogEntity, null>): string {
  if (entity === "brandName") return "Brand";
  if (entity === "modelName") return "Model";
  return "Variant";
}

type StringFormField = {
  [K in keyof FormState]: FormState[K] extends string ? K : never;
}[keyof FormState];

function emptyForm(): FormState {
  return {
    brandSlug: "",
    brandName: "",
    brandIsNew: false,
    brandLogoUrl: "",
    brandDescription: "",
    brandDisplayOrder: "1",
    modelSlug: "",
    modelName: "",
    modelIsNew: false,
    year: String(new Date().getFullYear()),
    displacement: "",
    modelCategory: "",
    modelWarranty: "",
    modelDescription: "",
    websiteDescription: "",
    modelIsActive: true,
    modelIsPublished: true,
    color: "",
    colorHex: "",
    variantPriceNpr: "",
    variantSellingPrice: "",
    variantSlug: "",
    variantName: "",
    variantIsNew: false,
    variantIsPublished: true,
    variantDisplayOrder: "1",
    specifications: [],
    vin: "",
    engineNo: "",
    regNo : "",
    costPrice: "",
    sellingPrice: "",
    isPricePublished: true,
    discount: "0",
    warranty: "",
    supplierId: "",
    purchaseDate: todayISO(),
    description: "",
  };
}

export function MotorcycleFormDialog({
  open,
  onOpenChange,
  motorcycle,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  motorcycle?: Motorcycle | null;
  onSaved?: (m: Motorcycle) => void;
}) {
  const qc = useQueryClient();
  const [form, setForm] = useState<FormState>(() =>
    motorcycle
      ? {
          ...emptyForm(),
          brandName: motorcycle.brandName,
          modelName: motorcycle.modelName,
          year: String(motorcycle.modelYear ?? ""),
          displacement: motorcycle.displacement != null ? String(motorcycle.displacement) : "",
          color: motorcycle.color,
          variantName: motorcycle.variantName ?? "",
          vin: motorcycle.vin,
          engineNo: motorcycle.engineNo,
          regNo: motorcycle.regNo ?? "",
          costPrice: String(motorcycle.costPrice ?? 0),
          sellingPrice: String(motorcycle.sellingPrice ?? 0),
          discount: String(motorcycle.discount ?? 0),
          isPricePublished: motorcycle.isPricePublished ?? false,
          warranty: motorcycle.warranty ?? "",
          supplierId: motorcycle.supplierId ?? "",
          purchaseDate: motorcycle.purchaseDate ? motorcycle.purchaseDate.slice(0, 10) : "",
          description: motorcycle.description ?? "",
        }
      : emptyForm()
  );
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [newCatalogEntity, setNewCatalogEntity] = useState<NewCatalogEntity>(null);

const suppliersQ = useQuery({
  queryKey: ["suppliers"],
  queryFn: () =>
    api.get<{ content: Supplier[] }>("/api/suppliers"),
  enabled: open && !!motorcycle,
});

  const brandSlugsQ = useQuery({
    queryKey: ["motorcycle-brand-slugs"],
    queryFn: () => api.get<Record<string, string>>("/api/catalog/brands"),
    enabled: open && !motorcycle,
  });
  const modelSlugsQ = useQuery({
    queryKey: ["motorcycle-model-slugs", form.brandSlug],
    queryFn: () => api.get<Record<string, string>>(`/api/catalog/brands/${encodeURIComponent(form.brandSlug)}/models`),
    enabled: open && !motorcycle && !!form.brandSlug && !form.brandIsNew,
  });
  const variantSlugsQ = useQuery({
    queryKey: ["motorcycle-variant-slugs", form.modelSlug],
    queryFn: () => api.get<Record<string, string>>(`/api/catalog/models/${encodeURIComponent(form.modelSlug)}/variants`),
    enabled: open && !motorcycle && !!form.modelSlug && !form.modelIsNew,
  });
  const variantsQ = useQuery({
  queryKey: ["catalog", "variants", form.modelSlug],
  queryFn: () => catalogApi.variants(form.modelSlug),
  enabled: open && !motorcycle && !!form.modelSlug && !form.modelIsNew,
});

  const brandSlugs = brandSlugsQ.data ?? {};
  const modelSlugs = modelSlugsQ.data ?? {};
  const variants = variantsQ.data ?? [];
  const selectedVariant = variants.find((variant) => variant.id === form.variantSlug);
  const resolvedSellingPrice = form.variantIsNew
    ? Number(form.variantSellingPrice) || Number(form.variantPriceNpr) || 0
    : selectedVariant?.sellingPrice ?? selectedVariant?.priceNpr ?? 0;

  const set = (k: StringFormField, v: string) =>
    setForm((f) => ({ ...f, [k]: v }));

  function startNewCatalogEntry(entity: Exclude<NewCatalogEntity, null>) {
    setErrors((current) => ({ ...current, [entity]: "" }));
    setForm((current) => {
      if (entity === "brandName") {
        return {
          ...current,
          brandSlug: "",
          brandName: "",
          brandIsNew: false,
          brandLogoUrl: "",
          brandDescription: "",
          brandDisplayOrder: "1",
          modelSlug: "",
          modelName: "",
          modelIsNew: false,
          variantSlug: "",
          variantName: "",
          variantIsNew: false,
          variantPriceNpr: "",
          variantSellingPrice: "",
        };
      }
      if (entity === "modelName") {
        return {
          ...current,
          modelSlug: "",
          modelName: "",
          modelIsNew: false,
          displacement: "",
          modelCategory: "",
          modelWarranty: "",
          modelDescription: "",
          websiteDescription: "",
          modelIsActive: true,
          modelIsPublished: true,
          variantSlug: "",
          variantName: "",
          variantIsNew: false,
          variantPriceNpr: "",
          variantSellingPrice: "",
        };
      }
      return {
        ...current,
        variantSlug: "",
        variantName: "",
        variantIsNew: false,
        color: "",
        colorHex: "",
        variantPriceNpr: "",
        variantSellingPrice: "",
        variantIsPublished: true,
        variantDisplayOrder: "1",
        specifications: [],
      };
    });
    setNewCatalogEntity(entity);
  }

  function cancelNewCatalogEntry() {
    if (newCatalogEntity) {
      setForm((current) => {
        if (newCatalogEntity === "brandName") {
          return {
            ...current,
            brandSlug: "",
            brandName: "",
            brandIsNew: false,
            brandLogoUrl: "",
            brandDescription: "",
            modelSlug: "",
            modelName: "",
            modelIsNew: false,
            variantSlug: "",
            variantName: "",
            variantIsNew: false,
          };
        }
        if (newCatalogEntity === "modelName") {
          return {
            ...current,
            modelSlug: "",
            modelName: "",
            modelIsNew: false,
            displacement: "",
            modelCategory: "",
            modelWarranty: "",
            modelDescription: "",
            websiteDescription: "",
            variantSlug: "",
            variantName: "",
            variantIsNew: false,
          };
        }
        return {
          ...current,
          variantSlug: "",
          variantName: "",
          variantIsNew: false,
          color: "",
          colorHex: "",
          variantPriceNpr: "",
          variantSellingPrice: "",
          specifications: [],
        };
      });
    }
    setNewCatalogEntity(null);
  }

  function saveNewCatalogEntry() {
    if (!newCatalogEntity) return;
    const name = form[newCatalogEntity].trim();
    const modalErrors: Record<string, string> = {};
    if (!name) {
      modalErrors[newCatalogEntity] = `${catalogEntityLabel(newCatalogEntity)} is required`;
    }
    if (newCatalogEntity === "modelName" && form.displacement !== "" && (!isFinite(Number(form.displacement)) || Number(form.displacement) < 0)) {
      modalErrors.displacement = "Enter a valid engine displacement";
    }
    if (newCatalogEntity === "variantName" && !form.color.trim()) {
      modalErrors.color = "Color is required for a new variant";
    }
    if (newCatalogEntity === "variantName" && form.specifications.some((spec) => (spec.key.trim() || spec.value.trim()) && (!spec.key.trim() || !spec.value.trim()))) {
      modalErrors.specifications = "Each specification needs both a key and a value";
    }
    if (newCatalogEntity === "variantName" && (!isFinite(Number(form.variantPriceNpr)) || Number(form.variantPriceNpr) <= 0)) {
      modalErrors.variantPriceNpr = "Enter a positive list price";
    }
    if (newCatalogEntity === "variantName" && form.variantSellingPrice !== "" && (!isFinite(Number(form.variantSellingPrice)) || Number(form.variantSellingPrice) <= 0)) {
      modalErrors.variantSellingPrice = "Enter a positive selling price";
    }
    const modalErrorKeys = [newCatalogEntity, "displacement", "color", "specifications", "variantPriceNpr", "variantSellingPrice"];
    setErrors((current) => {
      const next = { ...current };
      modalErrorKeys.forEach((key) => delete next[key]);
      return { ...next, ...modalErrors };
    });
    if (Object.keys(modalErrors).length > 0) {
      return;
    }
    setForm((current) => {
      if (newCatalogEntity === "brandName") return { ...current, brandSlug: "", brandName: name, brandIsNew: true };
      if (newCatalogEntity === "modelName") return { ...current, modelSlug: "", modelName: name, modelIsNew: true };
      return { ...current, variantSlug: "", variantName: name, variantIsNew: true };
    });
    setNewCatalogEntity(null);
  }

  function selectExistingCatalogEntry(entity: Exclude<NewCatalogEntity, null>, slug: string, name: string) {
    setForm((current) => {
      if (entity === "brandName") {
        return {
          ...current,
          brandSlug: slug,
          brandName: name,
          brandIsNew: false,
          brandLogoUrl: "",
          brandDescription: "",
          modelSlug: "",
          modelName: "",
          modelIsNew: false,
          variantSlug: "",
          variantName: "",
          variantIsNew: false,
        };
      }
      if (entity === "modelName") {
        return {
          ...current,
          modelSlug: slug,
          modelName: name,
          modelIsNew: false,
          displacement: "",
          modelCategory: "",
          modelWarranty: "",
          modelDescription: "",
          websiteDescription: "",
          variantSlug: "",
          variantName: "",
          variantIsNew: false,
        };
      }
      return {
        ...current,
        variantSlug: slug,
        variantName: name,
        variantIsNew: false,
        color: "",
        colorHex: "",
        variantPriceNpr: "",
        variantSellingPrice: "",
        specifications: [],
      };
    });
  }

  async function save() {
    const errs: Record<string, string> = {};
    const brandName = form.brandName.trim();
    if (!brandName) errs.brandName = "Brand is required";
    if (!form.modelName.trim()) errs.modelName = "Model is required";
    const year = Number(form.year);
    if (!form.year || !isFinite(year) || year < 1900 || year > 2100) errs.year = "Enter a valid year";
    if (!form.variantName.trim()) errs.variantName = "Variant is required";
    if (form.variantIsNew && !form.color.trim()) errs.color = "Color is required for a new variant";
    if (!form.vin.trim()) errs.vin = "VIN / chassis number is required";
    if (form.vin.trim().length > 17) errs.vin = "VIN must be 17 characters or fewer";
    if (!form.engineNo.trim()) errs.engineNo = "Engine number is required";
    if (form.engineNo.trim().length > 40) errs.engineNo = "Engine number must be 40 characters or fewer";
    if (form.regNo.trim().length > 20) errs.regNo = "Registration number must be 20 characters or fewer";
    if (!form.purchaseDate) errs.purchaseDate = "Purchase date is required";
    if (form.purchaseDate > todayISO()) errs.purchaseDate = "Purchase date cannot be in the future";
    if (form.costPrice !== "" && (!isFinite(Number(form.costPrice)) || Number(form.costPrice) < 0))
      errs.costPrice = "Enter a valid non-negative cost price";
    if (form.specifications.some((spec) => (spec.key.trim() || spec.value.trim()) && (!spec.key.trim() || !spec.value.trim()))) {
      errs.specifications = "Each specification needs both a key and a value";
    }
    if (motorcycle && (form.sellingPrice === "" || isNaN(Number(form.sellingPrice)) || Number(form.sellingPrice) < 0))
      errs.sellingPrice = "Selling price is required";
    if (form.variantIsNew && (!isFinite(Number(form.variantPriceNpr)) || Number(form.variantPriceNpr) <= 0))
      errs.variantPriceNpr = "Enter a positive list price";
    if (form.variantIsNew && form.variantSellingPrice !== "" && (!isFinite(Number(form.variantSellingPrice)) || Number(form.variantSellingPrice) <= 0))
      errs.variantSellingPrice = "Enter a positive selling price";
    if (!motorcycle && (!Number.isFinite(resolvedSellingPrice) || resolvedSellingPrice <= 0))
      errs.variantName = "The selected variant must have a positive list or selling price";
    setErrors(errs);
    if (Object.keys(errs).length > 0) {
      toast.error("Please fix the highlighted fields");
      return;
    }

    const payload: Record<string, unknown> = motorcycle
      ? {
          brandName,
          modelName: form.modelName.trim(),
          year: Math.trunc(year),
          displacement: form.displacement === "" ? null : Number(form.displacement),
          color: form.color.trim(),
          variantName: form.variantName.trim() || null,
          vin: form.vin.trim(),
          engineNo: form.engineNo.trim(),
          regNo: form.regNo.trim() || null,
          sellingPrice: Number(form.sellingPrice) || 0,
          discount: Number(form.discount) || 0,
          warranty: form.warranty.trim() || null,
          supplierId: form.supplierId || null,
          purchaseDate: form.purchaseDate || null,
          description: form.description.trim() || null,
        }
      : {
            brand: {
            name: brandName,
            ...(form.brandIsNew && {
              logoUrl: form.brandLogoUrl.trim() || undefined,
              description: form.brandDescription.trim() || undefined,
              displayOrder: Number(form.brandDisplayOrder) || 1,
            }),
          },
          model: {
            name: form.modelName.trim(),
            ...(form.modelIsNew && {
              modelYear: Math.trunc(year),
              displacement: form.displacement === "" ? undefined : Number(form.displacement),
              category: form.modelCategory.trim() || undefined,
              warranty: form.modelWarranty.trim() || undefined,
              description: form.modelDescription.trim() || undefined,
              websiteDescription: form.websiteDescription.trim() || undefined,
              isActive: form.modelIsActive,
              isPublished: form.modelIsPublished,
            }),
          },
          variant: {
            name: form.variantName.trim(),
            ...(form.variantIsNew && {
              color: form.color.trim() || undefined,
              colorHex: form.colorHex.trim() || undefined,
              priceNpr: form.variantPriceNpr === "" ? undefined : Number(form.variantPriceNpr),
              sellingPrice: form.variantSellingPrice === "" ? undefined : Number(form.variantSellingPrice),
              isPublished: form.variantIsPublished,
              displayOrder: Number(form.variantDisplayOrder) || 1,
              specifications: form.specifications
                .filter((spec) => spec.key.trim() || spec.value.trim())
                .map((spec, index) => ({
                  key: spec.key.trim(),
                  value: spec.value.trim(),
                  unit: spec.unit.trim() || null,
                  group: spec.group.trim() || null,
                  displayOrder: Number(spec.displayOrder) || index + 1,
                })),
            }),
          },
          motorcycle: {
            engineNo: form.engineNo.trim(),
            vin: form.vin.trim(),
            regNo: form.regNo.trim() || null,
            modelYear: Math.trunc(year),
            purchaseDate: form.purchaseDate,
            costPrice: Number(form.costPrice) || 0,
            sellingPrice: resolvedSellingPrice,
            isPricePublished: form.isPricePublished,
            notes: form.description.trim() || undefined,
          },
        };

    setSaving(true);
    try {
      if (motorcycle) {
        await api.put(`/api/motorcycles/${motorcycle.id}`, {
          regNo: form.regNo.trim() || null,
          notes: form.description.trim() || null,
          isPricePublished: form.isPricePublished,
          modelYear: Number(form.year),
        });
        if (Number(form.sellingPrice) !== Number(motorcycle.sellingPrice ?? 0)) {
          await api.patch(`/api/motorcycles/${motorcycle.id}/sell-price`, {
            sellPrice: Number(form.sellingPrice),
            reason: "Updated from motorcycle inventory",
          });
        }
        toast.success("Motorcycle updated");
        qc.invalidateQueries({ queryKey: ["motorcycles"] });
        qc.invalidateQueries({ queryKey: ["motorcycle"] });
        qc.invalidateQueries({ queryKey: ["website-motorcycles"] });
        qc.invalidateQueries({ queryKey: ["website-overview"] });
      } else {
        const res = await api.post<Motorcycle>("/api/motorcycles", payload);
        toast.success("Motorcycle added to inventory");
        qc.invalidateQueries({ queryKey: ["motorcycles"] });
        qc.invalidateQueries({ queryKey: ["catalog", "brand-options"] });
        qc.invalidateQueries({ queryKey: ["catalog", "model-options"] });
        qc.invalidateQueries({ queryKey: ["catalog", "variants", form.modelSlug] });
        qc.invalidateQueries({ queryKey: ["website-motorcycles"] });
        qc.invalidateQueries({ queryKey: ["website-overview"] });
        onSaved?.(res);
      }
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save motorcycle");
    } finally {
      setSaving(false);
    }
  }

  const err = (k: string) =>
    errors[k] ? <p className="text-[11px] text-red-600">{errors[k]}</p> : null;

  return (
    <>
    <Dialog
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen && newCatalogEntity) cancelNewCatalogEntry();
        onOpenChange(isOpen);
      }}
    >
      <DialogContent className="sm:max-w-3xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base">
            {motorcycle ? "Edit Motorcycle" : "Add Motorcycle"}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <section className="space-y-3">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Unit Identification & Specifications</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Brand *</Label>
                {motorcycle ? (
                  <Input className="h-8 text-sm" value={form.brandName} onChange={(e) => set("brandName", e.target.value)} placeholder="e.g. CFMoto" />
                ) : (
                  <Select
                    value={form.brandIsNew ? "__new_brand_selected" : form.brandSlug || "__none"}
                    onValueChange={(value) => {
                      if (value === "__new_brand") {
                        startNewCatalogEntry("brandName");
                        return;
                      }
                      if (value === "__new_brand_selected") return;
                      selectExistingCatalogEntry(
                        "brandName",
                        value === "__none" ? "" : value,
                        value === "__none" ? "" : brandSlugs[value] ?? ""
                      );
                    }}
                  >
                    <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Select existing brand" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none" className="text-xs">Select existing brand</SelectItem>
                      {form.brandIsNew && form.brandName && <SelectItem value="__new_brand_selected" className="text-xs">New: {form.brandName}</SelectItem>}
                      {Object.entries(brandSlugs).map(([slug, name]) => (
                        <SelectItem key={slug} value={slug} className="text-xs">{name}</SelectItem>
                      ))}
                      <SelectSeparator />
                      <SelectItem value="__new_brand" className="text-xs">+ New brand</SelectItem>
                    </SelectContent>
                  </Select>
                )}
                {err("brandName")}
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Model *</Label>
                {motorcycle ? (
                  <Input className="h-8 text-sm" value={form.modelName} onChange={(e) => set("modelName", e.target.value)} placeholder="e.g. 450NK" />
                ) : (
                  <Select
                    value={form.modelIsNew ? "__new_model_selected" : form.modelSlug || "__none"}
                    disabled={!form.brandName}
                    onValueChange={(value) => {
                      if (value === "__new_model") {
                        startNewCatalogEntry("modelName");
                        return;
                      }
                      if (value === "__new_model_selected") return;
                      selectExistingCatalogEntry(
                        "modelName",
                        value === "__none" ? "" : value,
                        value === "__none" ? "" : modelSlugs[value] ?? ""
                      );
                    }}
                  >
                    <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Select existing modelName" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none" className="text-xs">Select existing model</SelectItem>
                      {form.modelIsNew && form.modelName && <SelectItem value="__new_model_selected" className="text-xs">New: {form.modelName}</SelectItem>}
                      {Object.entries(modelSlugs).map(([slug, name]) => (
                        <SelectItem key={slug} value={slug} className="text-xs">{name}</SelectItem>
                      ))}
                      <SelectSeparator />
                      <SelectItem value="__new_model" className="text-xs">+ New model</SelectItem>
                    </SelectContent>
                  </Select>
                )}
                {err("modelName")}
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Model year *</Label>
                <Input type="number" className="h-8 text-sm" value={form.year} onChange={(e) => set("year", e.target.value)} />
                {err("year")}
              </div>
              {motorcycle && (
                <div className="space-y-1">
                  <Label className="text-xs">Color *</Label>
                  <Input className="h-8 text-sm" value={form.color} onChange={(e) => set("color", e.target.value)} placeholder="e.g. Titanium Grey" />
                  {err("color")}
                </div>
              )}
              <div className="space-y-1">
                <Label className="text-xs">Variant *</Label>
                {motorcycle ? (
                  <Input className="h-8 text-sm" value={form.variantName} onChange={(e) => set("variantName", e.target.value)} placeholder="e.g. ABS" />
                ) : (
                  <Select value={form.variantIsNew ? "__new_variant_selected" : form.variantSlug || "__none"} disabled={!form.modelName} onValueChange={(value) => {
                    if (value === "__new_variant") {
                      startNewCatalogEntry("variantName");
                      return;
                    }
                    if (value === "__new_variant_selected") return;
                    selectExistingCatalogEntry(
                      "variantName",
                      value === "__none" ? "" : value,
                      value === "__none" ? "" : variants.find((variant) => variant.id === value)?.name ?? ""
                    );
                  }}>
                    <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Select existing variant" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none" className="text-xs">Select existing variant</SelectItem>
                      {form.variantIsNew && form.variantName && <SelectItem value="__new_variant_selected" className="text-xs">New: {form.variantName}</SelectItem>}
                      {variants.map((variant) => (
                        <SelectItem key={variant.id} value={variant.id} className="text-xs">{variant.name} · {variant.color}</SelectItem>
                      ))}
                      <SelectSeparator />
                      <SelectItem value="__new_variant" className="text-xs">+ New variant</SelectItem>
                    </SelectContent>
                  </Select>
                )}
                {err("variantName")}
              </div>
              <div className="space-y-1">
                <Label className="text-xs">VIN / Chassis *</Label>
                <Input maxLength={17} className="h-8 text-sm font-mono" value={form.vin} onChange={(e) => set("vin", e.target.value.toUpperCase())} placeholder="Unique chassis number" />
                {err("vin")}
              </div>
              {!motorcycle && (brandSlugsQ.isError || modelSlugsQ.isError || variantsQ.isError) && (
                <p role="alert" className="text-xs text-red-600 sm:col-span-2">
                  Could not load one or more catalog options.
                  {brandSlugsQ.error instanceof Error && ` Brand: ${brandSlugsQ.error.message}`}
                  {modelSlugsQ.error instanceof Error && ` Model: ${modelSlugsQ.error.message}`}
                  {variantsQ.error instanceof Error && ` Variant: ${variantsQ.error.message}`}
                </p>
              )}
              <div className="space-y-1">
                <Label className="text-xs">Engine number *</Label>
                <Input maxLength={40} className="h-8 text-sm font-mono" value={form.engineNo} onChange={(e) => set("engineNo", e.target.value.toUpperCase())} placeholder="Unique engine number" />
                {err("engineNo")}
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Registration number</Label>
                <Input maxLength={20} className="h-8 text-sm font-mono" value={form.regNo} onChange={(e) => set("regNo", e.target.value.toUpperCase())} placeholder="e.g. GA 01 PA 1234 (if registered)" />
                {err("regNo")}
              </div>
            </div>
          </section>

          <Separator />

          <section className="space-y-3">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Pricing</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Cost price (Rs.)</Label>
                <Input type="number" min="0" className="h-8 text-sm" value={form.costPrice} onChange={(e) => set("costPrice", e.target.value)} disabled={!!motorcycle} />
                {err("costPrice")}
              </div>
              {motorcycle ? (
                <div className="space-y-1">
                  <Label className="text-xs">Selling price (Rs.) *</Label>
                  <Input type="number" min="0" className="h-8 text-sm" value={form.sellingPrice} onChange={(e) => set("sellingPrice", e.target.value)} />
                  {err("sellingPrice")}
                </div>
              ) : (
                <div className="space-y-1">
                  <Label className="text-xs">Variant selling price</Label>
                  <div className="h-8 flex items-center rounded-md border bg-slate-50 px-3 text-sm text-slate-700">
                    {resolvedSellingPrice > 0 ? formatNPR(resolvedSellingPrice) : "Set a list or selling price on the variant"}
                  </div>
                </div>
              )}
              {motorcycle && <div className="space-y-1">
                <Label className="text-xs">Discount (Rs.)</Label>
                <Input type="number" min="0" className="h-8 text-sm" value={form.discount} onChange={(e) => set("discount", e.target.value)} disabled />
              </div>}
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input type="checkbox" checked={form.isPricePublished} onChange={(e) => setForm((f) => ({ ...f, isPricePublished: e.target.checked }))} />
              Publish this price
            </label>
          </section>

          <Separator />

          <section className="space-y-3">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Inventory & Procurement</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {motorcycle && <div className="space-y-1">
                <Label className="text-xs">Warranty</Label>
                <Input className="h-8 text-sm" value={form.warranty} onChange={(e) => set("warranty", e.target.value)} placeholder="e.g. 2 years / 30,000 km" />
              </div>}
              {motorcycle && <div className="space-y-1">
                <Label className="text-xs">Supplier</Label>
                <Select value={form.supplierId || "__none"} onValueChange={(v) => set("supplierId", v === "__none" ? "" : v)}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none" className="text-xs">— None —</SelectItem>
                    {(suppliersQ.data?.content ?? []).map((s) => (
                      <SelectItem key={s.id} value={s.id} className="text-xs">{s.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>}
              <div className="space-y-1">
                <Label className="text-xs">Purchase date *</Label>
                <Input type="date" className="h-8 text-sm" value={form.purchaseDate} onChange={(e) => set("purchaseDate", e.target.value)} />
                {err("purchaseDate")}
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">{motorcycle ? "Description" : "Notes"}</Label>
              <Textarea className="text-sm min-h-14" value={form.description} onChange={(e) => set("description", e.target.value)} placeholder="Optional notes about this unit" />
            </div>
          </section>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button size="sm" className="h-8 text-xs" onClick={save} disabled={saving}>
            {saving ? "Saving..." : motorcycle ? "Save changes" : "Add motorcycle"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    <Dialog
      open={newCatalogEntity !== null}
      onOpenChange={(isOpen) => {
        if (!isOpen) cancelNewCatalogEntry();
      }}
    >
      <DialogContent className="sm:max-w-3xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base">
            {newCatalogEntity ? `New ${catalogEntityLabel(newCatalogEntity)}` : "New catalog item"}
          </DialogTitle>
        </DialogHeader>

        {newCatalogEntity === "brandName" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1 sm:col-span-2">
              <Label className="text-xs">Brand name *</Label>
              <Input className="h-8 text-sm" value={form.brandName} onChange={(e) => set("brandName", e.target.value)} placeholder="e.g. CFMoto" />
              {err("brandName")}
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Logo URL</Label>
              <Input className="h-8 text-sm" value={form.brandLogoUrl} onChange={(e) => set("brandLogoUrl", e.target.value)} placeholder="https://..." />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Display order</Label>
              <Input type="number" className="h-8 text-sm" value={form.brandDisplayOrder} onChange={(e) => set("brandDisplayOrder", e.target.value)} />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label className="text-xs">Description</Label>
              <Textarea className="text-sm min-h-14" value={form.brandDescription} onChange={(e) => set("brandDescription", e.target.value)} />
            </div>
          </div>
        )}

        {newCatalogEntity === "modelName" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1 sm:col-span-2">
              <Label className="text-xs">Model name *</Label>
              <Input className="h-8 text-sm" value={form.modelName} onChange={(e) => set("modelName", e.target.value)} placeholder="e.g. 450MT" />
              {err("modelName")}
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Engine displacement (cc)</Label>
              <Input type="number" min="0" className="h-8 text-sm" value={form.displacement} onChange={(e) => set("displacement", e.target.value)} placeholder="e.g. 449.5" />
              {err("displacement")}
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Category</Label>
              <Input className="h-8 text-sm" value={form.modelCategory} onChange={(e) => set("modelCategory", e.target.value)} placeholder="e.g. ADVENTURE" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Warranty</Label>
              <Input className="h-8 text-sm" value={form.modelWarranty} onChange={(e) => set("modelWarranty", e.target.value)} placeholder="e.g. 2 Years" />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label className="text-xs">Model description</Label>
              <Textarea className="text-sm min-h-14" value={form.modelDescription} onChange={(e) => set("modelDescription", e.target.value)} />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label className="text-xs">Website description</Label>
              <Textarea className="text-sm min-h-14" value={form.websiteDescription} onChange={(e) => set("websiteDescription", e.target.value)} />
            </div>
            <div className="flex gap-4 sm:col-span-2">
              <label className="flex items-center gap-2 text-xs text-slate-600">
                <input type="checkbox" checked={form.modelIsActive} onChange={(e) => setForm((f) => ({ ...f, modelIsActive: e.target.checked }))} />
                Active
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-600">
                <input type="checkbox" checked={form.modelIsPublished} onChange={(e) => setForm((f) => ({ ...f, modelIsPublished: e.target.checked }))} />
                Published
              </label>
            </div>
          </div>
        )}

        {newCatalogEntity === "variantName" && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1 sm:col-span-2">
                <Label className="text-xs">Variant name *</Label>
                <Input className="h-8 text-sm" value={form.variantName} onChange={(e) => set("variantName", e.target.value)} placeholder="e.g. 450MT Zephyr Blue" />
                {err("variantName")}
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Color *</Label>
                <Input className="h-8 text-sm" value={form.color} onChange={(e) => set("color", e.target.value)} placeholder="e.g. Zephyr Blue" />
                {err("color")}
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Color hex</Label>
                <Input className="h-8 text-sm" value={form.colorHex} onChange={(e) => set("colorHex", e.target.value)} placeholder="#245B91" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">List price (Rs.) *</Label>
                <Input type="number" min="0.01" step="0.01" className="h-8 text-sm" value={form.variantPriceNpr} onChange={(e) => set("variantPriceNpr", e.target.value)} placeholder="Required catalog list price" />
                {err("variantPriceNpr")}
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Selling price (Rs.)</Label>
                <Input type="number" min="0.01" step="0.01" className="h-8 text-sm" value={form.variantSellingPrice} onChange={(e) => set("variantSellingPrice", e.target.value)} placeholder="Optional" />
                {err("variantSellingPrice")}
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Display order</Label>
                <Input type="number" className="h-8 text-sm" value={form.variantDisplayOrder} onChange={(e) => set("variantDisplayOrder", e.target.value)} />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input type="checkbox" checked={form.variantIsPublished} onChange={(e) => setForm((f) => ({ ...f, variantIsPublished: e.target.checked }))} />
              Publish variant
            </label>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs">Specifications</Label>
                <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => setForm((f) => ({
                  ...f,
                  specifications: [...f.specifications, { key: "", value: "", unit: "", group: "ENGINE", displayOrder: String(f.specifications.length + 1) }],
                }))}>
                  Add specification
                </Button>
              </div>
              <div className="w-full overflow-hidden rounded-md border">
                <table className="w-full table-fixed text-left text-xs" aria-label="Variant specifications">
                  <colgroup>
                    <col className="w-[18%]" />
                    <col className="w-[20%]" />
                    <col className="w-[12%]" />
                    <col className="w-[16%]" />
                    <col className="w-[16%]" />
                    <col className="w-[18%]" />
                  </colgroup>
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th scope="col" className="px-1 py-2 font-medium">Key</th>
                      <th scope="col" className="px-1 py-2 font-medium">Value</th>
                      <th scope="col" className="px-1 py-2 font-medium">Unit</th>
                      <th scope="col" className="px-1 py-2 font-medium">Group</th>
                      <th scope="col" className="px-1 py-2 font-medium leading-tight">Display order</th>
                      <th scope="col" className="px-1 py-2 font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {form.specifications.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-3 py-4 text-center text-slate-500">No specifications added.</td>
                      </tr>
                    ) : form.specifications.map((spec, index) => (
                      <tr key={index}>
                        {(["key", "value", "unit", "group", "displayOrder"] as const).map((field) => (
                          <td key={field} className="p-1">
                            <Input
                              className="h-8 w-full min-w-0 px-1 text-[11px]"
                              type={field === "displayOrder" ? "number" : "text"}
                              aria-label={`Specification ${index + 1} ${field}`}
                              placeholder={field === "displayOrder" ? "Order" : field[0].toUpperCase() + field.slice(1)}
                              value={spec[field]}
                              onChange={(e) => setForm((f) => ({
                                ...f,
                                specifications: f.specifications.map((row, rowIndex) =>
                                  rowIndex === index ? { ...row, [field]: e.target.value } : row
                                ),
                              }))}
                            />
                          </td>
                        ))}
                        <td className="p-1">
                          <Button type="button" variant="ghost" size="sm" className="h-8 w-full px-1 text-[11px] text-red-600" aria-label={`Remove specification ${index + 1}`} onClick={() => setForm((f) => ({
                            ...f,
                            specifications: f.specifications.filter((_, rowIndex) => rowIndex !== index),
                          }))}>
                            Remove
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {err("specifications")}
            </div>
          </div>
        )}

        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" size="sm" className="h-8 text-xs" onClick={cancelNewCatalogEntry}>
            Cancel
          </Button>
          <Button type="button" size="sm" className="h-8 text-xs" onClick={saveNewCatalogEntry}>
            Use {newCatalogEntity ? catalogEntityLabel(newCatalogEntity).toLowerCase() : "item"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    </>
  );
}
