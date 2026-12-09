"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DataTable } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { catalogApi, errMsg } from "@/lib/api/catalog";
import { useAuth } from "@/lib/store";
import type { Brand } from "@/lib/types";
import { toast } from "sonner";

const EMPTY_FORM = {
  name: "",
  description: "",
  logoUrl: "",
  displayOrder: "",
  isActive: true,
};

export function BrandsTab() {
  const role = useAuth((state) => state.user?.role);
  const canManage = role === "ADMIN";
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Brand | null>(null);
  const [deleting, setDeleting] = useState<Brand | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const brandsQuery = useQuery({
    queryKey: ["catalog", "brands"],
    queryFn: catalogApi.brands,
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      if (editing) {
        return catalogApi.updateBrand(editing.slug, {
          name: form.name.trim(),
          description: form.description.trim() || undefined,
          logoUrl: form.logoUrl.trim() || undefined,
          displayOrder: form.displayOrder ? Number(form.displayOrder) : undefined,
          isActive: form.isActive,
        });
      }
      return catalogApi.createBrand({
        name: form.name.trim(),
        description: form.description.trim() || undefined,
        logoUrl: form.logoUrl.trim() || undefined,
        displayOrder: form.displayOrder ? Number(form.displayOrder) : undefined,
      });
    },
    onSuccess: async () => {
      toast.success(editing ? "Brand updated" : "Brand created");
      await queryClient.invalidateQueries({ queryKey: ["catalog", "brands"] });
      closeDialog();
    },
    onError: (error) => toast.error(errMsg(error)),
  });

  const deleteMutation = useMutation({
    mutationFn: (brand: Brand) => catalogApi.deleteBrand(brand.slug),
    onSuccess: async () => {
      toast.success("Brand deleted");
      setDeleting(null);
      await queryClient.invalidateQueries({ queryKey: ["catalog", "brands"] });
    },
    onError: (error) => toast.error(errMsg(error)),
  });

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setOpen(true);
  }

  function openEdit(brand: Brand) {
    setEditing(brand);
    setForm({
      name: brand.name,
      description: brand.description ?? "",
      logoUrl: brand.logoUrl ?? "",
      displayOrder: brand.displayOrder ? String(brand.displayOrder) : "",
      isActive: brand.isActive !== false,
    });
    setOpen(true);
  }

  function closeDialog() {
    if (saveMutation.isPending) return;
    setOpen(false);
    setEditing(null);
    setForm(EMPTY_FORM);
  }

  function save() {
    if (!canManage) {
      toast.error("Only administrators can manage catalog brands");
      return;
    }
    if (!form.name.trim()) {
      toast.error("Brand name is required");
      return;
    }
    if (form.name.trim().length > 100) {
      toast.error("Brand name must be 100 characters or fewer");
      return;
    }
    saveMutation.mutate();
  }

  return (
    <div className="space-y-2">
      <DataTable
        searchable
        searchPlaceholder="Search brands..."
        columns={[
          {
            key: "name",
            header: "Name",
            render: (brand) => (
              <div>
                <p className="font-medium text-slate-800">{brand.name}</p>
                {brand.description && (
                  <p className="text-[11px] text-muted-foreground truncate max-w-sm">
                    {brand.description}
                  </p>
                )}
              </div>
            ),
          },
          { key: "slug", header: "Slug", render: (brand) => <span className="font-mono text-xs">{brand.slug}</span> },
          { key: "displayOrder", header: "Order", className: "text-center", render: (brand) => <span className="text-xs tabular-nums">{brand.displayOrder ?? 0}</span> },
          {
            key: "status",
            header: "Status",
            render: (brand) => <StatusBadge value={brand.isActive === false ? "INACTIVE" : "ACTIVE"} />,
          },
          {
            key: "actions",
            header: "",
            className: "text-right w-28",
            render: (brand) => canManage ? (
              <div className="flex justify-end gap-1">
                <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={(event) => { event.stopPropagation(); openEdit(brand); }}>
                  <Pencil className="h-3 w-3 mr-1" /> Edit
                </Button>
                <Button variant="ghost" size="sm" className="h-7 w-7 px-0 text-red-600" onClick={(event) => { event.stopPropagation(); setDeleting(brand); }}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ) : null,
          },
        ]}
        rows={brandsQuery.data ?? []}
        loading={brandsQuery.isLoading}
        emptyMessage={
          brandsQuery.isError
            ? "Could not load brands"
            : "No brands yet"
        }
        emptyAction={
          canManage && !brandsQuery.isError ? (
            <Button size="sm" variant="outline" className="h-8 text-xs" onClick={openCreate}>
              <Plus className="h-3.5 w-3.5 mr-1.5" /> Add first brand
            </Button>
          ) : undefined
        }
        toolbar={
          canManage ? (
            <Button size="sm" className="h-8 text-xs" onClick={openCreate}>
              <Plus className="h-3.5 w-3.5 mr-1.5" /> New brand
            </Button>
          ) : undefined
        }
      />

      {brandsQuery.isError && (
        <p role="alert" className="text-xs text-red-600">
          Could not load brands: {errMsg(brandsQuery.error)}
        </p>
      )}

      <Dialog open={open} onOpenChange={(next) => next ? setOpen(true) : closeDialog()}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base">{editing ? "Edit Brand" : "New Brand"}</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2 space-y-1">
              <Label className="text-xs">Name *</Label>
              <Input maxLength={100} className="h-8 text-sm" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="CFMoto" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Logo URL</Label>
              <Input className="h-8 text-sm" value={form.logoUrl} onChange={(event) => setForm({ ...form, logoUrl: event.target.value })} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Display order</Label>
              <Input type="number" min="0" step="1" className="h-8 text-sm" value={form.displayOrder} onChange={(event) => setForm({ ...form, displayOrder: event.target.value })} />
            </div>
            <div className="col-span-2 space-y-1">
              <Label className="text-xs">Description</Label>
              <Textarea className="min-h-14 text-sm" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
            </div>
            {editing && (
              <div className="col-span-2 flex items-center gap-2">
                <Switch checked={form.isActive} onCheckedChange={(checked) => setForm({ ...form, isActive: checked })} />
                <Label className="text-xs">Active</Label>
              </div>
            )}
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={closeDialog} disabled={saveMutation.isPending}>Cancel</Button>
            <Button size="sm" className="h-8 text-xs" onClick={save} disabled={saveMutation.isPending}>
              {saveMutation.isPending ? "Saving..." : editing ? "Save changes" : "Create brand"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(next) => !next && setDeleting(null)}
        title="Delete this brand?"
        description="The brand will be removed from catalog selections."
        confirmLabel="Delete"
        destructive
        loading={deleteMutation.isPending}
        onConfirm={() => deleting && deleteMutation.mutate(deleting)}
      />
    </div>
  );
}
