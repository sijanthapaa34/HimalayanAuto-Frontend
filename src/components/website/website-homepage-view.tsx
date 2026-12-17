"use client";

// Homepage & Banners — hero banners, featured motorcycles and HOME promotional sections.

import { useState } from "react";
import { Image as ImageIcon, LayoutTemplate, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { ImageManager, type ImageValue } from "@/components/shared/image-manager";
import type { WebsiteBanner, WebsiteSection } from "@/lib/types";
import {
  parseImages,
  useBanners,
  useDeleteBanner,
  useSaveBanner,
  useSaveSection,
  useSections,
  useUpdateWebsiteMotorcycle,
  useWebsiteMotorcycles,
} from "./hooks";
import {
  CTA_VIEWS,
  PublishBadge,
  SectionEditorDialog,
  SkeletonRows,
  Thumb,
  WebsiteStatusBadge,
} from "./shared";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function WebsiteHomepageView() {
  const bannersQ = useBanners();
  const featuredQ = useWebsiteMotorcycles({ featured: true });
  const sectionsQ = useSections("HOME");

  const updateBike = useUpdateWebsiteMotorcycle();
  const saveBanner = useSaveBanner();
  const deleteBanner = useDeleteBanner();
  const saveSection = useSaveSection();

  const [bannerDialog, setBannerDialog] = useState<{ open: boolean; banner: WebsiteBanner | null }>({
    open: false,
    banner: null,
  });
  const [deletingBanner, setDeletingBanner] = useState<WebsiteBanner | null>(null);
  const [sectionDialog, setSectionDialog] = useState<{ open: boolean; section: WebsiteSection | null }>({
    open: false,
    section: null,
  });

  const banners = [...(bannersQ.data?.items ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
  const featured = featuredQ.data?.items ?? [];
  const homeSections = [...(sectionsQ.data?.items ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);

  function toggleSectionPublished(s: WebsiteSection, published: boolean) {
    saveSection.mutate(
      { id: s.id, published },
      {
        onSuccess: () => toast.success(published ? "Section published" : "Section unpublished"),
        onError: (e) => toast.error(e.message),
      }
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Homepage & Banners"
        description="Control the hero banners, promotions and featured items on the public homepage."
      />

      {/* 1 — Hero banners */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <CardTitle className="text-sm">Hero Banners</CardTitle>
              <p className="text-xs text-muted-foreground mt-0.5">
                Rotating banners shown at the top of the public homepage.
              </p>
            </div>
            <Button
              size="sm"
              className="h-8 text-xs"
              onClick={() => setBannerDialog({ open: true, banner: null })}
            >
              <Plus className="h-3.5 w-3.5 mr-1.5" /> Add Banner
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {bannersQ.isLoading ? (
            <SkeletonRows rows={3} />
          ) : banners.length === 0 ? (
            <EmptyState
              icon={ImageIcon}
              title="No hero banners yet"
              description="Add a banner with a headline and image to greet website visitors."
              action={
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs"
                  onClick={() => setBannerDialog({ open: true, banner: null })}
                >
                  <Plus className="h-3.5 w-3.5 mr-1.5" /> Add first banner
                </Button>
              }
            />
          ) : (
            <div className="divide-y rounded-md border">
              {banners.map((b, i) => (
                <div key={b.id} className="flex items-center gap-3 px-3 py-2">
                  <span className="w-5 text-center rounded bg-slate-100 py-0.5 text-[10px] font-mono text-muted-foreground shrink-0">
                    {i + 1}
                  </span>
                  <Thumb src={b.imageUrl} kind="product" alt={b.title} className="h-9 w-14" imgClassName="h-9 w-14" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-800 truncate">{b.title}</p>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {b.subtitle || "No subtitle"} · order {b.sortOrder}
                    </p>
                  </div>
                  {b.ctaLabel && (
                    <span className="hidden md:inline text-[11px] text-muted-foreground shrink-0">
                      CTA: {b.ctaLabel}
                    </span>
                  )}
                  <Switch
                    checked={b.active}
                    disabled={saveBanner.isPending}
                    aria-label={`Toggle banner ${b.title}`}
                    onCheckedChange={(v) =>
                      saveBanner.mutate(
                        { id: b.id, active: v },
                        {
                          onSuccess: () => toast.success(v ? "Banner activated" : "Banner hidden"),
                          onError: (e) => toast.error(e.message),
                        }
                      )
                    }
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 shrink-0"
                    aria-label={`Edit banner ${b.title}`}
                    onClick={() => setBannerDialog({ open: true, banner: b })}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 shrink-0 text-slate-400 hover:text-red-600"
                    aria-label={`Delete banner ${b.title}`}
                    onClick={() => setDeletingBanner(b)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 2 — Featured motorcycles */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">Featured Motorcycles</CardTitle>
          <p className="text-xs text-muted-foreground mt-0.5">
            Feature motorcycles from Motorcycle Listings (star icon) — they appear in the homepage grid.
          </p>
        </CardHeader>
        <CardContent>
          {featuredQ.isLoading ? (
            <SkeletonRows rows={3} />
          ) : featured.length === 0 ? (
            <EmptyState
              icon={Star}
              title="No featured motorcycles"
              description="Open Motorcycle Listings and use the star icon to feature units on the homepage."
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 max-h-96 overflow-y-auto">
              {featured.map((m) => (
                <div key={m.id} className="flex gap-3 rounded-md border p-2.5">
                  <Thumb
                    src={parseImages(m.websiteImages)[0]}
                    kind="motorcycle"
                    alt={`${m.brand} ${m.model}`}
                    className="h-14 w-20"
                    imgClassName="h-14 w-20"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-800 truncate">
                      {m.brand} {m.model} <span className="font-normal text-muted-foreground">{m.year}</span>
                    </p>
                    <p className="text-xs text-muted-foreground">{m.slug ?? ''}</p>
                    <div className="mt-1 flex items-center gap-1.5">
                      <WebsiteStatusBadge value={m.websiteStatus} />
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6"
                        aria-label={`Unfeature ${m.brand} ${m.model}`}
                        disabled={updateBike.isPending}
                        onClick={() =>
                          updateBike.mutate(
                            { id: m.id, websiteFeatured: false },
                            {
                              onSuccess: () => toast.success(`${m.brand} ${m.model} unfeatured`),
                              onError: (e) => toast.error(e.message),
                            }
                          )
                        }
                      >
                        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 3 — Promotional sections (HOME) */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">Promotional Sections</CardTitle>
          <p className="text-xs text-muted-foreground mt-0.5">
            HOME page sections rendered below the hero. Create new sections from Pages &amp; Settings.
          </p>
        </CardHeader>
        <CardContent>
          {sectionsQ.isLoading ? (
            <SkeletonRows rows={2} />
          ) : homeSections.length === 0 ? (
            <EmptyState
              icon={LayoutTemplate}
              title="No HOME sections yet"
              description="Add HOME page sections under Pages & Settings to promote services and offers here."
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 max-h-96 overflow-y-auto">
              {homeSections.map((s) => (
                <div key={s.id} className="rounded-md border p-3 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-800 truncate">{s.title}</p>
                      <p className="text-[10px] font-mono text-muted-foreground truncate">
                        {s.key} · order {s.sortOrder}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <PublishBadge published={s.published} />
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        aria-label={`Edit section ${s.title}`}
                        onClick={() => setSectionDialog({ open: true, section: s })}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                  {s.body && <p className="text-xs text-slate-600 whitespace-pre-line line-clamp-2">{s.body}</p>}
                  <div className="flex items-center justify-between">
                    {s.ctaLabel ? (
                      <span className="text-[11px] text-muted-foreground truncate">CTA: {s.ctaLabel}</span>
                    ) : (
                      <span />
                    )}
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Switch
                        checked={s.published}
                        disabled={saveSection.isPending}
                        aria-label={`Toggle section ${s.title}`}
                        onCheckedChange={(v) => toggleSectionPublished(s, v)}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <BannerDialog
        open={bannerDialog.open}
        banner={bannerDialog.banner}
        onOpenChange={(o) => setBannerDialog((s) => ({ ...s, open: o }))}
      />

      <SectionEditorDialog
        open={sectionDialog.open}
        section={sectionDialog.section}
        onOpenChange={(o) => setSectionDialog((s) => ({ ...s, open: o }))}
      />

      <ConfirmDialog
        open={!!deletingBanner}
        onOpenChange={(o) => !o && setDeletingBanner(null)}
        title="Delete banner?"
        description={`"${deletingBanner?.title ?? ""}" will be permanently removed from the website.`}
        confirmLabel="Delete"
        destructive
        loading={deleteBanner.isPending}
        onConfirm={() => {
          if (!deletingBanner) return;
          const b = deletingBanner;
          deleteBanner.mutate(b.id, {
            onSuccess: () => {
              toast.success("Banner deleted");
              setDeletingBanner(null);
            },
            onError: (e) => toast.error(e.message),
          });
        }}
      />
    </div>
  );
}

/** Wrapper that remounts the banner editor so state resets each time it opens. */
function BannerDialog(props: { open: boolean; banner: WebsiteBanner | null; onOpenChange: (o: boolean) => void }) {
  const key = props.open ? `banner-${props.banner?.id ?? "new"}` : "closed";
  return <BannerDialogInner key={key} {...props} />;
}


function BannerDialogInner({
  open,
  banner,
  onOpenChange,
}: {
  open: boolean;
  banner: WebsiteBanner | null;
  onOpenChange: (o: boolean) => void;
}) {
  const save = useSaveBanner();

  const [form, setForm] = useState({
    title: banner?.title ?? "",
    subtitle: banner?.subtitle ?? "",
    ctaLabel: banner?.ctaLabel ?? "",
    ctaView: banner?.ctaView ?? "",
    sortOrder: String(banner?.sortOrder ?? 0),
    active: banner?.active ?? true,
  });

  const [images, setImages] = useState<ImageValue[]>(
    banner?.imageUrl ? [banner.imageUrl] : []
  );
  const [uploadingImages, setUploadingImages] = useState(false);

  const set = (k: keyof typeof form, v: string | boolean) =>
    setForm((f) => ({ ...f, [k]: v }));

  async function submit() {
    if (uploadingImages || save.isPending) return;

    if (!form.title.trim()) {
      toast.error("Title is required");
      return;
    }

    setUploadingImages(true);

    try {
      // Upload only newly selected files when Save is clicked.
      const pendingFiles = images.filter(
        (image): image is File => image instanceof File
      );

      let resolvedImages = images.filter(
        (image): image is string => typeof image === "string"
      );

      if (pendingFiles.length > 0) {
        const body = new FormData();

        pendingFiles.forEach((file) => {
          body.append("file", file);
        });

        const response = await api.post<{ urls: string[] }>(
          "/api/uploads",
          body
        );

        if (
          !response?.urls ||
          response.urls.length !== pendingFiles.length
        ) {
          throw new Error(
            "Image upload failed: unexpected response from server."
          );
        }

        let uploadedIndex = 0;

        resolvedImages = images
          .map((image) =>
            image instanceof File
              ? response.urls[uploadedIndex++]
              : image
          )
          .filter((image): image is string => typeof image === "string");
      }

      // Keep uploaded URLs locally so a failed banner save can be retried
      // without uploading the same files again.
      setImages(resolvedImages);

      const imageUrl = resolvedImages[0]?.trim() || null;

      save.mutate(
        {
          ...(banner ? { id: banner.id } : {}),
          title: form.title.trim(),
          subtitle: form.subtitle.trim() || null,
          imageUrl,
          ctaLabel: form.ctaLabel.trim() || null,
          ctaView: form.ctaView || null,
          sortOrder: Number(form.sortOrder) || 0,
          active: form.active,
        },
        {
          onSuccess: () => {
            setUploadingImages(false);
            toast.success(
              banner ? "Banner updated" : "Banner created"
            );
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

      toast.error(
        error instanceof Error
          ? error.message
          : "Unable to upload banner image"
      );
    }
  }

  const busy = uploadingImages || save.isPending;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!busy) onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base">
            {banner ? "Edit Banner" : "Add Hero Banner"}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-1">
            <Label className="text-xs">Title *</Label>
            <Input
              className="h-8 text-sm"
              value={form.title}
              onChange={(e) => set("title", e.target.value)}
              placeholder="e.g. New CFMoto 450NK — Now in Pokhara"
              disabled={busy}
            />
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Subtitle</Label>
            <Input
              className="h-8 text-sm"
              value={form.subtitle}
              onChange={(e) => set("subtitle", e.target.value)}
              placeholder="Short supporting line"
              disabled={busy}
            />
          </div>

          <div className="space-y-2">
            <div>
              <Label className="text-xs">Banner image</Label>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Select an image for the homepage hero banner.
              </p>
            </div>

            <ImageManager
              images={images}
              onChange={(next) => setImages(next.slice(0, 1))}
              max={1}
              kind="motorcycle"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">CTA label</Label>
              <Input
                className="h-8 text-sm"
                value={form.ctaLabel}
                onChange={(e) => set("ctaLabel", e.target.value)}
                placeholder="e.g. View Bikes"
                disabled={busy}
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">CTA target</Label>
              <Select
                value={form.ctaView || "__none"}
                onValueChange={(v) =>
                  set("ctaView", v === "__none" ? "" : v)
                }
                disabled={busy}
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue placeholder="None" />
                </SelectTrigger>

                <SelectContent>
                  <SelectItem value="__none" className="text-xs">
                    — None —
                  </SelectItem>

                  {CTA_VIEWS.map((c) => (
                    <SelectItem
                      key={c.value}
                      value={c.value}
                      className="text-xs"
                    >
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Sort order</Label>
              <Input
                type="number"
                className="h-8 text-sm"
                value={form.sortOrder}
                onChange={(e) => set("sortOrder", e.target.value)}
                disabled={busy}
              />
            </div>

            <div className="flex items-end gap-2 pb-0.5">
              <Switch
                checked={form.active}
                onCheckedChange={(v) => set("active", v)}
                aria-label="Toggle banner active"
                disabled={busy}
              />
              <Label className="text-xs text-muted-foreground cursor-pointer">
                {form.active ? "Active" : "Inactive"}
              </Label>
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            size="sm"
            className="h-8 text-xs"
            onClick={() => onOpenChange(false)}
            disabled={busy}
          >
            Cancel
          </Button>

          <Button
            size="sm"
            className="h-8 text-xs"
            onClick={submit}
            disabled={busy}
          >
            {uploadingImages
              ? "Uploading image..."
              : save.isPending
                ? "Saving..."
                : banner
                  ? "Save changes"
                  : "Create banner"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
