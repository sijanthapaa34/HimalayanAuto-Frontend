"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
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
import { toast } from "sonner";

const CATEGORIES = ["SPORT", "NAKED", "ADVENTURE", "CRUISER", "TOURING", "OFF_ROAD", "SCOOTER", "COMMUTER"];

const EMPTY_FORM = {
  brandSlug: "",
  name: "",
  modelYear: String(new Date().getFullYear()),
  displacement: "",
  category: "",
  warranty: "",
  description: "",
  websiteDescription: "",
  isActive: true,
  isPublished: false,
};

export function ModelsTab() {
  const role = useAuth((state) => state.user?.role);
  const canManage = role === "ADMIN";
  const queryClient = useQueryClient();
  const [brandFilter, setBrandFilter] = useState("all");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);

  const brandsQuery = useQuery({
    queryKey: ["catalog", "brands"],
    queryFn: catalogApi.brands,
  });
  const modelsQuery = useQuery({
    queryKey: ["catalog", "models"],
    queryFn: catalogApi.models,
  });

  const filteredModels = useMemo(
    () =>
      brandFilter === "all"
        ? modelsQuery.data ?? []
        : (modelsQuery.data ?? []).filter((model) => model.brandId === brandFilter),
    [brandFilter, modelsQuery.data],
  );

  const saveMutation = useMutation({
    mutationFn: () =>
      catalogApi.createModel({
        brandSlug: form.brandSlug,
        name: form.name.trim(),
        modelYear: Number(form.modelYear),
        displacement: Number(form.displacement),
        category: form.category,
        warranty: form.warranty.trim() || undefined,
        description: form.description.trim() || undefined,
        websiteDescription: form.websiteDescription.trim() || undefined,
        isActive: form.isActive,
        isPublished: form.isPublished,
      }),
    onSuccess: async () => {
      toast.success("Model created");
      await queryClient.invalidateQueries({ queryKey: ["catalog", "models"] });
      closeDialog();
    },
    onError: (error) => toast.error(errMsg(error)),
  });

  function closeDialog() {
    if (saveMutation.isPending) return;
    setOpen(false);
    setForm(EMPTY_FORM);
  }

  function openCreate() {
    setForm(EMPTY_FORM);
    setOpen(true);
  }

  function save() {
    if (!canManage) {
      toast.error("Only administrators can manage catalog models");
      return;
    }
    const modelYear = Number(form.modelYear);
    const displacement = Number(form.displacement);
    if (!form.brandSlug || !form.name.trim() || !form.category) {
      toast.error("Brand, name and category are required");
      return;
    }
    if (!Number.isInteger(modelYear) || modelYear < 2000 || modelYear > 2100) {
      toast.error("Enter a valid model year");
      return;
    }
    if (!Number.isFinite(displacement) || displacement <= 0) {
      toast.error("Enter a valid displacement");
      return;
    }
    saveMutation.mutate();
  }

  return (
    <div className="space-y-2">
      <DataTable
        searchable
        searchPlaceholder="Search models..."
        toolbar={
          <>
            <Select value={brandFilter} onValueChange={setBrandFilter}>
              <SelectTrigger className="h-8 w-56 text-xs"><SelectValue placeholder="All brands" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs">All brands</SelectItem>
                {(brandsQuery.data ?? []).map((brand) => (
                  <SelectItem key={brand.id} value={brand.id} className="text-xs">{brand.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {canManage && (
              <Button size="sm" className="h-8 text-xs" onClick={openCreate}>
                <Plus className="h-3.5 w-3.5 mr-1.5" /> New model
              </Button>
            )}
          </>
        }
        columns={[
          { key: "brandName", header: "Brand", render: (model) => <span className="text-xs">{model.brandName}</span> },
          { key: "name", header: "Model", render: (model) => <p className="font-medium text-slate-800">{model.name}</p> },
          { key: "modelYear", header: "Year", className: "text-center", render: (model) => <span className="text-xs tabular-nums">{model.modelYear}</span> },
          { key: "displacement", header: "CC", className: "text-right", render: (model) => <span className="text-xs tabular-nums">{model.displacement}</span> },
          { key: "category", header: "Category", render: (model) => <span className="text-xs">{model.category}</span> },
          {
            key: "status",
            header: "Status",
            render: (model) => (
              <div className="flex gap-1">
                <StatusBadge value={model.isActive ? "ACTIVE" : "INACTIVE"} />
                <StatusBadge value={model.isPublished ? "PUBLISHED" : "UNPUBLISHED"} />
              </div>
            ),
          },
        ]}
        rows={filteredModels}
        loading={modelsQuery.isLoading}
        emptyMessage={
          modelsQuery.isError
            ? "Could not load models"
            : "No models yet"
        }
        emptyAction={
          canManage && !modelsQuery.isError ? (
            <Button size="sm" variant="outline" className="h-8 text-xs" onClick={openCreate}>
              <Plus className="h-3.5 w-3.5 mr-1.5" /> Add first model
            </Button>
          ) : undefined
        }
      />

      {(brandsQuery.isError || modelsQuery.isError) && (
        <p role="alert" className="text-xs text-red-600">
          {brandsQuery.isError
            ? `Could not load brands: ${errMsg(brandsQuery.error)}`
            : `Could not load models: ${errMsg(modelsQuery.error)}`}
        </p>
      )}

      <Dialog open={open} onOpenChange={(next) => next ? setOpen(true) : closeDialog()}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle className="text-base">New Model</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2 space-y-1">
              <Label className="text-xs">Brand *</Label>
              <Select value={form.brandSlug} onValueChange={(value) => setForm({ ...form, brandSlug: value })}>
                <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Select brand" /></SelectTrigger>
                <SelectContent>
                  {(brandsQuery.data ?? []).map((brand) => (
                    <SelectItem key={brand.id} value={brand.slug} className="text-xs">{brand.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="col-span-2 space-y-1">
              <Label className="text-xs">Model name *</Label>
              <Input className="h-8 text-sm" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="450SR" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Model year *</Label>
              <Input type="number" min="2000" max="2100" step="1" className="h-8 text-sm" value={form.modelYear} onChange={(event) => setForm({ ...form, modelYear: event.target.value })} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Displacement (cc) *</Label>
              <Input type="number" min="0.01" step="0.01" className="h-8 text-sm" value={form.displacement} onChange={(event) => setForm({ ...form, displacement: event.target.value })} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Category *</Label>
              <Select value={form.category} onValueChange={(value) => setForm({ ...form, category: value })}>
                <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((category) => (
                    <SelectItem key={category} value={category} className="text-xs">{category}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Warranty</Label>
              <Input className="h-8 text-sm" value={form.warranty} onChange={(event) => setForm({ ...form, warranty: event.target.value })} placeholder="3 years / 30,000 km" />
            </div>
            <div className="col-span-2 space-y-1">
              <Label className="text-xs">Description</Label>
              <Textarea className="min-h-14 text-sm" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
            </div>
            <div className="col-span-2 space-y-1">
              <Label className="text-xs">Website description</Label>
              <Textarea className="min-h-14 text-sm" value={form.websiteDescription} onChange={(event) => setForm({ ...form, websiteDescription: event.target.value })} />
            </div>
            <div className="flex items-center gap-2">
              <Switch checked={form.isActive} onCheckedChange={(checked) => setForm({ ...form, isActive: checked })} />
              <Label className="text-xs">Active</Label>
            </div>
            <div className="flex items-center gap-2">
              <Switch checked={form.isPublished} onCheckedChange={(checked) => setForm({ ...form, isPublished: checked })} />
              <Label className="text-xs">Published on website</Label>
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={closeDialog} disabled={saveMutation.isPending}>Cancel</Button>
            <Button size="sm" className="h-8 text-xs" onClick={save} disabled={saveMutation.isPending}>
              {saveMutation.isPending ? "Saving..." : "Create model"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
