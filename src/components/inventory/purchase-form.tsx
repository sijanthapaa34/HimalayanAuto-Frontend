
"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, qs } from "@/lib/api";
import { formatNPR, todayISO } from "@/lib/format";
import type {
  Motorcycle,
  Product,
  PurchaseOrderRecord,
  Supplier,
} from "@/lib/types";

import { ProductPicker } from "@/components/inventory/product-picker";
import { ProductFormDialog } from "@/components/inventory/product-form";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import {
  Bike,
  Plus,
  ShoppingCart,
  Trash2,
} from "lucide-react";

import { toast } from "sonner";

interface DraftItem {
  key: string;
  kind: "product" | "motorcycle";
  productId: string | null;
  motorcycleId: string | null;
  label: string;
  sub: string;
  quantity: string;
  costPrice: string;
}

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
  const [date, setDate] = useState(todayISO());
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [notes, setNotes] = useState("");

  const [drafts, setDrafts] = useState<DraftItem[]>([]);
  const [saving, setSaving] = useState(false);

  const [productDialogOpen, setProductDialogOpen] = useState(false);
  const [activeDraftKey, setActiveDraftKey] = useState<string | null>(null);

  const suppliersQuery = useQuery({
    queryKey: ["suppliers"],
    queryFn: () =>
      api.get<{
        content: Supplier[];
        totalPages: number;
        totalElements: number;
        number: number;
        size: number;
      }>("/api/suppliers"),
    enabled: open,
  });

  const motorcyclesQuery = useQuery({
    queryKey: ["motorcycles", "ORDERED"],
    queryFn: () =>
      api.get<{
        content: Motorcycle[];
        page: number;
        size: number;
        totalElements: number;
        totalPages: number;
        last: boolean;
      }>(`/api/motorcycles${qs({ status: "ORDERED" })}`),
    enabled: open,
  });

  const readyItems = drafts.filter(
    (item) =>
      (item.kind === "product" && item.productId) ||
      (item.kind === "motorcycle" && item.motorcycleId),
  );

  function addItem(kind: DraftItem["kind"]) {
    setDrafts((current) => [
      ...current,
      {
        key: crypto.randomUUID(),
        kind,
        productId: null,
        motorcycleId: null,
        label: "",
        sub: "",
        quantity: "1",
        costPrice: "",
      },
    ]);
  }

  function updateItem(key: string, patch: Partial<DraftItem>) {
    setDrafts((current) =>
      current.map((item) =>
        item.key === key ? { ...item, ...patch } : item,
      ),
    );
  }

  function openNewProduct(draftKey: string) {
    setActiveDraftKey(draftKey);
    setProductDialogOpen(true);
  }

  function handleProductCreated(product: Product) {
    if (!activeDraftKey) return;

    updateItem(activeDraftKey, {
      productId: product.id,
      motorcycleId: null,
      label: product.name,
      sub: product.sku,
      costPrice: String(product.costPrice ?? ""),
    });

    setActiveDraftKey(null);
  }

  async function save() {
    if (!supplierId) {
      toast.error("Select a supplier");
      return;
    }

    if (drafts.length === 0) {
      toast.error("Add at least one item");
      return;
    }

    if (readyItems.length !== drafts.length) {
      toast.error(
        "Select a product or motorcycle for every line, or remove empty lines",
      );
      return;
    }

    for (const item of readyItems) {
      if (
        !Number.isInteger(Number(item.quantity)) ||
        Number(item.quantity) < 1
      ) {
        toast.error(
          `Quantity for "${item.label || "item"}" must be at least 1`,
        );
        return;
      }

      if (
        item.costPrice === "" ||
        !Number.isFinite(Number(item.costPrice)) ||
        Number(item.costPrice) <= 0
      ) {
        toast.error(
          `Enter a valid cost price for "${item.label || "item"}"`,
        );
        return;
      }
    }

    setSaving(true);

    try {
      const order = await api.post<PurchaseOrderRecord>(
        "/api/purchase-orders",
        {
          supplierId,
          invoiceNo: invoiceNumber.trim() || null,
          expectedDelivery: date
            ? new Date(`${date}T00:00:00`).toISOString()
            : null,
          notes: notes.trim() || null,

          items: readyItems.map((item) => ({
            inventoryItemId:
              item.kind === "product" ? item.productId : null,

            isMotorcycle: item.kind === "motorcycle",

            motorcycleId:
              item.kind === "motorcycle" ? item.motorcycleId : null,

            qty: Number(item.quantity),
            unitCost: Number(item.costPrice),
          })),
        },
      );

      toast.success(`Purchase ${order.poNo} created`);

      await queryClient.invalidateQueries({
        queryKey: ["purchases"],
      });

      onOpenChange(false);
      onCreated(order.id);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Failed to create purchase",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(nextOpen) =>
          !saving && onOpenChange(nextOpen)
        }
      >
        <DialogContent className="w-[95vw] sm:max-w-[1200px] max-h-[92dvh] overflow-y-auto overflow-x-hidden">
          <DialogHeader>
            <DialogTitle className="text-base">
              Record Purchase
            </DialogTitle>

            <p className="text-xs text-muted-foreground">
              Create a supplier order — stock is added when items are received.
            </p>
          </DialogHeader>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
            {/* Order details */}
            <section className="min-w-0 space-y-3 rounded-md border p-3">
              <h3 className="text-sm font-medium">
                Order Details
              </h3>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label className="text-xs">Supplier *</Label>

                  <Select
                    value={supplierId}
                    onValueChange={setSupplierId}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="Select supplier" />
                    </SelectTrigger>

                    <SelectContent>
                      {(suppliersQuery.data?.content ?? []).map((supplier) => (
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

                <div className="space-y-1">
                  <Label className="text-xs">
                    Expected delivery
                  </Label>

                  <Input
                    type="date"
                    className="h-8 text-sm"
                    value={date}
                    onChange={(event) =>
                      setDate(event.target.value)
                    }
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">
                    Supplier invoice no.
                  </Label>

                  <Input
                    className="h-8 text-sm font-mono"
                    value={invoiceNumber}
                    onChange={(event) =>
                      setInvoiceNumber(event.target.value)
                    }
                    placeholder="As printed on supplier bill"
                  />
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <Label className="text-xs">Notes</Label>

                  <Textarea
                    className="min-h-14 text-sm"
                    value={notes}
                    onChange={(event) =>
                      setNotes(event.target.value)
                    }
                    placeholder="Freight, terms, expected delivery..."
                  />
                </div>
              </div>
            </section>

            {/* Summary */}
            <section className="min-w-0 space-y-3 rounded-md border p-3">
              <h3 className="text-sm font-medium">
                Summary
              </h3>

              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">
                  Line items
                </span>
                <span className="font-medium">
                  {drafts.length}
                </span>
              </div>

              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">
                  Units ordered
                </span>
                <span className="font-medium">
                  {drafts.reduce(
                    (sum, item) =>
                      sum + (Number(item.quantity) || 0),
                    0,
                  )}
                </span>
              </div>

              <div className="flex gap-2 border-t pt-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 flex-1 text-xs"
                  onClick={() => addItem("product")}
                >
                  <Plus className="mr-1 h-3.5 w-3.5" />
                  Product
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 flex-1 text-xs"
                  onClick={() => addItem("motorcycle")}
                >
                  <Bike className="mr-1 h-3.5 w-3.5" />
                  Motorcycle
                </Button>
              </div>
            </section>
          </div>

          {/* Purchase items */}
          <div className="overflow-x-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50/80">
                  <TableHead className="text-xs">Item</TableHead>
                  <TableHead className="w-20 text-xs">
                    Qty
                  </TableHead>
                  <TableHead className="w-32 text-xs">
                    Cost price
                  </TableHead>
                  <TableHead className="w-28 text-right text-xs">
                    Line total
                  </TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>

              <TableBody>
                {drafts.map((item) => (
                  <TableRow key={item.key}>
                    <TableCell className="min-w-64 py-2">
                      {item.kind === "product" ? (
                        <div className="w-72">
                          <ProductPicker
                            value={
                              item.productId
                                ? ({
                                    id: item.productId,
                                    name: item.label,
                                    sku: item.sub,
                                    stock: 0,
                                    unit: "pcs",
                                    costPrice:
                                      Number(item.costPrice) || 0,
                                  } as Product)
                                : null
                            }
                            onChange={(product) =>
                              updateItem(
                                item.key,
                                product
                                  ? {
                                      productId: product.id,
                                      motorcycleId: null,
                                      label: product.name,
                                      sub: product.sku,
                                      costPrice: String(product.costPrice ?? 0),
                                    }
                                  : {
                                      productId: null,
                                      label: "",
                                      sub: "",
                                      costPrice: "",
                                    },
                              )
                            }
                            onCreateNew={() =>
                              openNewProduct(item.key)
                            }
                          />
                        </div>
                      ) : (
                        <Select
                          value={item.motorcycleId ?? ""}
                          onValueChange={(id) => {
                            const motorcycle = (
                              motorcyclesQuery.data?.content ?? []
                            ).find((bike) => bike.id === id);

                            updateItem(item.key, {
                              motorcycleId: id,
                              productId: null,
                              label: motorcycle
                                ? motorcycle.modelName
                                : "",
                              sub: motorcycle
                                ? `VIN ${motorcycle.vin}`
                                : "",
                              costPrice: String(motorcycle?.costPrice ?? ""),
                              quantity: "1",
                            });
                          }}
                        >
                          <SelectTrigger className="h-9 w-72 text-xs">
                            <SelectValue placeholder="Select motorcycle in Order" />
                          </SelectTrigger>

                          <SelectContent>
                            {(motorcyclesQuery.data?.content ?? []).map(
                              (motorcycle) => (
                                <SelectItem
                                  key={motorcycle.id}
                                  value={motorcycle.id}
                                  className="text-xs"
                                >
                                  {motorcycle.modelName} — {motorcycle.color} — {motorcycle.vin}
                                </SelectItem>
                              ),
                            )}
                          </SelectContent>
                        </Select>
                      )}

                      {item.sub && (
                        <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                          {item.sub}
                        </p>
                      )}
                    </TableCell>

                    <TableCell>
                      <Input
                        type="number"
                        min="1"
                        step="1"
                        className="h-8 text-sm"
                        value={item.quantity}
                        disabled={item.kind === "motorcycle"}
                        onChange={(event) =>
                          updateItem(item.key, {
                            quantity: event.target.value,
                          })
                        }
                      />
                    </TableCell>

                    <TableCell>
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        className="h-8 text-sm"
                        value={item.costPrice}
                        onChange={(event) =>
                          updateItem(item.key, {
                            costPrice: event.target.value,
                          })
                        }
                      />
                    </TableCell>

                    <TableCell className="text-right text-xs font-medium">
                      {formatNPR(
                        (Number(item.quantity) || 0) *
                          (Number(item.costPrice) || 0),
                      )}
                    </TableCell>

                    <TableCell>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() =>
                          setDrafts((current) =>
                            current.filter(
                              (draft) => draft.key !== item.key,
                            ),
                          )
                        }
                        aria-label="Remove item"
                      >
                        <Trash2 className="h-3.5 w-3.5 text-red-500" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}

                {drafts.length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={5}
                      className="h-20 text-center text-xs text-muted-foreground"
                    >
                      Add a product or motorcycle to this purchase.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          <DialogFooter>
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
              <ShoppingCart className="mr-1.5 h-3.5 w-3.5" />
              {saving ? "Saving..." : "Save Purchase"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* New product dialog */}
      <ProductFormDialog
        open={productDialogOpen}
        onOpenChange={(nextOpen) => {
          setProductDialogOpen(nextOpen);

          if (!nextOpen) {
            setActiveDraftKey(null);
          }
        }}
        defaultCategory="SPARE_PART"
        purchaseMode
        onSaved={handleProductCreated}
      />
    </>
  );
}
