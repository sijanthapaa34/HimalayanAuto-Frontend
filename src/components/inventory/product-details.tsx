
"use client";

// Product detail — overview, pricing (role-gated), stock config and movement history.

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth, useNav } from "@/lib/store";
import {
  formatNPR,
  formatDate,
  formatDateTime,
  productFinalPrice,
  stockStatus,
  humanize,
} from "@/lib/format";
import type {
  InventoryItemResponse,
  Product,
  StockMovement,
} from "@/lib/types";
import { inventoryDetailToProduct } from "@/lib/inventory";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { parseImages } from "@/components/website/hooks";
import { Globe2, ImagePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  Package,
  Pencil,
  ScanLine,
  Archive,
} from "lucide-react";
import { toast } from "sonner";
import { ProductFormDialog } from "./product-form";
import { StockAdjustDialog } from "./movements-view";

interface ProductDetailData {
  product: Product;
  movements: StockMovement[];
}

// Supports dynamic JSON attributes.
// The API currently returns attributes as a JSON string.
function parseAttributes(
  value: string | Record<string, unknown> | null | undefined
): Record<string, unknown> {
  if (!value) return {};

  try {
    const parsed =
      typeof value === "string" ? JSON.parse(value) : value;

    if (
      parsed &&
      typeof parsed === "object" &&
      !Array.isArray(parsed)
    ) {
      return parsed as Record<string, unknown>;
    }

    return {};
  } catch {
    return {};
  }
}

// Formats attribute values safely, including arrays and nested objects.
function formatAttributeValue(value: unknown): string {
  if (value === null || value === undefined || value === "") {
    return "—";
  }

  if (Array.isArray(value)) {
    return value.map(formatAttributeValue).join(", ");
  }

  if (typeof value === "object") {
    return JSON.stringify(value);
  }

  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }

  return String(value);
}

function parseJsonArray(s: string | null | undefined): string[] {
  try {
    const v = JSON.parse(s || "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className="text-xs font-medium text-slate-800 mt-0.5">
        {children}
      </p>
    </div>
  );
}

export function ProductDetailsView({
  params,
}: {
  params: Record<string, string>;
}) {
  const navigate = useNav((s) => s.navigate);
  const user = useAuth((s) => s.user);
  const canManage = user?.role === "ADMIN" || user?.role === "SERVICE";
  const qc = useQueryClient();

  const [editOpen, setEditOpen] = useState(false);
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [togglingWebsite, setTogglingWebsite] = useState(false);

  const itemQuery = useQuery({
    queryKey: ["product", params.id],
    queryFn: () =>
      api.get<InventoryItemResponse>(
        `/api/inventory/${encodeURIComponent(params.id)}`
      ),
    enabled: !!params.id,
  });

  const movementsQuery = useQuery({
    queryKey: ["movements", "item", params.id],
    queryFn: () =>
      api.get<StockMovement[]>(
        `/api/stock-movements/item/${encodeURIComponent(params.id)}`
      ),
    enabled: !!params.id,
  });

  const p = itemQuery.data
    ? inventoryDetailToProduct(itemQuery.data)
    : undefined;

  const movements = movementsQuery.data ?? [];
  const isLoading = itemQuery.isLoading;

  const data: ProductDetailData | undefined = p
    ? { product: p, movements }
    : undefined;

  // Parse dynamic attributes directly from the API response.
  const attributes = itemQuery.data
    ? parseAttributes(itemQuery.data.attributes)
    : {};

  const attributeEntries = Object.entries(attributes).filter(
    ([, value]) => value !== null && value !== undefined && value !== ""
  );

  if (isLoading) {
    return (
      <div className="p-6 text-sm text-muted-foreground">
        Loading product...
      </div>
    );
  }

  if (itemQuery.isError) {
    return (
      <EmptyState
        icon={Package}
        title="Product not found"
        description={
          itemQuery.error instanceof Error
            ? itemQuery.error.message
            : "Could not load this inventory item."
        }
        action={
          <Button
            size="sm"
            variant="outline"
            className="h-8 text-xs"
            onClick={() => navigate("inventory")}
          >
            Back to inventory
          </Button>
        }
      />
    );
  }

  if (!p) {
    return (
      <EmptyState
        icon={Package}
        title="Product not found"
        description="The requested product does not exist or was removed."
        action={
          <Button
            size="sm"
            variant="outline"
            className="h-8 text-xs"
            onClick={() => navigate("inventory")}
          >
            Back to inventory
          </Button>
        }
      />
    );
  }

  const finalPrice = productFinalPrice(p);
  const profit = finalPrice - p.costPrice;
  const margin = finalPrice > 0 ? (profit / finalPrice) * 100 : 0;

  const compatibleBrands = parseJsonArray(p.compatibleBrands);
  const compatibleModels = parseJsonArray(p.compatibleModels);

  async function archive() {
    if (!p) return;

    setArchiving(true);

    try {
      await api.del(`/api/inventory/${p.id}`);

      toast.success("Product archived");
      setArchiveOpen(false);

      qc.invalidateQueries({ queryKey: ["products"] });
      qc.invalidateQueries({ queryKey: ["product", p.id] });

      navigate("inventory");
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : "Failed to archive"
      );
    } finally {
      setArchiving(false);
    }
  }

  async function toggleWebsiteVisible() {
    if (!p) return;

    const next = !p.websiteVisible;

    setTogglingWebsite(true);

    try {
      await api.put(`/api/inventory/${p.id}`, { isPublished: next });

      toast.success(
        next
          ? "Now visible on the website"
          : "Hidden from the website"
      );

      qc.invalidateQueries({ queryKey: ["product", p.id] });
      qc.invalidateQueries({ queryKey: ["products"] });
      qc.invalidateQueries({ queryKey: ["website-products"] });
      qc.invalidateQueries({ queryKey: ["website-overview"] });
    } catch (e) {
      toast.error(
        e instanceof Error
          ? e.message
          : "Failed to update website visibility"
      );
    } finally {
      setTogglingWebsite(false);
    }
  }

  return (
    <div>
      <PageHeader
        title={p.name}
        description={`${humanize(p.category)} · SKU ${p.sku}${
          p.brand ? ` · ${p.brand}` : ""
        }`}
        onBack={() => navigate("inventory")}
        actions={
          <>
            {canManage && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs"
                  onClick={() => setAdjustOpen(true)}
                >
                  <ScanLine className="h-3.5 w-3.5 mr-1.5" />
                  Adjust Stock
                </Button>

                <Button
                  size="sm"
                  className="h-8 text-xs"
                  onClick={() => setEditOpen(true)}
                >
                  <Pencil className="h-3.5 w-3.5 mr-1.5" />
                  Edit
                </Button>
              </>
            )}

            {canManage && p.status !== "ARCHIVED" && (
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs text-red-600 hover:text-red-700"
                onClick={() => setArchiveOpen(true)}
              >
                <Archive className="h-3.5 w-3.5 mr-1.5" />
                Archive
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 mb-4">
        {/* Overview */}
        <Card className="border shadow-none">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Overview</CardTitle>
          </CardHeader>

          <CardContent className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
            <Field label="Category">
              {humanize(p.category)}
            </Field>

            <Field label="Sub-category">
              {p.subCategory ?? "—"}
            </Field>

            <Field label="Brand">
              {p.brand ?? "—"}
            </Field>

            <Field label="Size">
              {p.size ?? "—"}
            </Field>

            {/* Material removed from Overview */}

            <Field label="Warranty">
              {p.warrantyMonths != null
                ? `${p.warrantyMonths} months`
                : "—"}
            </Field>

            <Field label="Quantity">
  {itemQuery.data?.qtyOnHand ?? 0} {p.unit}
</Field>

            <Field label="Barcode">
              <span className="font-mono">
                {p.barcode ?? "—"}
              </span>
            </Field>

            <Field label="Supplier">
              {p.supplier?.name ?? "—"}
            </Field>

            <Field label="Status">
              <StatusBadge value={p.status} />
            </Field>

            <Field label="Created">
              {formatDate(p.createdAt)}
            </Field>

            <div className="col-span-2">
              <p className="text-[11px] text-muted-foreground">
                Compatible brands
              </p>

              <div className="flex flex-wrap gap-1 mt-1">
                {compatibleBrands.length === 0 && (
                  <span className="text-xs">—</span>
                )}

                {compatibleBrands.map((b) => (
                  <Badge
                    key={b}
                    variant="outline"
                    className="text-[11px] font-normal"
                  >
                    {b}
                  </Badge>
                ))}
              </div>
            </div>

            {compatibleModels.length > 0 && (
              <div className="col-span-2">
                <p className="text-[11px] text-muted-foreground">
                  Compatible models
                </p>

                <div className="flex flex-wrap gap-1 mt-1">
                  {compatibleModels.map((m) => (
                    <Badge
                      key={m}
                      variant="outline"
                      className="text-[11px] font-normal"
                    >
                      {m}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            {p.description && (
              <div className="col-span-2 rounded bg-slate-50 border p-2 text-slate-700">
                {p.description}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Pricing */}
        <Card className="border shadow-none">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Pricing</CardTitle>
          </CardHeader>

          <CardContent className="space-y-3 text-xs">
            <div className="flex items-baseline justify-between">
              <span className="text-muted-foreground">
                Final selling price
              </span>

              <span className="text-lg font-semibold text-slate-900">
                {formatNPR(finalPrice)}
              </span>
            </div>

            {p.discountType !== "NONE" && p.discountValue > 0 && (
              <p className="text-[11px] text-muted-foreground">
                {p.sellingPrice > 0 && (
                  <>
                    List{" "}
                    <span className="line-through">
                      {formatNPR(p.sellingPrice)}
                    </span>
                    {" · "}
                    {p.discountType === "PERCENT"
                      ? `${p.discountValue}% off`
                      : `${formatNPR(p.discountValue)} off`}
                  </>
                )}
              </p>
            )}

            <Separator />

            <div className="grid grid-cols-2 gap-x-4 gap-y-3">
              <Field label="Cost price">
                {formatNPR(p.costPrice)}
              </Field>

              <Field label="Min selling price">
                {p.minSellingPrice != null
                  ? formatNPR(p.minSellingPrice)
                  : "—"}
              </Field>

              <Field label="Profit / unit">
                <span
                  className={
                    profit >= 0
                      ? "text-emerald-700"
                      : "text-red-600"
                  }
                >
                  {formatNPR(profit)}
                </span>
              </Field>

              <Field label="Margin">
                {margin.toFixed(1)}%
              </Field>
            </div>
          </CardContent>
        </Card>

        {/* Stock */}
        <Card className="border shadow-none">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center justify-between">
              Stock
              <StatusBadge value={stockStatus(p)} />
            </CardTitle>
          </CardHeader>

          <CardContent className="space-y-3 text-xs">
            <div className="flex items-baseline justify-between">
              <span className="text-muted-foreground">
                Current stock
              </span>

              <span className="text-lg font-semibold text-slate-900 tabular-nums">
                {p.stock}{" "}
                <span className="text-xs font-normal text-muted-foreground">
                  {p.unit}
                </span>
              </span>
            </div>

            <Separator />

            <div className="grid grid-cols-2 gap-x-4 gap-y-3">
              <Field label="Min stock (alert)">
                {p.minStock} {p.unit}
              </Field>

              <Field label="Shelf location">
                {p.location ?? "—"}
              </Field>

              <Field label="Stock value (cost)">
                {formatNPR(p.stock * p.costPrice)}
              </Field>

              <Field label="Retail value">
                {formatNPR(p.stock * finalPrice)}
              </Field>
            </div>

            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs w-full"
              onClick={() => setAdjustOpen(true)}
            >
              <ScanLine className="h-3.5 w-3.5 mr-1.5" />
              Adjust stock
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Product Attributes */}
      <Card className="border shadow-none mb-4">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">
            Product Attributes
          </CardTitle>
        </CardHeader>

        <CardContent>
          {attributeEntries.length === 0 ? (
            <p className="text-xs text-muted-foreground py-3 text-center">
              No additional attributes available.
            </p>
          ) : (
            <div className="rounded-md border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50/80">
                    <TableHead className="text-xs w-[40%]">
                      Attribute
                    </TableHead>
                    <TableHead className="text-xs">
                      Value
                    </TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody>
                  {attributeEntries.map(([key, value]) => (
                    <TableRow key={key}>
                      <TableCell className="text-xs font-medium text-slate-700">
                        {humanize(key)}
                      </TableCell>

                      <TableCell className="text-xs text-slate-600 break-words whitespace-normal">
                        {formatAttributeValue(value)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Website visibility */}
      <Card className="border shadow-none mb-4">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-1.5">
            <Globe2 className="h-3.5 w-3.5 text-orange-600" />
            Website Listing

            {p.websiteVisible ? (
              <Badge
                variant="outline"
                className="ml-1 text-[10px] bg-emerald-50 text-emerald-700 border-emerald-200"
              >
                Visible
              </Badge>
            ) : (
              <Badge
                variant="outline"
                className="ml-1 text-[10px] bg-slate-100 text-slate-500 border-slate-200"
              >
                Hidden
              </Badge>
            )}
          </CardTitle>
        </CardHeader>

        <CardContent className="text-xs space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Field label="Public price">
              <span className="font-semibold">
                {formatNPR(p.websitePrice ?? finalPrice)}
              </span>

              {p.websitePrice != null && (
                <span className="ml-1 text-[10px] text-muted-foreground">
                  override
                </span>
              )}
            </Field>

            <Field label="Photos">
              <span className="inline-flex items-center gap-1">
                <ImagePlus className="h-3 w-3 text-muted-foreground" />
                {parseImages(p.websiteImages).length} added
              </span>
            </Field>

            <Field label="Discount shown">
              {p.discountType === "PERCENT" && p.discountValue > 0
                ? `${p.discountValue}% off`
                : p.discountType === "FIXED" && p.discountValue > 0
                  ? `${formatNPR(p.discountValue)} off`
                  : "—"}
            </Field>

            <Field label="Stock shown">
              {p.stock > 0 ? "In stock" : "Out of stock badge"}
            </Field>
          </div>

          {p.websiteDescription && (
            <p className="rounded bg-slate-50 border p-2 text-slate-700 whitespace-pre-line">
              {p.websiteDescription}
            </p>
          )}

          <div className="flex flex-wrap gap-2 pt-0.5">
            {canManage && <Button
              size="sm"
              variant={p.websiteVisible ? "outline" : "default"}
              className="h-7 text-xs"
              disabled={
                togglingWebsite ||
                (!p.websiteVisible && p.status !== "ACTIVE")
              }
              title={
                !p.websiteVisible && p.status !== "ACTIVE"
                  ? "Only active products can appear on the website"
                  : undefined
              }
              onClick={toggleWebsiteVisible}
            >
              {p.websiteVisible
                ? "Hide from website"
                : "Show on website"}
            </Button>}

            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={() => navigate("website-products")}
            >
              Manage all website products
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Stock history */}
      <Card className="border shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Stock History</CardTitle>
        </CardHeader>

        <CardContent>
          {data && data.movements.length === 0 ? (
            <p className="text-xs text-muted-foreground py-4 text-center">
              No stock movements recorded yet.
            </p>
          ) : (
            <div className="max-h-96 overflow-y-auto rounded-md border bg-white">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50/80">
                    <TableHead className="text-xs">Date</TableHead>
                    <TableHead className="text-xs">Type</TableHead>
                    <TableHead className="text-xs text-right">Qty</TableHead>
                    <TableHead className="text-xs text-right">Stock</TableHead>
                    <TableHead className="text-xs">Reference</TableHead>
                    <TableHead className="text-xs">User</TableHead>
                    <TableHead className="text-xs">Reason</TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody>
                  {(data?.movements ?? []).map((m) => (
                    <TableRow key={m.id}>
                      <TableCell className="text-xs whitespace-nowrap">
                        {formatDateTime(m.createdAt)}
                      </TableCell>

                      <TableCell>
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium">
                          {m.qtyDelta > 0 ? (
                            <ArrowDownToLine className="h-3 w-3 text-emerald-600" />
                          ) : m.qtyDelta < 0 ? (
                            <ArrowUpFromLine className="h-3 w-3 text-red-600" />
                          ) : (
                            <ArrowLeftRight className="h-3 w-3 text-slate-500" />
                          )}
                          {humanize(m.movementType)}
                        </span>
                      </TableCell>

                      <TableCell
                        className={
                          "text-xs text-right font-semibold tabular-nums " +
                          (m.qtyDelta > 0
                            ? "text-emerald-600"
                            : m.qtyDelta < 0
                              ? "text-red-600"
                              : "text-slate-600")
                        }
                      >
                        {m.qtyDelta > 0 ? "+" : ""}
                        {m.qtyDelta}
                      </TableCell>

                      <TableCell className="text-xs text-right tabular-nums">
                        {m.qtyAfter}
                      </TableCell>

                      <TableCell className="font-mono text-xs">
                        {m.refDisplay ?? m.refType ?? "—"}
                      </TableCell>

                      <TableCell className="text-xs">
                        {m.userName ?? "—"}
                      </TableCell>

                      <TableCell className="text-xs text-muted-foreground">
                        {m.reason ?? "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {canManage && (
        <ProductFormDialog
          open={editOpen}
          product={p}
          onOpenChange={setEditOpen}
        />
      )}

      {canManage && adjustOpen && (
        <StockAdjustDialog
          open
          product={p}
          onOpenChange={(o) => {
            setAdjustOpen(o);
            if (!o) {
              qc.invalidateQueries({
                queryKey: ["product", params.id],
              });
            }
          }}
        />
      )}

      {canManage && (
        <ConfirmDialog
          open={archiveOpen}
          onOpenChange={setArchiveOpen}
          title="Archive this product?"
          description={`"${p.name}" will be hidden from active inventory and POS. History is kept.`}
          confirmLabel="Archive"
          destructive
          loading={archiving}
          onConfirm={archive}
        />
      )}
    </div>
  );
}
