"use client";

// Motorcycle (individual unit) create/edit dialog.

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Globe2, Info } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/store";
import { canViewCost } from "@/lib/permissions";
import { todayISO, formatNPR } from "@/lib/format";
import type { Motorcycle, Supplier } from "@/lib/types";
import { MOTORCYCLE_STATUSES } from "@/lib/types";
import { ImageManager, WebsitePricePreview } from "@/components/shared/image-manager";
import { StringListEditor } from "@/components/website/shared";
import { parseHighlights, parseImages } from "@/components/website/hooks";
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
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { humanize } from "@/lib/format";

const BRAND_OPTIONS = ["CFMoto", "KTM", "Royal Enfield"];

interface FormState {
  brandPreset: string;
  brandCustom: string;
  model: string;
  year: string;
  displacement: string;
  color: string;
  variant: string;
  vin: string;
  engineNumber: string;
  regNumber: string;
  costPrice: string;
  sellingPrice: string;
  discount: string;
  status: string;
  location: string;
  warranty: string;
  supplierId: string;
  purchaseDate: string;
  description: string;
  // Website listing
  publishToWebsite: boolean;
  websiteImages: string[];
  websiteDescription: string;
  websiteHighlights: string[];
  websiteDiscountPercent: string;
}

function emptyForm(): FormState {
  return {
    brandPreset: "CFMoto",
    brandCustom: "",
    model: "",
    year: String(new Date().getFullYear()),
    displacement: "",
    color: "",
    variant: "",
    vin: "",
    engineNumber: "",
    regNumber: "",
    costPrice: "",
    sellingPrice: "",
    discount: "0",
    status: "IN_STOCK",
    location: "",
    warranty: "",
    supplierId: "",
    purchaseDate: todayISO(),
    description: "",
    publishToWebsite: true,
    websiteImages: [],
    websiteDescription: "",
    websiteHighlights: [],
    websiteDiscountPercent: "0",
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
  const user = useAuth((s) => s.user);
  const seeCost = canViewCost(user);
  const qc = useQueryClient();
  const [form, setForm] = useState<FormState>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (motorcycle) {
      const preset = BRAND_OPTIONS.includes(motorcycle.brand) ? motorcycle.brand : "Other";
      setForm({
        brandPreset: preset,
        brandCustom: preset === "Other" ? motorcycle.brand : "",
        model: motorcycle.model,
        year: String(motorcycle.year),
        displacement: motorcycle.displacement != null ? String(motorcycle.displacement) : "",
        color: motorcycle.color,
        variant: motorcycle.variant ?? "",
        vin: motorcycle.vin,
        engineNumber: motorcycle.engineNumber,
        regNumber: motorcycle.regNumber ?? "",
        costPrice: String(motorcycle.costPrice ?? 0),
        sellingPrice: String(motorcycle.sellingPrice ?? 0),
        discount: String(motorcycle.discount ?? 0),
        status: motorcycle.status,
        location: motorcycle.location ?? "",
        warranty: motorcycle.warranty ?? "",
        supplierId: motorcycle.supplierId ?? "",
        purchaseDate: motorcycle.purchaseDate ? motorcycle.purchaseDate.slice(0, 10) : "",
        description: motorcycle.description ?? "",
        publishToWebsite: motorcycle.websiteStatus === "PUBLISHED",
        websiteImages: parseImages(motorcycle.websiteImages),
        websiteDescription: motorcycle.websiteDescription ?? "",
        websiteHighlights: parseHighlights(motorcycle.websiteHighlights),
        websiteDiscountPercent: String(motorcycle.websiteDiscountPercent ?? 0),
      });
    } else {
      setForm(emptyForm());
    }
  }, [open, motorcycle?.id]);

  const suppliersQ = useQuery({
    queryKey: ["suppliers"],
    queryFn: () => api.get<{ items: Supplier[] }>("/api/suppliers"),
    enabled: open && seeCost,
  });

  const set = (k: keyof FormState, v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function save() {
    const errs: Record<string, string> = {};
    const brand = form.brandPreset === "Other" ? form.brandCustom.trim() : form.brandPreset;
    if (!brand) errs.brand = "Brand is required";
    if (!form.model.trim()) errs.model = "Model is required";
    const year = Number(form.year);
    if (!form.year || !isFinite(year) || year < 1990 || year > 2100) errs.year = "Enter a valid year";
    if (!form.color.trim()) errs.color = "Color is required";
    if (!form.vin.trim()) errs.vin = "VIN / chassis number is required";
    if (!form.engineNumber.trim()) errs.engineNumber = "Engine number is required";
    if (form.sellingPrice === "" || isNaN(Number(form.sellingPrice)) || Number(form.sellingPrice) < 0)
      errs.sellingPrice = "Selling price is required";
    setErrors(errs);
    if (Object.keys(errs).length > 0) {
      toast.error("Please fix the highlighted fields");
      return;
    }

    const payload: Record<string, unknown> = {
      brand,
      model: form.model.trim(),
      year: Math.trunc(year),
      displacement: form.displacement === "" ? null : Math.trunc(Number(form.displacement)),
      color: form.color.trim(),
      variant: form.variant.trim() || null,
      vin: form.vin.trim(),
      engineNumber: form.engineNumber.trim(),
      regNumber: form.regNumber.trim() || null,
      sellingPrice: Number(form.sellingPrice) || 0,
      discount: Number(form.discount) || 0,
      status: form.status,
      location: form.location.trim() || null,
      warranty: form.warranty.trim() || null,
      supplierId: form.supplierId || null,
      purchaseDate: form.purchaseDate || null,
      description: form.description.trim() || null,
      // Website listing — the API auto-blocks publishing for sold/delivered units
      websiteStatus: form.publishToWebsite ? "PUBLISHED" : "UNPUBLISHED",
      websiteImages: form.websiteImages,
      websiteDescription: form.websiteDescription.trim() || null,
      websiteHighlights: form.websiteHighlights,
      websiteDiscountPercent: Math.min(100, Math.max(0, Number(form.websiteDiscountPercent) || 0)),
    };

    setSaving(true);
    try {
      if (motorcycle) {
        payload.costPrice = Number(form.costPrice) || 0;
        const res = await api.patch<{ motorcycle: Motorcycle }>(
          `/api/motorcycle-details?id=${motorcycle.id}`,
          payload
        );
        toast.success("Motorcycle updated");
        qc.invalidateQueries({ queryKey: ["motorcycles"] });
        qc.invalidateQueries({ queryKey: ["motorcycle"] });
        qc.invalidateQueries({ queryKey: ["website-motorcycles"] });
        qc.invalidateQueries({ queryKey: ["website-overview"] });
        onSaved?.(res.motorcycle);
      } else {
        if (seeCost) payload.costPrice = Number(form.costPrice) || 0;
        const res = await api.post<{ motorcycle: Motorcycle }>("/api/motorcycles", payload);
        toast.success(
          form.publishToWebsite && form.status !== "SOLD" && form.status !== "DELIVERED"
            ? "Motorcycle added & published to the website"
            : "Motorcycle added to inventory"
        );
        qc.invalidateQueries({ queryKey: ["motorcycles"] });
        qc.invalidateQueries({ queryKey: ["website-motorcycles"] });
        qc.invalidateQueries({ queryKey: ["website-overview"] });
        onSaved?.(res.motorcycle);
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
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base">
            {motorcycle ? "Edit Motorcycle" : "Add Motorcycle"}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <section className="space-y-3">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Unit Identification</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Brand *</Label>
                <Select value={form.brandPreset} onValueChange={(v) => set("brandPreset", v)}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {BRAND_OPTIONS.map((b) => (
                      <SelectItem key={b} value={b} className="text-xs">{b}</SelectItem>
                    ))}
                    <SelectItem value="Other" className="text-xs">Other</SelectItem>
                  </SelectContent>
                </Select>
                {form.brandPreset === "Other" && (
                  <Input className="h-8 text-sm mt-1" value={form.brandCustom} onChange={(e) => set("brandCustom", e.target.value)} placeholder="Enter brand name" />
                )}
                {err("brand")}
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Model *</Label>
                <Input className="h-8 text-sm" value={form.model} onChange={(e) => set("model", e.target.value)} placeholder="e.g. 450NK" />
                {err("model")}
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Year *</Label>
                <Input type="number" className="h-8 text-sm" value={form.year} onChange={(e) => set("year", e.target.value)} />
                {err("year")}
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Engine (cc)</Label>
                <Input type="number" className="h-8 text-sm" value={form.displacement} onChange={(e) => set("displacement", e.target.value)} placeholder="e.g. 450" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Color *</Label>
                <Input className="h-8 text-sm" value={form.color} onChange={(e) => set("color", e.target.value)} placeholder="e.g. Titanium Grey" />
                {err("color")}
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Variant</Label>
                <Input className="h-8 text-sm" value={form.variant} onChange={(e) => set("variant", e.target.value)} placeholder="e.g. ABS" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">VIN / Chassis *</Label>
                <Input className="h-8 text-sm font-mono" value={form.vin} onChange={(e) => set("vin", e.target.value.toUpperCase())} placeholder="Unique chassis number" />
                {err("vin")}
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Engine number *</Label>
                <Input className="h-8 text-sm font-mono" value={form.engineNumber} onChange={(e) => set("engineNumber", e.target.value.toUpperCase())} placeholder="Unique engine number" />
                {err("engineNumber")}
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Registration number</Label>
                <Input className="h-8 text-sm font-mono" value={form.regNumber} onChange={(e) => set("regNumber", e.target.value.toUpperCase())} placeholder="e.g. GA 01 PA 1234 (if registered)" />
              </div>
            </div>
          </section>

          <Separator />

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
                <Label className="text-xs">Discount (Rs.)</Label>
                <Input type="number" min="0" className="h-8 text-sm" value={form.discount} onChange={(e) => set("discount", e.target.value)} />
              </div>
            </div>
          </section>

          <Separator />

          <section className="space-y-3">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Inventory & Procurement</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Status</Label>
                <Select value={form.status} onValueChange={(v) => set("status", v)}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {MOTORCYCLE_STATUSES.map((s) => (
                      <SelectItem key={s} value={s} className="text-xs">{humanize(s)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Showroom location</Label>
                <Input className="h-8 text-sm" value={form.location} onChange={(e) => set("location", e.target.value)} placeholder="e.g. Showroom floor / Store" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Warranty</Label>
                <Input className="h-8 text-sm" value={form.warranty} onChange={(e) => set("warranty", e.target.value)} placeholder="e.g. 2 years / 30,000 km" />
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
              <div className="space-y-1">
                <Label className="text-xs">Purchase date</Label>
                <Input type="date" className="h-8 text-sm" value={form.purchaseDate} onChange={(e) => set("purchaseDate", e.target.value)} />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Description</Label>
              <Textarea className="text-sm min-h-14" value={form.description} onChange={(e) => set("description", e.target.value)} placeholder="Optional notes about this unit" />
            </div>
          </section>

          <Separator />

          <section className="space-y-3">
            <div className="flex items-center gap-1.5">
              <Globe2 className="h-3.5 w-3.5 text-orange-600" />
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Website Listing</p>
            </div>

            <div className="flex items-start justify-between gap-3 rounded-md border border-orange-200 bg-orange-50/60 px-3 py-2.5">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-800">Publish to website</p>
                <p className="text-[11px] text-muted-foreground">
                  With this on, the bike goes live as soon as it is saved. Sold or delivered units are removed from the website automatically.
                </p>
              </div>
              <Switch
                checked={form.publishToWebsite}
                onCheckedChange={(v) => setForm((f) => ({ ...f, publishToWebsite: v }))}
                aria-label="Publish to website"
              />
            </div>

            {form.status === "SOLD" || form.status === "DELIVERED" ? (
              <p className="flex items-start gap-1.5 rounded-md border bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                <Info className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                This unit is {humanize(form.status).toLowerCase()} — it will not appear on the website even if publishing is on.
              </p>
            ) : null}

            <ImageManager
              images={form.websiteImages}
              onChange={(imgs) => setForm((f) => ({ ...f, websiteImages: imgs }))}
              max={8}
              kind="motorcycle"
            />

            <div className="space-y-1">
              <Label className="text-xs">Public description</Label>
              <Textarea
                className="text-sm min-h-16"
                value={form.websiteDescription}
                onChange={(e) => set("websiteDescription", e.target.value)}
                placeholder="What customers see on the website listing — selling points, condition, extras..."
              />
            </div>

            <StringListEditor
              label="Key highlights"
              values={form.websiteHighlights}
              onChange={(hs) => setForm((f) => ({ ...f, websiteHighlights: hs }))}
              placeholder="e.g. 450cc liquid-cooled engine"
              max={6}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Website discount (%)</Label>
                <Input
                  type="number"
                  min="0"
                  max="100"
                  className="h-8 text-sm"
                  value={form.websiteDiscountPercent}
                  onChange={(e) => set("websiteDiscountPercent", e.target.value)}
                  placeholder="0"
                />
                <p className="text-[11px] text-muted-foreground">Display only — shown as a % off badge on the website listing.</p>
              </div>
            </div>

            <WebsitePricePreview
              sellingPrice={Number(form.sellingPrice) || 0}
              discountPercent={Number(form.websiteDiscountPercent) || 0}
            />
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
  );
}
