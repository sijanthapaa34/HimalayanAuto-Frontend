"use client";

import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DataTable } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { catalogApi, errMsg } from "@/lib/api/catalog";
import { useAuth } from "@/lib/store";
import { formatNPR } from "@/lib/format";
import type { CatalogSpec, CatalogVariant } from "@/lib/types";
import { SpecEditor, cleanSpecs, findDuplicateKey } from "./spec-editor";
import { toast } from "sonner";

const EMPTY_FORM = {
  name: "",
  color: "",
  colorHex: "#111111",
  priceNpr: "",
  sellingPrice: "",
  displayOrder: "",
  isPublished: false,
};

export function VariantsTab() {
  const role = useAuth((state) => state.user?.role);
  const canManage = role === "ADMIN";
  const queryClient = useQueryClient();
  const cascadeVersion = useRef(0);

  const [brandSlug, setBrandSlug] = useState("");
  const [modelSlug, setModelSlug] = useState("");
  const [modelId, setModelId] = useState("");
  const [modelOptions, setModelOptions] = useState<[string, string][]>([]);
  const [open, setOpen] = useState(false);
  const [editingVariant, setEditingVariant] = useState<CatalogVariant | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [specs, setSpecs] = useState<CatalogSpec[]>([]);

  const brandsQuery = useQuery({
    queryKey: ["catalog", "brand-options"],
    queryFn: catalogApi.brandOptions,
  });
  const variantsQuery = useQuery({
    queryKey: ["catalog", "variants", modelSlug],
    queryFn: () => catalogApi.variants(modelSlug),
    enabled: !!modelSlug,
  });

  async function onBrandChange(nextBrandSlug: string) {
    const version = ++cascadeVersion.current;
    setBrandSlug(nextBrandSlug);
    setModelSlug("");
    setModelId("");
    setModelOptions([]);

    if (!nextBrandSlug) return;
    try {
      const options = await catalogApi.modelOptions(nextBrandSlug);
      if (cascadeVersion.current === version) {
        setModelOptions(Object.entries(options));
      }
    } catch (error) {
      if (cascadeVersion.current === version) {
        toast.error(errMsg(error));
      }
    }
  }

  async function onModelChange(nextModelSlug: string) {
    const version = ++cascadeVersion.current;
    setModelSlug(nextModelSlug);
    setModelId("");

    if (!nextModelSlug) return;
    try {
      const model = await catalogApi.modelBySlug(nextModelSlug);
      if (cascadeVersion.current === version) {
        setModelId(model.id);
      }
    } catch (error) {
      if (cascadeVersion.current === version) {
        toast.error(errMsg(error));
      }
    }
  }

  function closeDialog() {
    if (createMutation.isPending || updateMutation.isPending) return;
    resetDialog();
  }

  function resetDialog() {
    setOpen(false);
    setEditingVariant(null);
    setForm(EMPTY_FORM);
    setSpecs([]);
  }

  const createMutation = useMutation({
    mutationFn: () =>
      catalogApi.createVariant({
        modelId,
        name: form.name.trim(),
        color: form.color.trim(),
        colorHex: form.colorHex || undefined,
        priceNpr: Number(form.priceNpr),
        sellingPrice: form.sellingPrice ? Number(form.sellingPrice) : undefined,
        isPublished: form.isPublished,
        displayOrder: form.displayOrder ? Number(form.displayOrder) : undefined,
        specifications: cleanSpecs(specs),
      }),
    onSuccess: async () => {
      toast.success("Variant created");
      await queryClient.invalidateQueries({
        queryKey: ["catalog", "variants", modelSlug],
      });
      resetDialog();
    },
    onError: (error) => toast.error(errMsg(error)),
  });

  const updateMutation = useMutation({
    mutationFn: () => {
      if (!editingVariant) throw new Error("Select a variant to update");
      return catalogApi.updateVariant(editingVariant.id, {
        name: form.name.trim(),
        color: form.color.trim(),
        colorHex: form.colorHex || undefined,
        priceNpr: Number(form.priceNpr),
        sellingPrice: form.sellingPrice ? Number(form.sellingPrice) : undefined,
        isPublished: form.isPublished,
        displayOrder: form.displayOrder ? Number(form.displayOrder) : undefined,
      });
    },
    onSuccess: async () => {
      toast.success("Variant updated");
      await queryClient.invalidateQueries({
        queryKey: ["catalog", "variants", modelSlug],
      });
      resetDialog();
    },
    onError: (error) => toast.error(errMsg(error)),
  });

  function openCreate() {
    setEditingVariant(null);
    setForm(EMPTY_FORM);
    setSpecs([]);
    setOpen(true);
  }

  function openEdit(variant: CatalogVariant) {
    setEditingVariant(variant);
    setForm({
      name: variant.name,
      color: variant.color,
      colorHex: variant.colorHex ?? "",
      priceNpr: String(variant.priceNpr),
      sellingPrice: variant.sellingPrice == null ? "" : String(variant.sellingPrice),
      displayOrder: variant.displayOrder == null ? "" : String(variant.displayOrder),
      isPublished: variant.isPublished,
    });
    setSpecs([]);
    setOpen(true);
  }

  function save() {
    if (!canManage) {
      toast.error("Only administrators can manage catalog variants");
      return;
    }
    if (!editingVariant && !modelId) {
      toast.error("Select a brand and model first");
      return;
    }
    if (!form.name.trim() || !form.color.trim()) {
      toast.error("Variant name and color are required");
      return;
    }
    const price = Number(form.priceNpr);
    if (!Number.isFinite(price) || price <= 0) {
      toast.error("Enter a positive variant price");
      return;
    }
    if (
      form.sellingPrice &&
      (!Number.isFinite(Number(form.sellingPrice)) || Number(form.sellingPrice) <= 0)
    ) {
      toast.error("Enter a positive selling price");
      return;
    }
    if (form.displayOrder && !Number.isInteger(Number(form.displayOrder))) {
      toast.error("Display order must be a whole number");
      return;
    }
    if (!editingVariant) {
      const duplicate = findDuplicateKey(specs);
      if (duplicate) {
        toast.error(`Duplicate specification key: ${duplicate}`);
        return;
      }
    }
    if (editingVariant) {
      updateMutation.mutate();
    } else {
      createMutation.mutate();
    }
  }

  const isSaving = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="space-y-2">
      <DataTable
        searchable
        searchPlaceholder="Search variants..."
        toolbar={
          <>
            <Select value={brandSlug} onValueChange={(value) => void onBrandChange(value)}>
              <SelectTrigger className="h-8 w-48 text-xs"><SelectValue placeholder="Select brand" /></SelectTrigger>
              <SelectContent>
                {Object.entries(brandsQuery.data ?? {}).map(([slug, name]) => (
                  <SelectItem key={slug} value={slug} className="text-xs">{name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={modelSlug} onValueChange={(value) => void onModelChange(value)} disabled={!brandSlug}>
              <SelectTrigger className="h-8 w-48 text-xs"><SelectValue placeholder="Select model" /></SelectTrigger>
              <SelectContent>
                {modelOptions.map(([slug, name]) => (
                  <SelectItem key={slug} value={slug} className="text-xs">{name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {canManage && (
              <Button size="sm" className="h-8 text-xs" onClick={openCreate} disabled={!modelId}>
                <Plus className="h-3.5 w-3.5 mr-1.5" /> New variant
              </Button>
            )}
          </>
        }
        columns={[
          { key: "name", header: "Variant", render: (variant) => <p className="font-medium text-slate-800">{variant.name}</p> },
          {
            key: "color",
            header: "Color",
            render: (variant) => (
              <span className="inline-flex items-center gap-2 text-xs">
                <span className="h-4 w-4 rounded-full border" style={{ backgroundColor: variant.colorHex ?? "#94a3b8" }} />
                {variant.color}
              </span>
            ),
          },
          { key: "priceNpr", header: "List price", className: "text-right", render: (variant) => <span className="text-xs font-medium tabular-nums">{formatNPR(variant.priceNpr)}</span> },
          { key: "sellingPrice", header: "Selling price", className: "text-right", render: (variant) => <span className="text-xs font-medium tabular-nums">{variant.sellingPrice == null ? "—" : formatNPR(variant.sellingPrice)}</span> },
          { key: "specifications", header: "Specs", className: "text-center", render: (variant) => <span className="text-xs tabular-nums">{variant.specifications?.length ?? 0}</span> },
          {
            key: "status",
            header: "Status",
            render: (variant) => <StatusBadge value={variant.isPublished ? "PUBLISHED" : "UNPUBLISHED"} />,
          },
          ...(canManage
            ? [{
                key: "actions",
                header: "",
                className: "w-16 text-right",
                render: (variant: CatalogVariant) => (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs"
                    onClick={(event) => {
                      event.stopPropagation();
                      openEdit(variant);
                    }}
                    aria-label={`Edit ${variant.name}`}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                ),
              }]
            : []),
        ]}
        rows={variantsQuery.data ?? []}
        loading={variantsQuery.isLoading}
        emptyMessage={
          !modelSlug
            ? "Select a brand and model"
            : variantsQuery.isError
              ? "Could not load variants"
              : "No variants yet"
        }
      />

      {(brandsQuery.isError || variantsQuery.isError) && (
        <p role="alert" className="text-xs text-red-600">
          {brandsQuery.isError
            ? `Could not load brands: ${errMsg(brandsQuery.error)}`
            : `Could not load variants: ${errMsg(variantsQuery.error)}`}
        </p>
      )}

      <Dialog open={open} onOpenChange={(next) => next ? setOpen(true) : closeDialog()}>
        <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle className="text-base">{editingVariant ? "Edit Variant" : "New Variant"}</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Variant name *</Label>
              <Input className="h-8 text-sm" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Premium" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Color *</Label>
              <Input className="h-8 text-sm" value={form.color} onChange={(event) => setForm({ ...form, color: event.target.value })} placeholder="Black" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Color swatch</Label>
              <div className="flex gap-2">
                <Input type="color" className="h-8 w-14 p-1" value={form.colorHex} onChange={(event) => setForm({ ...form, colorHex: event.target.value })} />
                <Input className="h-8 text-sm" value={form.colorHex} onChange={(event) => setForm({ ...form, colorHex: event.target.value })} />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">List price (NPR) *</Label>
              <Input type="number" min="0.01" step="0.01" className="h-8 text-sm" value={form.priceNpr} onChange={(event) => setForm({ ...form, priceNpr: event.target.value })} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Selling price (NPR)</Label>
              <Input type="number" min="0.01" step="0.01" className="h-8 text-sm" value={form.sellingPrice} onChange={(event) => setForm({ ...form, sellingPrice: event.target.value })} placeholder="Optional" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Display order</Label>
              <Input type="number" min="0" step="1" className="h-8 text-sm" value={form.displayOrder} onChange={(event) => setForm({ ...form, displayOrder: event.target.value })} />
            </div>
            <div className="flex items-end gap-2 pb-2">
              <Switch checked={form.isPublished} onCheckedChange={(checked) => setForm({ ...form, isPublished: checked })} />
              <Label className="text-xs">Published on website</Label>
            </div>
            {!editingVariant && <div className="col-span-2">
              <SpecEditor value={specs} onChange={setSpecs} />
            </div>}
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={closeDialog} disabled={isSaving}>Cancel</Button>
            <Button size="sm" className="h-8 text-xs" onClick={save} disabled={isSaving}>
              {isSaving ? "Saving..." : editingVariant ? "Save changes" : "Create variant"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
