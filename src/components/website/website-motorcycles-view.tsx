"use client";

// Motorcycle Listings — publish showroom units to the public website and manage their listing content.

import { useMemo, useState } from "react";
import { Bike, Check, Eye, Globe2, Pencil, Search, Star } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/store";
import { canManageWebsiteVisibility, canPublishWebsite } from "@/lib/permissions";
import { formatNPR } from "@/lib/format";
import type { WebsiteMotorcycle } from "@/lib/types";
import {
  parseHighlights,
  parseImages,
  publicBasePrice,
  publicDiscountPercent,
  publicPrice,
  useUpdateWebsiteMotorcycle,
  useWebsiteMotorcycles,
  type WebsiteMotorcycleFilters,
} from "./hooks";
import { StringListEditor, TableSkeleton, Thumb, WebsiteStatusBadge } from "./shared";
import { ImageManager, WebsitePricePreview } from "@/components/shared/image-manager";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/empty-state";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { useDebouncedValue } from "@/components/sales/hooks";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export function WebsiteMotorcyclesView() {
  const user = useAuth((s) => s.user);
  const canVisibility = canManageWebsiteVisibility(user);
  const canPublish = canPublishWebsite(user);

  const [searchTerm, setSearchTerm] = useState("");
  const search = useDebouncedValue(searchTerm.trim(), 300);
  const [status, setStatus] = useState("all");
  const [featuredOnly, setFeaturedOnly] = useState(false);

  const filters = useMemo<WebsiteMotorcycleFilters>(
    () => ({
      search: search || undefined,
      status: status === "all" ? undefined : (status as "PUBLISHED" | "UNPUBLISHED"),
      featured: featuredOnly || undefined,
    }),
    [search, status, featuredOnly]
  );

  const { data, isLoading } = useWebsiteMotorcycles(filters);
  const items = data?.items ?? [];
  const publishedCount = items.filter((m) => m.websiteStatus === "PUBLISHED").length;
  const featuredCount = items.filter((m) => m.websiteFeatured).length;

  const update = useUpdateWebsiteMotorcycle();
  const [unpublishing, setUnpublishing] = useState<WebsiteMotorcycle | null>(null);
  const [editing, setEditing] = useState<WebsiteMotorcycle | null>(null);
  const [previewing, setPreviewing] = useState<WebsiteMotorcycle | null>(null);

  function publish(m: WebsiteMotorcycle) {
    update.mutate(
      { id: m.id, websiteStatus: "PUBLISHED" },
      {
        onSuccess: () => toast.success(`${m.brand} ${m.model} is now live on the website`),
        onError: (e) => toast.error(e.message),
      }
    );
  }

  function toggleFeatured(m: WebsiteMotorcycle) {
    update.mutate(
      { id: m.id, websiteFeatured: !m.websiteFeatured },
      {
        onSuccess: () =>
          toast.success(
            m.websiteFeatured
              ? `${m.brand} ${m.model} removed from featured`
              : `${m.brand} ${m.model} featured on the homepage`
          ),
        onError: (e) => toast.error(e.message),
      }
    );
  }

  const filtered = search !== "" || status !== "all" || featuredOnly;

  return (
    <div>
      <PageHeader
        title="Motorcycle Listings"
        description="Publish motorcycles to the public website and manage their listing content."
        actions={
          <>
            <div className="relative w-full sm:w-56">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search brand, model, VIN..."
                className="pl-8 h-8 text-sm bg-white"
                aria-label="Search motorcycle listings"
              />
            </div>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="h-8 w-36 text-xs" aria-label="Filter by publish status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs">All listings</SelectItem>
                <SelectItem value="PUBLISHED" className="text-xs">Published</SelectItem>
                <SelectItem value="UNPUBLISHED" className="text-xs">Unpublished</SelectItem>
              </SelectContent>
            </Select>
            <label className="flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer select-none">
              <Checkbox
                checked={featuredOnly}
                onCheckedChange={(c) => setFeaturedOnly(c === true)}
                aria-label="Show featured only"
              />
              Featured
            </label>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 mb-4">
        <StatCard
          label="Published Listings"
          value={publishedCount}
          icon={Globe2}
          tone="success"
          hint="Live on the public website"
        />
        <StatCard label="Featured" value={featuredCount} icon={Star} tone="brand" hint="Starred on the homepage" />
      </div>

      {isLoading ? (
        <TableSkeleton rows={6} cols={6} />
      ) : items.length === 0 ? (
        <div className="rounded-md border bg-white">
          <EmptyState
            icon={Bike}
            title={filtered ? "No motorcycles match the current filters" : "No motorcycles found"}
            description={
              filtered
                ? "Try clearing the search or filters."
                : "Motorcycle inventory units appear here — publish them to make them visible on the public website."
            }
          />
        </div>
      ) : (
        <div className="rounded-md border bg-white overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50/80 hover:bg-slate-50">
                <TableHead className="h-9 text-xs font-semibold text-slate-600 w-20">Image</TableHead>
                <TableHead className="h-9 text-xs font-semibold text-slate-600">Bike</TableHead>
                <TableHead className="h-9 text-xs font-semibold text-slate-600">Public Price</TableHead>
                <TableHead className="h-9 text-xs font-semibold text-slate-600">Website Status</TableHead>
                <TableHead className="h-9 text-xs font-semibold text-slate-600 text-center w-14">Featured</TableHead>
                <TableHead className="h-9 text-xs font-semibold text-slate-600 text-right w-44">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((m) => (
                <TableRow key={m.id} className="hover:bg-slate-50/60">
                  <TableCell className="py-2">
                    <Thumb
                      src={parseImages(m.websiteImages)[0]}
                      kind="motorcycle"
                      alt={`${m.brand} ${m.model}`}
                      className="h-10 w-16"
                      imgClassName="h-10 w-16"
                    />
                  </TableCell>
                  <TableCell className="py-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-800 truncate">
                        {m.brand} {m.model}
                      </p>
                      <p className="text-[11px] text-muted-foreground truncate">
                        {[m.variant, String(m.year), m.color].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                  </TableCell>
                  <TableCell className="py-2">
                    <div className="flex items-center gap-1.5">
                      {publicDiscountPercent(m) > 0 && (
                        <span className="text-xs text-slate-400 line-through">{formatNPR(publicBasePrice(m))}</span>
                      )}
                      <span className="text-sm font-medium">{formatNPR(publicPrice(m))}</span>
                      {publicDiscountPercent(m) > 0 && (
                        <Badge
                          variant="outline"
                          className="text-[10px] px-1 py-0 bg-orange-50 text-orange-700 border-orange-200"
                        >
                          {publicDiscountPercent(m)}% off
                        </Badge>
                      )}
                      {m.websitePrice != null && (
                        <Badge
                          variant="outline"
                          className="text-[10px] px-1 py-0 bg-slate-50 text-slate-500 border-slate-200"
                        >
                          override
                        </Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="py-2">
                    <WebsiteStatusBadge value={m.websiteStatus} />
                  </TableCell>
                  <TableCell className="py-2 text-center">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      aria-label={
                        m.websiteFeatured
                          ? `Remove ${m.brand} ${m.model} from featured`
                          : `Feature ${m.brand} ${m.model} on homepage`
                      }
                      title={canPublish ? undefined : "Not authorized"}
                      disabled={!canPublish}
                      onClick={() => toggleFeatured(m)}
                    >
                      <Star
                        className={cn(
                          "h-4 w-4",
                          m.websiteFeatured ? "fill-amber-400 text-amber-400" : "text-slate-300"
                        )}
                      />
                    </Button>
                  </TableCell>
                  <TableCell className="py-2 text-right">
                    <div className="flex items-center justify-end gap-0.5">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs"
                        disabled={!canVisibility || update.isPending}
                        title={canVisibility ? undefined : "Not authorized"}
                        onClick={() => (m.websiteStatus === "PUBLISHED" ? setUnpublishing(m) : publish(m))}
                      >
                        {m.websiteStatus === "PUBLISHED" ? "Unpublish" : "Publish"}
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        aria-label={`Edit website listing for ${m.brand} ${m.model}`}
                        disabled={!canVisibility}
                        title={canVisibility ? undefined : "Not authorized"}
                        onClick={() => setEditing(m)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        aria-label={`Preview website listing for ${m.brand} ${m.model}`}
                        onClick={() => setPreviewing(m)}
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

      <ConfirmDialog
        open={!!unpublishing}
        onOpenChange={(o) => !o && setUnpublishing(null)}
        title="Unpublish from website?"
        description={`${unpublishing?.brand ?? ""} ${unpublishing?.model ?? ""} will be removed from the public website. The listing content is kept for later.`}
        confirmLabel="Unpublish"
        destructive
        loading={update.isPending}
        onConfirm={() => {
          if (!unpublishing) return;
          const m = unpublishing;
          update.mutate(
            { id: m.id, websiteStatus: "UNPUBLISHED" },
            {
              onSuccess: () => {
                toast.success(`${m.brand} ${m.model} unpublished from the website`);
                setUnpublishing(null);
              },
              onError: (e) => toast.error(e.message),
            }
          );
        }}
      />

      <MotoEditDialog open={!!editing} motorcycle={editing} onOpenChange={(o) => !o && setEditing(null)} />
      <MotoPreviewDialog open={!!previewing} motorcycle={previewing} onOpenChange={(o) => !o && setPreviewing(null)} />
    </div>
  );
}

/** Wrapper that remounts the editor so state resets each time it opens. */
function MotoEditDialog(props: { open: boolean; motorcycle: WebsiteMotorcycle | null; onOpenChange: (o: boolean) => void }) {
  const key = props.open ? `moto-edit-${props.motorcycle?.id ?? "none"}` : "closed";
  return <MotoEditDialogInner key={key} {...props} />;
}

function MotoEditDialogInner({
  open,
  motorcycle,
  onOpenChange,
}: {
  open: boolean;
  motorcycle: WebsiteMotorcycle | null;
  onOpenChange: (o: boolean) => void;
}) {
  const update = useUpdateWebsiteMotorcycle();
  const [description, setDescription] = useState(motorcycle?.websiteDescription ?? "");
  const [price, setPrice] = useState(motorcycle?.websitePrice != null ? String(motorcycle.websitePrice) : "");
  const [discountPct, setDiscountPct] = useState(String(motorcycle?.websiteDiscountPercent ?? 0));
  const [highlights, setHighlights] = useState<string[]>(parseHighlights(motorcycle?.websiteHighlights));
  const [images, setImages] = useState<string[]>(parseImages(motorcycle?.websiteImages));

  if (!motorcycle) return null;

  const basePrice = Number(price) || motorcycle.sellingPrice;
  const pct = Math.min(100, Math.max(0, Number(discountPct) || 0));

  function save() {
    if (!motorcycle) return;
    const p = price.trim();
    if (p !== "" && (isNaN(Number(p)) || Number(p) < 0)) {
      toast.error("Enter a valid price override");
      return;
    }
    const d = Number(discountPct) || 0;
    if (isNaN(d) || d < 0 || d > 100) {
      toast.error("Discount must be between 0 and 100");
      return;
    }
    update.mutate(
      {
        id: motorcycle.id,
        websiteDescription: description.trim() || null,
        websitePrice: p === "" ? null : Number(p),
        websiteDiscountPercent: d,
        websiteHighlights: highlights.map((h) => h.trim()).filter(Boolean),
        websiteImages: images.map((i) => i.trim()).filter(Boolean),
      },
      {
        onSuccess: () => {
          toast.success("Listing content saved");
          onOpenChange(false);
        },
        onError: (e) => toast.error(e.message),
      }
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base">
            Edit Website Listing — {motorcycle.brand} {motorcycle.model}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1">
            <Label className="text-xs">Public description</Label>
            <Textarea
              className="text-sm min-h-20"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Shown on the public listing page"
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
              placeholder={String(motorcycle.sellingPrice)}
            />
            <p className="text-[11px] text-muted-foreground">
              Leave empty to show the selling price ({formatNPR(motorcycle.sellingPrice)}).
            </p>
          </div>
          <StringListEditor
            label="Highlights"
            values={highlights}
            onChange={setHighlights}
            placeholder="e.g. 450cc liquid-cooled engine"
            max={10}
          />
          <ImageManager images={images} onChange={setImages} max={8} kind="motorcycle" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Website discount (%)</Label>
              <Input
                type="number"
                min="0"
                max="100"
                className="h-8 text-sm"
                value={discountPct}
                onChange={(e) => setDiscountPct(e.target.value)}
              />
              <p className="text-[11px] text-muted-foreground">Shown as a % off badge on the listing.</p>
            </div>
          </div>
          <WebsitePricePreview sellingPrice={motorcycle.sellingPrice} override={basePrice} discountPercent={pct} />
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => onOpenChange(false)} disabled={update.isPending}>
            Cancel
          </Button>
          <Button size="sm" className="h-8 text-xs" onClick={save} disabled={update.isPending}>
            {update.isPending ? "Saving..." : "Save listing"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Simulated public listing card for one motorcycle. */
function MotoPreviewDialog({
  open,
  motorcycle,
  onOpenChange,
}: {
  open: boolean;
  motorcycle: WebsiteMotorcycle | null;
  onOpenChange: (o: boolean) => void;
}) {
  const m = motorcycle;
  const imgs = m ? parseImages(m.websiteImages) : [];
  const highlights = m ? parseHighlights(m.websiteHighlights) : [];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base">Public listing preview</DialogTitle>
        </DialogHeader>
        {m && (
          <div className="overflow-hidden rounded-lg border">
            <Thumb
              src={imgs[0]}
              kind="motorcycle"
              alt={`${m.brand} ${m.model}`}
              className="h-44 w-full rounded-none border-0 border-b"
              imgClassName="h-44 w-full rounded-none border-0 border-b"
            />
            <div className="space-y-2.5 p-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 truncate">
                    {m.brand} {m.model} {m.variant}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {m.year} · {m.color}
                  </p>
                </div>
                <div className="text-right whitespace-nowrap">
                  {publicDiscountPercent(m) > 0 && (
                    <p className="text-[11px] text-slate-400 line-through">{formatNPR(publicBasePrice(m))}</p>
                  )}
                  <p className="text-sm font-bold text-orange-600">{formatNPR(publicPrice(m))}</p>
                  {publicDiscountPercent(m) > 0 && (
                    <span className="mt-0.5 inline-block rounded bg-orange-100 px-1.5 py-0.5 text-[10px] font-semibold text-orange-700">
                      {publicDiscountPercent(m)}% OFF
                    </span>
                  )}
                </div>
              </div>
              {highlights.length > 0 && (
                <ul className="space-y-1">
                  {highlights.slice(0, 5).map((h, i) => (
                    <li key={i} className="flex items-start gap-1.5 text-xs text-slate-700">
                      <Check className="h-3.5 w-3.5 text-emerald-600 mt-0.5 shrink-0" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              )}
              {m.websiteDescription && (
                <p className="text-xs text-slate-600 whitespace-pre-line">{m.websiteDescription}</p>
              )}
              <div className="flex items-center justify-between border-t pt-2">
                <span className="text-xs text-muted-foreground">Availability</span>
                <WebsiteStatusBadge value={m.websiteStatus} />
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
