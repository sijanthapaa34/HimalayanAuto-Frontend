
"use client";

// ImageManager — select, preview, reorder and remove website listing photos.
// Newly selected files remain local until the parent component saves the entity.

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ImagePlus,
  Link2,
  Star,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ImagePlaceholder } from "@/components/shared/image-placeholder";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { resolveImageUrl } from "@/lib/image-url";

// Existing images are strings. Newly selected images are File objects.
export type ImageValue = string | File;

export function ImageManager({
  images,
  onChange,
  max = 8,
  kind = "product",
  disabled = false,
}: {
  images: ImageValue[];
  onChange: (next: ImageValue[]) => void;
  max?: number;
  kind?: "motorcycle" | "product" | "accessory" | "part";
  disabled?: boolean;
}) {
  const fileRef = useRef<HTMLInputElement>(null);

  const [urlValue, setUrlValue] = useState("");
  const [popoverOpen, setPopoverOpen] = useState(false);

  const full = images.length >= max;

  // Generate temporary browser URLs for newly selected files.
  // Existing server URLs are used directly.
  const previews = useMemo(
    () =>
      images.map((image) =>
        typeof image === "string"
          ? image
          : URL.createObjectURL(image),
      ),
    [images],
  );

  // Release temporary URLs when images change or the component unmounts.
  useEffect(() => {
    return () => {
      previews.forEach((src, index) => {
        if (images[index] instanceof File) {
          URL.revokeObjectURL(src);
        }
      });
    };
  }, [previews, images]);

  function selectFiles(files: FileList | null) {
    if (!files || files.length === 0) return;

    const room = max - images.length;

    if (room <= 0) {
      toast.error(`Maximum of ${max} images`);
      return;
    }

    const picked = Array.from(files).slice(0, room);

    onChange([...images, ...picked]);

    if (files.length > room) {
      toast.error(`Only ${room} additional images can be added`);
    }

    setPopoverOpen(false);

    if (fileRef.current) {
      fileRef.current.value = "";
    }
  }

  function addUrl() {
    const u = urlValue.trim();

    if (!u) return;

    if (full) {
      toast.error(`Maximum of ${max} images`);
      return;
    }

    try {
      const parsed = new URL(u);

      if (!["http:", "https:"].includes(parsed.protocol)) {
        toast.error("Please enter a valid HTTP or HTTPS image URL");
        return;
      }
    } catch {
      toast.error("Please enter a valid image URL");
      return;
    }

    onChange([...images, u]);

    setUrlValue("");
    setPopoverOpen(false);
  }

  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;

    if (j < 0 || j >= images.length) return;

    const next = [...images];

    [next[i], next[j]] = [next[j], next[i]];

    onChange(next);
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <Label className="text-xs">Photos</Label>

        <span className="text-[11px] text-muted-foreground">
          {images.length}/{max} · first photo is the cover
        </span>
      </div>

      {images.length === 0 ? (
        <ImagePlaceholder
          kind={kind}
          className="h-20 w-full"
          label="No photos yet"
        />
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
          {images.map((image, i) => (
            <div
              key={`${typeof image === "string" ? image : `${image.name}-${image.lastModified}`}-${i}`}
              className="group relative overflow-hidden rounded-md border border-slate-200 bg-slate-50"
            >
              <img
                src={resolveImageUrl(previews[i])}
                alt={`Photo ${i + 1}`}
                className="h-16 w-full object-cover"
                onError={(e) => {
                  e.currentTarget.style.opacity = "0.25";
                }}
              />

              {i === 0 && (
                <span className="absolute top-1 left-1 flex items-center gap-0.5 rounded bg-amber-500 px-1 py-0.5 text-[9px] font-semibold text-white">
                  <Star className="h-2.5 w-2.5 fill-white" />
                  Cover
                </span>
              )}

              <div className="absolute inset-0 hidden items-center justify-center gap-1 bg-black/45 group-hover:flex">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 text-white hover:bg-white/20 hover:text-white disabled:opacity-30"
                  aria-label={`Move photo ${i + 1} earlier`}
                  disabled={i === 0 || disabled}
                  onClick={() => move(i, -1)}
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 text-red-300 hover:bg-red-500/40 hover:text-white"
                  aria-label={`Remove photo ${i + 1}`}
                  disabled={disabled}
                  onClick={() =>
                    onChange(images.filter((_, j) => j !== i))
                  }
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 text-white hover:bg-white/20 hover:text-white disabled:opacity-30"
                  aria-label={`Move photo ${i + 1} later`}
                  disabled={i === images.length - 1 || disabled}
                  onClick={() => move(i, 1)}
                >
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 text-xs"
            disabled={disabled || full}
          >
            <ImagePlus className="h-3 w-3 mr-1" />
            Add photos
          </Button>
        </PopoverTrigger>

        <PopoverContent className="w-72 p-3" align="start">
          <div className="space-y-2.5">
            <div>
              <Label className="text-xs">
                Select from device
              </Label>

              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                multiple
                className="hidden"
                onChange={(e) => selectFiles(e.target.files)}
              />

              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-1.5 h-7 w-full text-xs"
                disabled={disabled || full}
                onClick={() => fileRef.current?.click()}
              >
                <ImagePlus className="h-3 w-3 mr-1" />
                Choose image files
              </Button>

              <p className="mt-1 text-[10px] text-muted-foreground">
                JPG, PNG, WEBP or GIF · up to 5 MB each
              </p>
            </div>

            <div className="border-t pt-2.5">
              <Label className="text-xs">
                Or paste an image URL
              </Label>

              <div className="mt-1.5 flex gap-1.5">
                <Input
                  className="h-7 text-xs"
                  value={urlValue}
                  onChange={(e) => setUrlValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addUrl();
                    }
                  }}
                  placeholder="https://..."
                  disabled={disabled || full}
                />

                <Button
                  type="button"
                  size="sm"
                  className="h-7 px-2.5 text-xs"
                  onClick={addUrl}
                  disabled={disabled || full || !urlValue.trim()}
                >
                  <Link2 className="h-3 w-3" />
                </Button>
              </div>
            </div>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}

/** Live "what the customer sees" price line for motorcycle listings. */
export function WebsitePricePreview({
  sellingPrice,
  override,
  discountPercent,
  className,
}: {
  sellingPrice: number;
  override?: number | null;
  discountPercent?: number;
  className?: string;
}) {
  const base = override ?? sellingPrice;
  const pct = Math.min(100, Math.max(0, discountPercent ?? 0));
  const final = Math.round(base * (1 - pct / 100));

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border bg-slate-50 px-3 py-2 text-xs",
        className,
      )}
    >
      <span className="text-muted-foreground">
        Shown on website:
      </span>

      {pct > 0 && (
        <span className="text-slate-400 line-through">
          {`Rs. ${base.toLocaleString()}`}
        </span>
      )}

      <span
        className={cn(
          "font-bold",
          pct > 0 ? "text-orange-600" : "text-slate-900",
        )}
      >
        {`Rs. ${final.toLocaleString()}`}
      </span>

      {pct > 0 && (
        <span className="rounded bg-orange-100 px-1.5 py-0.5 text-[10px] font-semibold text-orange-700">
          {pct}% OFF
        </span>
      )}
    </div>
  );
}
