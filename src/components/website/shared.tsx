"use client";

// Small shared UI atoms used across the Website Management views.

import { useState } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import type { WebsiteSection } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ImagePlaceholder } from "@/components/shared/image-placeholder";
import { useSaveSection, type WebsiteSectionPage } from "./hooks";
import { ImageManager, type ImageValue } from "@/components/shared/image-manager";
import { api } from "@/lib/api";
import { resolveImageUrl } from "@/lib/image-url";

/** Public listing status badge — PUBLISHED (green) / UNPUBLISHED (gray). */
export function WebsiteStatusBadge({
  value,
  className,
}: {
  value: string | null | undefined;
  className?: string;
}) {
  if (!value) return <span className="text-xs text-muted-foreground">—</span>;
  const published = value === "PUBLISHED";
  return (
    <Badge
      variant="outline"
      className={cn(
        "text-[11px] font-medium px-1.5 py-0 whitespace-nowrap",
        published
          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
          : "bg-slate-100 text-slate-500 border-slate-200",
        className
      )}
    >
      {published ? "Published" : "Unpublished"}
    </Badge>
  );
}

/** Published/Draft chip for content sections. */
export function PublishBadge({ published }: { published: boolean }) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "text-[10px] font-medium px-1.5 py-0 whitespace-nowrap",
        published
          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
          : "bg-slate-100 text-slate-500 border-slate-200"
      )}
    >
      {published ? "Published" : "Draft"}
    </Badge>
  );
}

/** Image with graceful fallback to a neutral placeholder (also for broken URLs). */
export function Thumb({
  src,
  kind = "product",
  alt,
  className = "h-10 w-16 shrink-0",
  imgClassName = "h-10 w-16",
}: {
  src?: string | null;
  kind?: "motorcycle" | "product" | "accessory" | "part";
  alt: string;
  className?: string;
  imgClassName?: string;
}) {
  const [broken, setBroken] = useState(false);
  if (!src || broken) {
    return <ImagePlaceholder kind={kind} className={className} />;
  }
  return (
    <img
      src={resolveImageUrl(src)}
      alt={alt}
      onError={() => setBroken(true)}
      className={cn("rounded object-cover border border-slate-200 bg-slate-50 shrink-0", imgClassName)}
    />
  );
}

/** Dynamic list of string inputs with add/remove — highlights & image URLs editors. */
export function StringListEditor({
  label,
  values,
  onChange,
  placeholder,
  max = 10,
  withPreview = false,
}: {
  label: string;
  values: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  max?: number;
  withPreview?: boolean;
}) {
  const update = (i: number, v: string) => onChange(values.map((x, j) => (j === i ? v : x)));
  const remove = (i: number) => onChange(values.filter((_, j) => j !== i));
  const add = () => onChange([...values, ""]);
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <Label className="text-xs">{label}</Label>
        <span className="text-[11px] text-muted-foreground">
          {values.length}/{max}
        </span>
      </div>
      {values.length === 0 && <p className="text-[11px] text-muted-foreground">None added yet.</p>}
      <div className="space-y-1.5">
        {values.map((v, i) => (
          <div key={i} className="flex items-center gap-1.5">
            {withPreview && (
              <Thumb src={v} alt={`Preview ${i + 1}`} className="h-8 w-12" imgClassName="h-8 w-12" />
            )}
            <Input
              className="h-8 text-xs flex-1"
              value={v}
              onChange={(e) => update(i, e.target.value)}
              placeholder={placeholder}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 shrink-0 text-slate-400 hover:text-red-600"
              aria-label={`Remove ${label} item ${i + 1}`}
              onClick={() => remove(i)}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        ))}
      </div>
      {values.length < max && (
        <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={add}>
          <Plus className="h-3 w-3 mr-1" /> Add
        </Button>
      )}
    </div>
  );
}

/** Skeleton placeholder table for loading states. */
export function TableSkeleton({ rows = 6, cols = 6 }: { rows?: number; cols?: number }) {
  return (
    <div className="rounded-md border bg-white overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow className="bg-slate-50/80 hover:bg-slate-50">
            {Array.from({ length: cols }).map((_, i) => (
              <TableHead key={i} className="h-9">
                <Skeleton className="h-3 w-14" />
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {Array.from({ length: rows }).map((_, r) => (
            <TableRow key={r}>
              {Array.from({ length: cols }).map((_, c) => (
                <TableCell key={c} className="py-2.5">
                  <Skeleton className={cn("h-4", c === 0 ? "w-10" : "w-full max-w-[110px]")} />
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/** Centered spinner used as a page-level loading state. */
export function CenterSpinner({ label }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-14 text-muted-foreground">
      <Loader2 className="h-5 w-5 animate-spin" />
      {label && <p className="text-xs">{label}</p>}
    </div>
  );
}

/** Stacked skeleton rows for in-card loading states. */
export function SkeletonRows({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="h-9 w-14 shrink-0" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-3 w-1/3" />
            <Skeleton className="h-3 w-1/4" />
          </div>
          <Skeleton className="h-4 w-8 shrink-0" />
        </div>
      ))}
    </div>
  );
}

/** Views a CTA can scroll to on the public homepage. */
export const CTA_VIEWS = [
  { value: "motorcycles", label: "Featured Motorcycles" },
  { value: "accessories", label: "Accessories & Parts" },
  { value: "services", label: "Services / Promotions" },
  { value: "contact", label: "Contact" },
] as const;

/**
 * Create/edit dialog for website sections.
 * Used by Homepage & Banners (HOME promos) and Pages & Settings (ABOUT/SERVICES/CONTACT).
 * Pass `section = null` with a `page` to create a new section (key field shown).
 */
export function SectionEditorDialog(props: {
  open: boolean;
  section: WebsiteSection | null;
  page?: WebsiteSectionPage;
  onOpenChange: (o: boolean) => void;
}) {
  const key = props.open ? `section-${props.section?.id ?? `new-${props.page ?? ""}`}` : "closed";
  return <SectionEditorDialogInner key={key} {...props} />;
}


function SectionEditorDialogInner({
  open,
  section,
  page,
  onOpenChange,
}: {
  open: boolean;
  section: WebsiteSection | null;
  page?: WebsiteSectionPage;
  onOpenChange: (o: boolean) => void;
}) {
  const save = useSaveSection();

  const [form, setForm] = useState({
    key: section?.key ?? "",
    title: section?.title ?? "",
    body: section?.body ?? "",
    ctaLabel: section?.ctaLabel ?? "",
    ctaView: section?.ctaView ?? "",
    sortOrder: String(section?.sortOrder ?? 0),
    published: section?.published ?? true,
  });

  // One image per website section.
  const [sectionImage, setSectionImage] = useState<ImageValue[]>(
    section?.imageUrl ? [section.imageUrl] : []
  );
  const [uploadingImage, setUploadingImage] = useState(false);

  const set = (k: keyof typeof form, v: string | boolean) =>
    setForm((f) => ({ ...f, [k]: v }));

  async function submit() {
    if (uploadingImage || save.isPending) return;

    if (!form.title.trim()) {
      toast.error("Title is required");
      return;
    }

    if (!section && !form.key.trim()) {
      toast.error("Section key is required");
      return;
    }

    setUploadingImage(true);

    try {
      // Keep File objects local until Save. Upload only the newly selected file(s).
      const pendingFiles = sectionImage.filter((image): image is File => image instanceof File);
      let resolvedImages = sectionImage.filter((image): image is string => typeof image === "string");

      if (pendingFiles.length > 0) {
        const body = new FormData();
        pendingFiles.forEach((file) => body.append("file", file));

        const response = await api.post<{ urls: string[] }>("/api/uploads", body);
        if (!response?.urls || response.urls.length !== pendingFiles.length) {
          throw new Error("Image upload failed: the server returned an unexpected response.");
        }

        let uploadedIndex = 0;
        resolvedImages = sectionImage.map((image) =>
          image instanceof File ? response.urls[uploadedIndex++] : image
        ).filter((image): image is string => typeof image === "string");
      }

      // Store the returned /uploads/... paths so a failed section save can be retried
      // without uploading the same image again.
      setSectionImage(resolvedImages);
      const imageUrl = resolvedImages[0]?.trim() || null;

      save.mutate(
        section
          ? {
              id: section.id,
              title: form.title.trim(),
              body: form.body.trim() || null,
              imageUrl,
              ctaLabel: form.ctaLabel.trim() || null,
              ctaView: form.ctaView || null,
              sortOrder: Number(form.sortOrder) || 0,
              published: form.published,
            }
          : {
              key: form.key.trim(),
              page,
              title: form.title.trim(),
              body: form.body.trim() || null,
              imageUrl,
              ctaLabel: form.ctaLabel.trim() || null,
              ctaView: form.ctaView || null,
              sortOrder: Number(form.sortOrder) || 0,
              published: form.published,
            },
        {
          onSuccess: () => {
            setUploadingImage(false);
            toast.success(section ? "Section updated" : "Section created");
            onOpenChange(false);
          },
          onError: (e) => {
            setUploadingImage(false);
            toast.error(e.message);
          },
        }
      );
    } catch (error) {
      setUploadingImage(false);
      toast.error(error instanceof Error ? error.message : "Unable to upload section image");
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => {
      if (!uploadingImage && !save.isPending) onOpenChange(next);
    }}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base">
            {section
              ? "Edit Section"
              : `Add Section${page ? ` — ${page}` : ""}`}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-3">
          {!section && (
            <div className="space-y-1">
              <Label className="text-xs">Section key *</Label>
              <Input
                className="h-8 text-sm font-mono"
                value={form.key}
                onChange={(e) => set("key", e.target.value)}
                placeholder="e.g. our_story, our_commitment"
              />
              <p className="text-[11px] text-muted-foreground">
                Unique identifier — the website template looks up sections by key.
              </p>
            </div>
          )}

          <div className="space-y-1">
            <Label className="text-xs">Title *</Label>
            <Input
              className="h-8 text-sm"
              value={form.title}
              onChange={(e) => set("title", e.target.value)}
              placeholder="Section headline"
            />
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Body</Label>
            <Textarea
              className="text-sm min-h-24"
              value={form.body}
              onChange={(e) => set("body", e.target.value)}
              placeholder="Section text — line breaks are kept on the website"
            />
          </div>

          {/* Section image */}
          <div className="space-y-2">
            <div>
              <Label className="text-xs">Section image</Label>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Upload an image to accompany this section. Recommended for
                About Us editorial sections.
              </p>
            </div>

            <ImageManager
              images={sectionImage}
              onChange={(next) => setSectionImage(next.slice(0, 1))}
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
                placeholder="e.g. Explore motorcycles"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">CTA target</Label>
              <Select
                value={form.ctaView || "__none"}
                onValueChange={(v) =>
                  set("ctaView", v === "__none" ? "" : v)
                }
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
              />
            </div>

            <div className="flex items-end gap-2 pb-0.5">
              <Switch
                checked={form.published}
                onCheckedChange={(v) => set("published", v)}
                aria-label="Toggle section published"
              />
              <Label className="text-xs text-muted-foreground cursor-pointer">
                {form.published ? "Published" : "Draft"}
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
            disabled={save.isPending || uploadingImage}
          >
            Cancel
          </Button>

          <Button
            size="sm"
            className="h-8 text-xs"
            onClick={submit}
            disabled={save.isPending || uploadingImage}
          >
            {uploadingImage
              ? "Uploading image..."
              : save.isPending
              ? "Saving..."
              : section
                ? "Save changes"
                : "Create section"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
