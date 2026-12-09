"use client";

import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, qs } from "@/lib/api";
import { catalogApi } from "@/lib/api/catalog";
import { formatNPR, todayISO } from "@/lib/format";
import { pageItems, type PagedList } from "@/lib/pagination";
import type {
  CatalogVariant,
  CreatePurchaseOrderRequest,
  Product,
  PurchaseOrderRecord,
  Supplier,
} from "@/lib/types";
import { ProductPicker } from "@/components/inventory/product-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Bike, Package, ShoppingCart, Trash2 } from "lucide-react";
import { toast } from "sonner";

interface DraftItem {
  key: string;
  kind: "motorcycle" | "part";
  brandSlug: string;
  modelSlug: string;
  motorcycleVariantId: string | null;
  inventoryItemId: string | null;
  label: string;
  sub: string;
  quantity: string;
  costPrice: string;
  supplierPartNo: string;
}

const newDraft = (kind: DraftItem["kind"]): DraftItem => ({
  key: crypto.randomUUID(),
  kind,
  brandSlug: "",
  modelSlug: "",
  motorcycleVariantId: null,
  inventoryItemId: null,
  label: "",
  sub: "",
  quantity: "1",
  costPrice: "",
  supplierPartNo: "",
});

export function PurchaseFormDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (purchaseId: string) => void;
}) {
  const queryClient = useQueryClient();
  const [supplierId, setSupplierId] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [date, setDate] = useState(todayISO());
  const [shippingCost, setShippingCost] = useState("");
  const [notes, setNotes] = useState("");
  const [drafts, setDrafts] = useState<DraftItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [modelOptions, setModelOptions] = useState<Record<string, [string, string][]>>({});
  const [variants, setVariants] = useState<Record<string, CatalogVariant[]>>({});
  const selectionRequests = useRef<Record<string, number>>({});

  const suppliersQuery = useQuery({
    queryKey: ["suppliers"],
    queryFn: () => api.get<PagedList<Supplier>>("/api/suppliers"),
    enabled: open,
  });
  const brandsQuery = useQuery({
    queryKey: ["catalog-brand-options"],
    queryFn: () => catalogApi.brandOptions(),
    enabled: open,
  });

  function updateItem(key: string, patch: Partial<DraftItem>) {
    setDrafts((current) => current.map((item) => item.key === key ? { ...item, ...patch } : item));
  }

  async function loadModels(key: string, brandSlug: string) {
    const requestId = (selectionRequests.current[key] ?? 0) + 1;
    selectionRequests.current[key] = requestId;
    updateItem(key, { brandSlug, modelSlug: "", motorcycleVariantId: null, label: "", sub: "", costPrice: "" });
    setModelOptions((current) => ({ ...current, [key]: [] }));
    setVariants((current) => ({ ...current, [key]: [] }));
    if (!brandSlug) return;
    try {
      const options = await catalogApi.modelOptions(brandSlug);
      if (selectionRequests.current[key] === requestId) {
        setModelOptions((current) => ({ ...current, [key]: Object.entries(options) }));
      }
    } catch (error) {
      if (selectionRequests.current[key] === requestId) {
        toast.error(error instanceof Error ? error.message : "Could not load motorcycle models");
      }
    }
  }

  async function loadVariants(key: string, modelSlug: string) {
    const requestId = (selectionRequests.current[key] ?? 0) + 1;
    selectionRequests.current[key] = requestId;
    updateItem(key, { modelSlug, motorcycleVariantId: null, label: "", sub: "", costPrice: "" });
    setVariants((current) => ({ ...current, [key]: [] }));
    if (!modelSlug) return;
    try {
      const options = await catalogApi.variants(modelSlug);
      if (selectionRequests.current[key] === requestId) {
        setVariants((current) => ({ ...current, [key]: options }));
      }
    } catch (error) {
      if (selectionRequests.current[key] === requestId) {
        toast.error(error instanceof Error ? error.message : "Could not load motorcycle variants");
      }
    }
  }

  const subtotal = drafts.reduce(
    (sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.costPrice) || 0),
    0,
  );
  const tax = subtotal * 0.13;
  const shipping = Number(shippingCost) > 0 ? Number(shippingCost) : 0;
  const grandTotal = subtotal + tax + shipping;

  async function save() {
    if (!supplierId) return toast.error("Select a supplier");
    if (drafts.length === 0) return toast.error("Add at least one item");

    for (const item of drafts) {
      const hasVariant = !!item.motorcycleVariantId;
      const hasInventory = !!item.inventoryItemId;
      if (hasVariant === hasInventory) {
        return toast.error("Choose exactly one of a motorcycle variant or inventory item");
      }
      if (item.kind === "motorcycle" ? !hasVariant : !hasInventory) {
        return toast.error("Select an item for every purchase line");
      }
      if (!Number.isInteger(Number(item.quantity)) || Number(item.quantity) < 1) {
        return toast.error("Quantity must be at least 1");
      }
      if (!Number.isFinite(Number(item.costPrice)) || Number(item.costPrice) <= 0) {
        return toast.error("Unit cost must be greater than 0");
      }
    }
    if (Number.isFinite(Number(shippingCost)) && Number(shippingCost) < 0) {
      return toast.error("Shipping cost cannot be negative");
    }

    const payload: CreatePurchaseOrderRequest = {
      supplierId,
      invoiceNo: invoiceNumber.trim() || null,
      expectedDelivery: date ? new Date(`${date}T00:00:00`).toISOString() : null,
      shippingCost: shippingCost.trim() === "" ? 0 : Number(shippingCost),
      notes: notes.trim() || null,
      items: drafts.map((item) => ({
        motorcycleVariantId: item.kind === "motorcycle" ? item.motorcycleVariantId : null,
        inventoryItemId: item.kind === "part" ? item.inventoryItemId : null,
        qty: Number(item.quantity),
        unitCost: Number(item.costPrice),
        supplierPartNo: item.supplierPartNo.trim() || null,
      })),
    };

    setSaving(true);
    try {
      const order = await api.post<PurchaseOrderRecord>("/api/purchase-orders", payload);
      toast.success(`Purchase ${order.poNo} created`);
      await queryClient.invalidateQueries({ queryKey: ["purchases"] });
      setSupplierId("");
      setInvoiceNumber("");
      setDate(todayISO());
      setShippingCost("");
      setNotes("");
      setDrafts([]);
      onOpenChange(false);
      onCreated(order.id);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to create purchase");
    } finally {
      setSaving(false);
    }
  }

  function close() {
    if (saving) return;
    setSupplierId("");
    setInvoiceNumber("");
    setDate(todayISO());
    setShippingCost("");
    setNotes("");
    setDrafts([]);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={(next) => {
      if (saving) return;
      if (next) onOpenChange(true);
      else close();
    }}>
      <DialogContent className="w-[95vw] sm:max-w-[1200px] max-h-[92dvh] overflow-y-auto overflow-x-hidden">
        <DialogHeader>
          <DialogTitle className="text-base">Record Purchase</DialogTitle>
          <p className="text-xs text-muted-foreground">Create a supplier order — stock is added when items are received.</p>
        </DialogHeader>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
          <section className="min-w-0 space-y-3 rounded-md border p-3">
            <h3 className="text-sm font-medium">Order Details</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">Supplier *</Label>
                <Select value={supplierId} onValueChange={setSupplierId}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Select supplier" /></SelectTrigger>
                  <SelectContent>
                    {pageItems(suppliersQuery.data).map((supplier) => (
                      <SelectItem key={supplier.id} value={supplier.id} className="text-xs">{supplier.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Expected delivery</Label>
                <Input type="date" className="h-8 text-sm" value={date} onChange={(event) => setDate(event.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Supplier invoice no.</Label>
                <Input className="h-8 text-sm font-mono" value={invoiceNumber} onChange={(event) => setInvoiceNumber(event.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Shipping cost</Label>
                <Input type="number" min="0" step="0.01" className="h-8 text-sm" value={shippingCost} onChange={(event) => setShippingCost(event.target.value)} />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label className="text-xs">Notes</Label>
                <Textarea className="min-h-14 text-sm" value={notes} onChange={(event) => setNotes(event.target.value)} />
              </div>
            </div>
          </section>

          <section className="min-w-0 space-y-2 rounded-md border p-3">
            <h3 className="text-sm font-medium">Summary</h3>
            {[
              ["Subtotal", subtotal],
              ["Tax (13%)", tax],
              ["Shipping", shipping],
              ["Grand Total", grandTotal],
            ].map(([label, amount]) => (
              <div key={String(label)} className="flex justify-between text-xs">
                <span className="text-muted-foreground">{label}</span>
                <span className={label === "Grand Total" ? "font-semibold" : "font-medium"}>{formatNPR(Number(amount))}</span>
              </div>
            ))}
            <div className="flex gap-2 border-t pt-3">
              <Button type="button" variant="outline" size="sm" className="h-8 flex-1 text-xs" onClick={() => setDrafts((current) => [...current, newDraft("motorcycle")])}>
                <Bike className="mr-1 h-3.5 w-3.5" /> Motorcycle
              </Button>
              <Button type="button" variant="outline" size="sm" className="h-8 flex-1 text-xs" onClick={() => setDrafts((current) => [...current, newDraft("part")])}>
                <Package className="mr-1 h-3.5 w-3.5" /> Part
              </Button>
            </div>
          </section>
        </div>

        <div className="overflow-x-auto rounded-md border">
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50/80">
                <TableHead className="text-xs">Type / Item</TableHead>
                <TableHead className="w-20 text-xs">Qty</TableHead>
                <TableHead className="w-32 text-xs">Unit cost</TableHead>
                <TableHead className="w-32 text-xs">Supplier part no.</TableHead>
                <TableHead className="w-28 text-right text-xs">Line total</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {drafts.map((item) => (
                <TableRow key={item.key}>
                  <TableCell className="min-w-[520px] py-2">
                    <div className="mb-2 flex gap-1">
                      <Button type="button" size="sm" variant={item.kind === "motorcycle" ? "default" : "outline"} className="h-7 text-xs" onClick={() => {
                        selectionRequests.current[item.key] = (selectionRequests.current[item.key] ?? 0) + 1;
                        setModelOptions((current) => ({ ...current, [item.key]: [] }));
                        setVariants((current) => ({ ...current, [item.key]: [] }));
                        updateItem(item.key, { kind: "motorcycle", brandSlug: "", modelSlug: "", motorcycleVariantId: null, inventoryItemId: null, label: "", sub: "", costPrice: "" });
                      }}>
                        <Bike className="h-3 w-3" /> Motorcycle
                      </Button>
                      <Button type="button" size="sm" variant={item.kind === "part" ? "default" : "outline"} className="h-7 text-xs" onClick={() => {
                        selectionRequests.current[item.key] = (selectionRequests.current[item.key] ?? 0) + 1;
                        setModelOptions((current) => ({ ...current, [item.key]: [] }));
                        setVariants((current) => ({ ...current, [item.key]: [] }));
                        updateItem(item.key, { kind: "part", brandSlug: "", modelSlug: "", motorcycleVariantId: null, inventoryItemId: null, label: "", sub: "", costPrice: "" });
                      }}>
                        <Package className="h-3 w-3" /> Part
                      </Button>
                    </div>

                    {item.kind === "motorcycle" ? (
                      <div className="grid grid-cols-3 gap-2">
                        <Select value={item.brandSlug} onValueChange={(value) => void loadModels(item.key, value)}>
                          <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Brand" /></SelectTrigger>
                          <SelectContent>{Object.entries(brandsQuery.data ?? {}).map(([slug, name]) => (
                            <SelectItem key={slug} value={slug} className="text-xs">{name}</SelectItem>
                          ))}</SelectContent>
                        </Select>
                        <Select value={item.modelSlug} onValueChange={(value) => void loadVariants(item.key, value)} disabled={!item.brandSlug}>
                          <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Model" /></SelectTrigger>
                          <SelectContent>{(modelOptions[item.key] ?? []).map(([slug, name]) => (
                            <SelectItem key={slug} value={slug} className="text-xs">{name}</SelectItem>
                          ))}</SelectContent>
                        </Select>
                        <Select value={item.motorcycleVariantId ?? ""} onValueChange={(id) => {
                          const variant = (variants[item.key] ?? []).find((entry) => entry.id === id);
                          updateItem(item.key, {
                            motorcycleVariantId: id,
                            inventoryItemId: null,
                            label: variant?.name ?? "",
                            sub: variant?.color ?? "",
                            costPrice: variant ? String(variant.priceNpr) : "",
                          });
                        }} disabled={!item.modelSlug}>
                          <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Variant" /></SelectTrigger>
                          <SelectContent>{(variants[item.key] ?? []).map((variant) => (
                            <SelectItem key={variant.id} value={variant.id} className="text-xs">
                              <span className="inline-flex items-center gap-2">
                                <span className="h-3 w-3 rounded-full border" style={{ backgroundColor: variant.colorHex || "#64748b" }} />
                                {variant.name} · {variant.color} · {formatNPR(variant.priceNpr)}
                              </span>
                            </SelectItem>
                          ))}</SelectContent>
                        </Select>
                      </div>
                    ) : (
                      <div className="w-80">
                        <ProductPicker
                          value={item.inventoryItemId ? ({ id: item.inventoryItemId, name: item.label, sku: item.sub, stock: 0, unit: "pcs", costPrice: Number(item.costPrice) || 0 } as Product) : null}
                          onChange={(product) => updateItem(item.key, product ? {
                            inventoryItemId: product.id,
                            motorcycleVariantId: null,
                            label: product.name,
                            sub: product.sku,
                            costPrice: String(product.costPrice ?? 0),
                          } : { inventoryItemId: null, label: "", sub: "", costPrice: "" })}
                          onCreateNew={() => toast.info("Create the part inventory item before adding it to a purchase")}
                        />
                        {item.sub && <p className="mt-1 font-mono text-[11px] text-muted-foreground">{item.sub}</p>}
                      </div>
                    )}
                  </TableCell>
                  <TableCell><Input type="number" min="1" step="1" className="h-8 text-sm" value={item.quantity} onChange={(event) => updateItem(item.key, { quantity: event.target.value })} /></TableCell>
                  <TableCell><Input type="number" min="0" step="0.01" className="h-8 text-sm" value={item.costPrice} onChange={(event) => updateItem(item.key, { costPrice: event.target.value })} /></TableCell>
                  <TableCell><Input className="h-8 text-sm" value={item.supplierPartNo} onChange={(event) => updateItem(item.key, { supplierPartNo: event.target.value })} placeholder="Optional" /></TableCell>
                  <TableCell className="text-right text-xs font-medium">{formatNPR((Number(item.quantity) || 0) * (Number(item.costPrice) || 0))}</TableCell>
                  <TableCell>
                    <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => setDrafts((current) => current.filter((draft) => draft.key !== item.key))} aria-label="Remove item">
                      <Trash2 className="h-3.5 w-3.5 text-red-500" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {drafts.length === 0 && (
                <TableRow><TableCell colSpan={6} className="h-20 text-center text-xs text-muted-foreground">Add a motorcycle or part to this purchase.</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" size="sm" className="h-8 text-xs" onClick={close} disabled={saving}>Cancel</Button>
          <Button type="button" size="sm" className="h-8 text-xs" onClick={save} disabled={saving}>
            <ShoppingCart className="mr-1.5 h-3.5 w-3.5" /> {saving ? "Saving..." : "Save Purchase"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
