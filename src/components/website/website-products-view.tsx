"use client";

// Parts & Accessories on the Website — visibility, public info and pricing for inventory products.

import { useMemo, useState } from "react";
import { Eye, Package, Pencil, Search, Star } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { formatNPR, humanize, productFinalPrice, stockStatus } from "@/lib/format";
import type { WebsiteProduct } from "@/lib/types";
import {
  parseImages,
  useUpdateWebsiteProduct,
  useWebsiteProducts,
  type WebsiteProductFilters,
} from "./hooks";
import { TableSkeleton, Thumb, WebsiteStatusBadge } from "./shared";
import { ImageManager, type ImageValue } from "@/components/shared/image-manager";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { useDebouncedValue } from "@/components/sales/hooks";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

function CategoryBadge({ category }: { category: string }) {
  const isPart = category === "PART";
  return (
    <Badge
      variant="outline"
      className={cn(
        "text-[10px] px-1.5 py-0 whitespace-nowrap",
        isPart ? "bg-slate-100 text-slate-700 border-slate-200" : "bg-teal-50 text-teal-700 border-teal-200"
      )}
    >
      {isPart ? "Part" : "Accessory"}
    </Badge>
  );
}

function StockCell({ p }: { p: WebsiteProduct }) {
  const s = stockStatus(p);
  if (s === "OUT_OF_STOCK") return <span className="text-xs font-medium text-red-600">Out of stock</span>;
  if (s === "LOW_STOCK")
    return <span className="text-xs font-medium text-amber-600">Low stock · {p.stock} left</span>;
  if (s === "DISCONTINUED" || s === "ARCHIVED")
    return <span className="text-xs text-muted-foreground">{humanize(s)}</span>;
  return <span className="text-xs font-medium text-emerald-700">In stock · {p.stock}</span>;
}

export function WebsiteProductsView() {
  const [searchTerm, setSearchTerm] = useState("");
  const search = useDebouncedValue(searchTerm.trim(), 300);
  const [category, setCategory] = useState("all");
  const [visibility, setVisibility] = useState("all");

  const filters = useMemo<WebsiteProductFilters>(
    () => ({
      search: search || undefined,
      category: category === "all" ? undefined : (category as "PART" | "ACCESSORY"),
      visible: visibility === "all" ? undefined : visibility === "visible",
    }),
    [search, category, visibility]
  );

  const { data, isLoading } = useWebsiteProducts(filters);
  const items = data?.items ?? [];

  const update = useUpdateWebsiteProduct();
  const [editing, setEditing] = useState<WebsiteProduct | null>(null);
  const [previewing, setPreviewing] = useState<WebsiteProduct | null>(null);

  function toggleVisible(p: WebsiteProduct, v: boolean) {
    update.mutate(
      { id: p.id, websiteVisible: v },
      {
        onSuccess: () =>
          toast.success(v ? `${p.name} is now visible on the website` : `${p.name} hidden from the website`),
        onError: (e) => toast.error(e.message),
      }
    );
  }

  function toggleFeatured(p: WebsiteProduct) {
    update.mutate(
      { id: p.id, websiteFeatured: !p.websiteFeatured },
      {
        onSuccess: () =>
          toast.success(
            p.websiteFeatured ? `${p.name} removed from featured` : `${p.name} featured on the homepage`
          ),
        onError: (e) => toast.error(e.message),
      }
    );
  }

  const filtered = search !== "" || category !== "all" || visibility !== "all";

  return (
    <div>
      <PageHeader
        title="Parts & Accessories on the Website"
        description="Choose which products are visible on the public website and manage their public info."
        actions={
          <>
            <div className="relative w-full sm:w-56">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search name or SKU..."
                className="pl-8 h-8 text-sm bg-white"
                aria-label="Search products"
              />
            </div>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger className="h-8 w-36 text-xs" aria-label="Filter by category">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs">All categories</SelectItem>
                <SelectItem value="PART" className="text-xs">Spare Parts</SelectItem>
                <SelectItem value="ACCESSORY" className="text-xs">Accessories</SelectItem>
              </SelectContent>
            </Select>
            <Select value={visibility} onValueChange={setVisibility}>
              <SelectTrigger className="h-8 w-32 text-xs" aria-label="Filter by website visibility">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs">All</SelectItem>
                <SelectItem value="visible" className="text-xs">Visible</SelectItem>
                <SelectItem value="hidden" className="text-xs">Hidden</SelectItem>
              </SelectContent>
            </Select>
          </>
        }
      />

      {isLoading ? (
        <TableSkeleton rows={6} cols={7} />
      ) : items.length === 0 ? (
        <div className="rounded-md border bg-white">
          <EmptyState
            icon={Package}
            title={filtered ? "No products match the current filters" : "No products found"}
            description={
              filtered
                ? "Try clearing the search or filters."
                : "Spare parts and accessories from inventory appear here — make them visible to show them on the website."
            }
          />
        </div>
      ) : (
        <div className="rounded-md border bg-white overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50/80 hover:bg-slate-50">
                <TableHead className="h-9 text-xs font-semibold text-slate-600 w-20">Image</TableHead>
                <TableHead className="h-9 text-xs font-semibold text-slate-600">Product</TableHead>
                <TableHead className="h-9 text-xs font-semibold text-slate-600">Availability</TableHead>
                <TableHead className="h-9 text-xs font-semibold text-slate-600">Public Price</TableHead>
                <TableHead className="h-9 text-xs font-semibold text-slate-600">Visible</TableHead>
                <TableHead className="h-9 text-xs font-semibold text-slate-600 text-center w-14">Featured</TableHead>
                <TableHead className="h-9 text-xs font-semibold text-slate-600 text-right w-28">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((p) => (
                <TableRow key={p.id} className="hover:bg-slate-50/60">
                  <TableCell className="py-2">
                    <Thumb
                      src={parseImages(p.websiteImages)[0]}
                      kind={p.category === "PART" ? "part" : "accessory"}
                      alt={p.name}
                      className="h-10 w-16"
                      imgClassName="h-10 w-16"
                    />
                  </TableCell>
                  <TableCell className="py-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="text-sm font-medium text-slate-800 truncate">{p.name}</p>
                        <CategoryBadge category={p.category} />
                      </div>
                      <p className="text-[11px] text-muted-foreground truncate">
                        <span className="font-mono">{p.sku}</span>
                        {p.brand ? ` · ${p.brand}` : ""}
                      </p>
                    </div>
                  </TableCell>
                  <TableCell className="py-2">
                    <StockCell p={p} />
                  </TableCell>
                  <TableCell className="py-2">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-medium">
                        {formatNPR(p.websitePrice ?? productFinalPrice(p))}
                      </span>
                      {p.websitePrice != null ? (
                        <Badge
                          variant="outline"
                          className="text-[10px] px-1 py-0 bg-orange-50 text-orange-700 border-orange-200"
                        >
                          override
                        </Badge>
                      ) : p.discountType !== "NONE" ? (
                        <span className="text-[11px] text-muted-foreground">discounted</span>
                      ) : null}
                    </div>
                  </TableCell>
                  <TableCell className="py-2">
                    <div className="flex items-center gap-2">
                      <Switch
                        checked={p.websiteVisible}
                        disabled={update.isPending}
                        aria-label={p.websiteVisible ? `Hide ${p.name} from website` : `Show ${p.name} on website`}
                        onCheckedChange={(v) => toggleVisible(p, v)}
                      />
                      <span className={cn("text-[11px]", p.websiteVisible ? "text-emerald-700" : "text-muted-foreground")}>
                        {p.websiteVisible ? "Visible" : "Hidden"}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="py-2 text-center">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      aria-label={p.websiteFeatured ? `Unfeature ${p.name}` : `Feature ${p.name} on homepage`}
                      onClick={() => toggleFeatured(p)}
                    >
                      <Star
                        className={cn(
                          "h-4 w-4",
                          p.websiteFeatured ? "fill-amber-400 text-amber-400" : "text-slate-300"
                        )}
                      />
                    </Button>
                  </TableCell>
                  <TableCell className="py-2 text-right">
                    <div className="flex items-center justify-end gap-0.5">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        aria-label={`Edit website info for ${p.name}`}
                        onClick={() => setEditing(p)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        aria-label={`Preview website card for ${p.name}`}
                        onClick={() => setPreviewing(p)}
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <ProductEditDialog open={!!editing} product={editing} onOpenChange={(o) => !o && setEditing(null)} />
      <ProductPreviewDialog open={!!previewing} product={previewing} onOpenChange={(o) => !o && setPreviewing(null)} />
    </div>
  );
}

/** Wrapper that remounts the editor so state resets each time it opens. */
function ProductEditDialog(props: { open: boolean; product: WebsiteProduct | null; onOpenChange: (o: boolean) => void }) {
  const key = props.open ? `prod-edit-${props.product?.id ?? "none"}` : "closed";
  return <ProductEditDialogInner key={key} {...props} />;
}

function ProductEditDialogInner({
  open,
  product,
  onOpenChange,
}: {
  open: boolean;
  product: WebsiteProduct | null;
  onOpenChange: (o: boolean) => void;
}) {
  const update = useUpdateWebsiteProduct();
  const [description, setDescription] = useState(product?.websiteDescription ?? "");
  const [price, setPrice] = useState(product?.websitePrice != null ? String(product.websitePrice) : "");
  const [images, setImages] = useState<ImageValue[]>(parseImages(product?.websiteImages));
  const [uploadingImages, setUploadingImages] = useState(false);

  if (!product) return null;

  const finalPrice = productFinalPrice(product);

  async function save() {
    if (!product || uploadingImages || update.isPending) return;

    const v = price.trim();
    if (v !== "" && (isNaN(Number(v)) || Number(v) < 0)) {
      toast.error("Enter a valid price override");
      return;
    }

    setUploadingImages(true);

    try {
      // ImageManager keeps new files as File objects. Upload them only on Save.
      const pendingFiles = images.filter((image): image is File => image instanceof File);
      let resolvedImages = images.filter((image): image is string => typeof image === "string");

      if (pendingFiles.length > 0) {
        const body = new FormData();
        pendingFiles.forEach((file) => body.append("file", file));

        const response = await api.post<{ urls: string[] }>("/api/uploads", body);
        if (!response?.urls || response.urls.length !== pendingFiles.length) {
          throw new Error("Image upload failed: the server returned an unexpected response.");
        }

        let uploadedIndex = 0;
        resolvedImages = images.map((image) =>
          image instanceof File ? response.urls[uploadedIndex++] : image
        ).filter((image): image is string => typeof image === "string");
      }

      // Preserve uploaded paths in local state so a failed product update can be retried
      // without uploading the same files again.
      setImages(resolvedImages);

      update.mutate(
        {
          id: product.id,
          websiteDescription: description.trim() || null,
          websitePrice: v === "" ? null : Number(v),
          websiteImages: resolvedImages.map((image) => image.trim()).filter(Boolean),
        },
        {
          onSuccess: () => {
            setUploadingImages(false);
            toast.success("Product website info saved");
            onOpenChange(false);
          },
          onError: (e) => {
            setUploadingImages(false);
            toast.error(e.message);
          },
        }
      );
    } catch (error) {
      setUploadingImages(false);
      toast.error(error instanceof Error ? error.message : "Unable to upload product images");
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => {
      if (!uploadingImages && !update.isPending) onOpenChange(next);
    }}>
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base">Website Info — {product.name}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1">
            <Label className="text-xs">Public description</Label>
            <Textarea
              className="text-sm min-h-20"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Shown on the public product card"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Public price override (Rs.)</Label>
            <Input
              type="number"
              min="0"
              className="h-8 text-sm"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder={String(finalPrice)}
            />
            <p className="text-[11px] text-muted-foreground">
              Leave empty to show the shop price ({formatNPR(finalPrice)}
              {product.discountType !== "NONE" ? " after discount" : ""}).
            </p>
          </div>
          <ImageManager
            images={images}
            onChange={setImages}
            max={8}
            kind={product.category === "ACCESSORY" ? "accessory" : "part"}
          />
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => onOpenChange(false)} disabled={update.isPending || uploadingImages}>
            Cancel
          </Button>
          <Button size="sm" className="h-8 text-xs" onClick={save} disabled={update.isPending || uploadingImages}>
            {uploadingImages ? "Uploading images..." : update.isPending ? "Saving..." : "Save product info"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Simulated public product card. Never shows cost, supplier or internal notes. */
function ProductPreviewDialog({
  open,
  product,
  onOpenChange,
}: {
  open: boolean;
  product: WebsiteProduct | null;
  onOpenChange: (o: boolean) => void;
}) {
  const p = product;
  const imgs = p ? parseImages(p.websiteImages) : [];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="text-base">Public product card</DialogTitle>
        </DialogHeader>
        {p && (
          <div className="overflow-hidden rounded-lg border">
            <Thumb
              src={imgs[0]}
              kind={p.category === "PART" ? "part" : "accessory"}
              alt={p.name}
              className="h-40 w-full rounded-none border-0 border-b"
              imgClassName="h-40 w-full rounded-none border-0 border-b"
            />
            <div className="space-y-2 p-3">
              <div className="flex items-center justify-between gap-2">
                <CategoryBadge category={p.category} />
                <span
                  className={cn(
                    "text-[11px] font-medium",
                    p.stock > 0 ? "text-emerald-700" : "text-red-600"
                  )}
                >
                  {p.stock > 0 ? `In stock · ${p.stock}` : "Out of stock"}
                </span>
              </div>
              <p className="text-sm font-semibold text-slate-900">{p.name}</p>
              {p.brand && <p className="text-[11px] text-muted-foreground">{p.brand}</p>}
              {p.websiteDescription && (
                <p className="text-xs text-slate-600 whitespace-pre-line">{p.websiteDescription}</p>
              )}
              <div className="flex items-center justify-between border-t pt-2">
                <span className="text-sm font-bold text-orange-600">
                  {formatNPR(p.websitePrice ?? productFinalPrice(p))}
                </span>
                <WebsiteStatusBadge value={p.websiteVisible ? "PUBLISHED" : "UNPUBLISHED"} />
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
