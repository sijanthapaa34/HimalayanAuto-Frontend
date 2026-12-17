
"use client";

// MotoListingEditor — tabbed editor for a motorcycle's public website listing.
// Images are selected locally and uploaded only when Save is clicked.

import { useState } from "react";
import {
  Camera,
  Gauge,
  Image as ImageIcon,
  Images,
  ListTree,
  Plus,
  Sparkles,
  Tag,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { API_BASE_URL, api } from "@/lib/api";
import type {
  ColorOption,
  FeatureItem,
  GroupedSpecRow,
  SpecRow,
  WebsiteMotorcycle,
} from "@/lib/types";
import {
  parseEngineSpecs,
  parseFeatures,
  parseHighlights,
  parseImages,
  parseTechSpecs,
  useUpdateWebsiteMotorcycle,
} from "./hooks";
import { StringListEditor, Thumb } from "./shared";
import {
  ImageManager,
  type ImageValue,
} from "@/components/shared/image-manager";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

// ---------- generic row shells ----------

/** One editable {label, value} row with a remove button. */
function SpecRowItem({
  row,
  index,
  onChange,
  onRemove,
  labelWidth = "w-28 sm:w-36",
}: {
  row: SpecRow;
  index: number;
  onChange: (next: SpecRow) => void;
  onRemove: () => void;
  labelWidth?: string;
}) {
  return (
    <div className="flex items-center gap-1.5">
      <Input
        className={cn("h-8 text-xs shrink-0", labelWidth)}
        value={row.label}
        onChange={(e) =>
          onChange({ ...row, label: e.target.value })
        }
        placeholder="Label"
        aria-label={`Row ${index + 1} label`}
      />

      <Input
        className="h-8 text-xs flex-1"
        value={row.value}
        onChange={(e) =>
          onChange({ ...row, value: e.target.value })
        }
        placeholder="Value"
        aria-label={`Row ${index + 1} value`}
      />

      <RemoveButton
        onClick={onRemove}
        label={`Remove row ${index + 1}`}
      />
    </div>
  );
}

function RemoveButton({
  onClick,
  label,
}: {
  onClick: () => void;
  label: string;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="h-7 w-7 shrink-0 text-slate-400 hover:text-red-600"
      aria-label={label}
      onClick={onClick}
    >
      <Trash2 className="h-3.5 w-3.5" />
    </Button>
  );
}

function AddRowButton({
  onClick,
  label,
  disabled,
}: {
  onClick: () => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="h-7 text-xs"
      onClick={onClick}
      disabled={disabled}
    >
      <Plus className="h-3 w-3 mr-1" />
      {label}
    </Button>
  );
}

function RowsShell({
  label,
  count,
  max,
  hint,
  children,
}: {
  label: string;
  count: number;
  max: number;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label className="text-xs">{label}</Label>

        <span className="text-[11px] text-muted-foreground">
          {count}/{max}
        </span>
      </div>

      {hint && (
        <p className="text-[11px] text-muted-foreground">
          {hint}
        </p>
      )}

      {children}
    </div>
  );
}

// ---------- image upload helper ----------

/**
 * Upload pending files from multiple image sections in one request.
 *
 * Existing URLs are preserved.
 * Newly selected File objects are replaced with uploaded URLs.
 * The original ordering of every section is preserved.
 */
async function uploadPendingImages(
  imageGroups: ImageValue[][],
): Promise<string[][]> {
  const files = imageGroups.flatMap((group) =>
    group.filter(
      (image): image is File => image instanceof File,
    ),
  );

  // No new files: do not call the upload API.
  if (files.length === 0) {
    return imageGroups.map((group) =>
      group.map((image) => image as string),
    );
  }

  const formData = new FormData();

  files.forEach((file) => {
    formData.append("file", file);
  });

  // api.post unwraps the ApiResponse data, so response contains { urls }.
  const response = await api.post<{ urls: string[] }>(
    "/api/uploads",
    formData,
  );

  if (
    !response.urls ||
    response.urls.length !== files.length
  ) {
    throw new Error(
      "Image upload returned an unexpected number of URLs",
    );
  }

  const uploadedUrls = response.urls.map((url) =>
    new URL(url, `${API_BASE_URL}/`).toString(),
  );

  let fileIndex = 0;

  return imageGroups.map((group) =>
    group.map((image) => {
      if (image instanceof File) {
        return uploadedUrls[fileIndex++];
      }

      return image;
    }),
  );
}

// ---------- section editors ----------

const ENGINE_SUGGESTIONS = [
  "Displacement",
  "Engine Type",
  "Max Power",
  "Max Torque",
  "Transmission",
  "Top Speed",
  "Mileage",
  "Cooling",
  "Fuel Supply",
  "Fuel Capacity",
];

/** Engine & performance spec rows — {label, value} with quick-add chips. */
function EngineSpecsEditor({
  rows,
  onChange,
}: {
  rows: SpecRow[];
  onChange: (next: SpecRow[]) => void;
}) {
  const max = 16;

  const add = (preset?: string) =>
    onChange([
      ...rows,
      { label: preset ?? "", value: "" },
    ]);

  return (
    <RowsShell
      label="Engine & performance rows"
      count={rows.length}
      max={max}
      hint="These power the big numbers and spec grid in the Engine & Performance section of the website."
    >
      <div className="flex flex-wrap gap-1.5">
        {ENGINE_SUGGESTIONS.filter(
          (s) =>
            !rows.some(
              (r) =>
                r.label.toLowerCase() === s.toLowerCase(),
            ),
        ).map((s) => (
          <button
            key={s}
            type="button"
            disabled={rows.length >= max}
            className="rounded-full border bg-slate-50 px-2 py-0.5 text-[11px] text-slate-600 hover:border-orange-300 hover:bg-orange-50 hover:text-orange-700 disabled:opacity-40"
            onClick={() => add(s)}
          >
            + {s}
          </button>
        ))}
      </div>

      <div className="space-y-1.5">
        {rows.map((row, i) => (
          <SpecRowItem
            key={i}
            row={row}
            index={i}
            onChange={(next) =>
              onChange(
                rows.map((r, j) =>
                  j === i ? next : r,
                ),
              )
            }
            onRemove={() =>
              onChange(
                rows.filter((_, j) => j !== i),
              )
            }
          />
        ))}
      </div>

      <AddRowButton
        label="Add row"
        disabled={rows.length >= max}
        onClick={() => add()}
      />
    </RowsShell>
  );
}

/** Features & technology cards — {title, description}. */
function FeaturesEditor({
  rows,
  onChange,
}: {
  rows: FeatureItem[];
  onChange: (next: FeatureItem[]) => void;
}) {
  const max = 12;

  return (
    <RowsShell
      label="Feature cards"
      count={rows.length}
      max={max}
      hint="Each card shows a title and one-line description in the Features & Technology section."
    >
      <div className="space-y-1.5">
        {rows.map((row, i) => (
          <div
            key={i}
            className="flex items-start gap-1.5"
          >
            <div className="flex-1 space-y-1.5">
              <Input
                className="h-8 text-xs"
                value={row.title}
                onChange={(e) =>
                  onChange(
                    rows.map((r, j) =>
                      j === i
                        ? { ...r, title: e.target.value }
                        : r,
                    ),
                  )
                }
                placeholder={`Feature ${i + 1} title — e.g. Dual-channel ABS`}
                aria-label={`Feature ${i + 1} title`}
              />

              <Textarea
                className="min-h-10 text-xs"
                value={row.description}
                onChange={(e) =>
                  onChange(
                    rows.map((r, j) =>
                      j === i
                        ? {
                            ...r,
                            description: e.target.value,
                          }
                        : r,
                    ),
                  )
                }
                placeholder="One-line description shown under the title"
                aria-label={`Feature ${i + 1} description`}
              />
            </div>

            <RemoveButton
              onClick={() =>
                onChange(
                  rows.filter((_, j) => j !== i),
                )
              }
              label={`Remove feature ${i + 1}`}
            />
          </div>
        ))}
      </div>

      <AddRowButton
        label="Add feature"
        disabled={rows.length >= max}
        onClick={() =>
          onChange([
            ...rows,
            { title: "", description: "" },
          ])
        }
      />
    </RowsShell>
  );
}

/** Available colors — {name, hex, image?} with a live swatch. */
function ColorsEditor({
  rows,
  onChange,
}: {
  rows: ColorOption[];
  onChange: (next: ColorOption[]) => void;
}) {
  const max = 10;

  const update = (
    i: number,
    patch: Partial<ColorOption>,
  ) =>
    onChange(
      rows.map((r, j) =>
        j === i ? { ...r, ...patch } : r,
      ),
    );

  return (
    <RowsShell
      label="Color options"
      count={rows.length}
      max={max}
      hint="Pick the swatch colour and give it a name. An optional photo can show the bike in that colour."
    >
      <div className="space-y-1.5">
        {rows.map((row, i) => (
          <div
            key={i}
            className="flex items-center gap-1.5"
          >
            <input
              type="color"
              value={
                /^#[0-9a-fA-F]{6}$/.test(row.hex)
                  ? row.hex
                  : "#000000"
              }
              onChange={(e) =>
                update(i, { hex: e.target.value })
              }
              className="h-8 w-9 shrink-0 cursor-pointer rounded border border-slate-200 bg-white p-0.5"
              aria-label={`Color ${i + 1} swatch picker`}
            />

            <Input
              className="h-8 w-32 text-xs shrink-0"
              value={row.name}
              onChange={(e) =>
                update(i, { name: e.target.value })
              }
              placeholder="Color name"
              aria-label={`Color ${i + 1} name`}
            />

            <Input
              className="h-8 w-24 font-mono text-xs shrink-0"
              value={row.hex}
              onChange={(e) =>
                update(i, { hex: e.target.value })
              }
              placeholder="#RRGGBB"
              aria-label={`Color ${i + 1} hex value`}
            />

            <Thumb
              src={row.image}
              kind="motorcycle"
              alt={`${row.name || `Color ${i + 1}`} photo`}
              className="h-8 w-12 shrink-0"
              imgClassName="h-8 w-12"
            />

            <Input
              className="h-8 text-xs flex-1 min-w-0"
              value={row.image ?? ""}
              onChange={(e) =>
                update(i, { image: e.target.value })
              }
              placeholder="Photo URL for this color (optional)"
              aria-label={`Color ${i + 1} photo URL`}
            />

            <RemoveButton
              onClick={() =>
                onChange(
                  rows.filter((_, j) => j !== i),
                )
              }
              label={`Remove color ${i + 1}`}
            />
          </div>
        ))}
      </div>

      <AddRowButton
        label="Add color"
        disabled={rows.length >= max}
        onClick={() =>
          onChange([
            ...rows,
            { name: "", hex: "#1a1a1a" },
          ])
        }
      />
    </RowsShell>
  );
}

const SPEC_GROUP_SUGGESTIONS = [
  "Dimensions & Weight",
  "Chassis & Suspension",
  "Brakes & Tyres",
  "Electrical & Drivetrain",
  "Engine & Transmission",
];

/** Technical specification rows — {group, label, value}, grouped on the website. */
function TechSpecsEditor({
  rows,
  onChange,
}: {
  rows: GroupedSpecRow[];
  onChange: (next: GroupedSpecRow[]) => void;
}) {
  const max = 40;

  const update = (
    i: number,
    patch: Partial<GroupedSpecRow>,
  ) =>
    onChange(
      rows.map((r, j) =>
        j === i ? { ...r, ...patch } : r,
      ),
    );

  return (
    <RowsShell
      label="Specification rows"
      count={rows.length}
      max={max}
      hint="Rows are grouped under their group heading, e.g. Dimensions & Weight → Seat Height → 795 mm."
    >
      <div className="flex flex-wrap gap-1.5">
        {SPEC_GROUP_SUGGESTIONS.map((g) => (
          <span
            key={g}
            className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500"
          >
            {g}
          </span>
        ))}
      </div>

      <div className="space-y-1.5">
        {rows.map((row, i) => (
          <div
            key={i}
            className="flex items-center gap-1.5"
          >
            <Input
              className="h-8 w-36 text-xs shrink-0"
              value={row.group}
              onChange={(e) =>
                update(i, { group: e.target.value })
              }
              placeholder="Group"
              list="moto-spec-groups"
              aria-label={`Spec row ${i + 1} group`}
            />

            <Input
              className="h-8 w-36 text-xs shrink-0"
              value={row.label}
              onChange={(e) =>
                update(i, { label: e.target.value })
              }
              placeholder="Label"
              aria-label={`Spec row ${i + 1} label`}
            />

            <Input
              className="h-8 text-xs flex-1 min-w-0"
              value={row.value}
              onChange={(e) =>
                update(i, { value: e.target.value })
              }
              placeholder="Value"
              aria-label={`Spec row ${i + 1} value`}
            />

            <RemoveButton
              onClick={() =>
                onChange(
                  rows.filter((_, j) => j !== i),
                )
              }
              label={`Remove spec row ${i + 1}`}
            />
          </div>
        ))}
      </div>

      <datalist id="moto-spec-groups">
        {SPEC_GROUP_SUGGESTIONS.map((g) => (
          <option key={g} value={g} />
        ))}
      </datalist>

      <AddRowButton
        label="Add row"
        disabled={rows.length >= max}
        onClick={() =>
          onChange([
            ...rows,
            { group: "", label: "", value: "" },
          ])
        }
      />
    </RowsShell>
  );
}

// ---------- main editor dialog ----------

/** Wrapper that remounts the editor so state resets each time it opens. */
export function MotoListingEditor(props: {
  open: boolean;
  motorcycle: WebsiteMotorcycle | null;
  onOpenChange: (o: boolean) => void;
}) {
  const key = props.open
    ? `moto-listing-${props.motorcycle?.id ?? "none"}`
    : "closed";

  return (
    <MotoListingEditorInner
      key={key}
      {...props}
    />
  );
}

function MotoListingEditorInner({
  open,
  motorcycle: m,
  onOpenChange,
}: {
  open: boolean;
  motorcycle: WebsiteMotorcycle | null;
  onOpenChange: (o: boolean) => void;
}) {
  const update = useUpdateWebsiteMotorcycle();

  const [tab, setTab] = useState("hero");
  const [uploadingImages, setUploadingImages] = useState(false);

  // 1 + 2. Hero & overview
  const [heroImage, setHeroImage] = useState<ImageValue[]>(
    m?.websiteHeroImage
      ? [m.websiteHeroImage]
      : [],
  );

  const [tagline, setTagline] = useState(
    m?.websiteTagline ?? "",
  );

  const [overview, setOverview] = useState(
    m?.websiteOverview ?? "",
  );

  // 3-8. Detail page sections
  const [gallery, setGallery] = useState<ImageValue[]>(
    parseImages(m?.websiteDesignGallery),
  );

  const [engineSpecs, setEngineSpecs] = useState<SpecRow[]>(
    parseEngineSpecs(m?.websiteEngineSpecs),
  );

  const [features, setFeatures] = useState<FeatureItem[]>(
    parseFeatures(m?.websiteFeatures),
  );

  const [lifestyle, setLifestyle] = useState<ImageValue[]>(
    parseImages(m?.websiteLifestyleImages),
  );

  const [techSpecs, setTechSpecs] = useState<GroupedSpecRow[]>(
    parseTechSpecs(m?.websiteTechSpecs),
  );

  // Listing basics
  const [description, setDescription] = useState(
    m?.websiteDescription ?? "",
  );

  const [highlights, setHighlights] = useState<string[]>(
    parseHighlights(m?.websiteHighlights),
  );

  const [images, setImages] = useState<ImageValue[]>(
    parseImages(m?.websiteImages),
  );

  if (!m) return null;

  async function save() {
    if (!m || uploadingImages || update.isPending) return;

    // Client-side validation
    if (tagline.trim().length > 200)
      return toast.error(
        "Tagline must be at most 200 characters",
      );

    if (overview.trim().length > 4000)
      return toast.error(
        "Overview must be at most 4000 characters",
      );

    if (description.trim().length > 4000)
      return toast.error(
        "Description must be at most 4000 characters",
      );

    if (
      features.some(
        (f) => f.title.trim().length > 80,
      )
    )
      return toast.error(
        "Feature titles must be at most 80 characters",
      );

    if (
      features.some(
        (f) => f.description.trim().length > 300,
      )
    )
      return toast.error(
        "Feature descriptions must be at most 300 characters",
      );

    setUploadingImages(true);

    try {
      // STEP 1: Upload pending files from all image sections.
      // Existing URLs are not uploaded again.
      const [
        uploadedHero,
        uploadedGallery,
        uploadedLifestyle,
        uploadedImages,
      ] = await uploadPendingImages([
        heroImage,
        gallery,
        lifestyle,
        images,
      ]);

      // STEP 2: Replace local File objects with permanent URLs.
      // This also ensures retrying Save will not upload them again
      // if the entity update fails.
      setHeroImage(uploadedHero);
      setGallery(uploadedGallery);
      setLifestyle(uploadedLifestyle);
      setImages(uploadedImages);

      // STEP 3: Build the entity update payload.
      const payload = {
        id: m.id,

        // Hero & overview
        websiteHeroImage:
          uploadedHero[0]?.trim() || null,

        websiteTagline:
          tagline.trim() || null,

        websiteOverview:
          overview.trim() || null,

        // Design gallery
        websiteDesignGallery:
          uploadedGallery
            .map((i) => i.trim())
            .filter(Boolean),

        // Engine specifications
        websiteEngineSpecs:
          engineSpecs
            .map((r) => ({
              label: r.label.trim(),
              value: r.value.trim(),
            }))
            .filter(
              (r) => r.label && r.value,
            ),

        // Features
        websiteFeatures:
          features
            .map((f) => ({
              title: f.title.trim(),
              description: f.description.trim(),
            }))
            .filter(
              (f) => f.title && f.description,
            ),

        // Lifestyle images
        websiteLifestyleImages:
          uploadedLifestyle
            .map((i) => i.trim())
            .filter(Boolean),

        // Technical specifications
        websiteTechSpecs:
          techSpecs
            .map((r) => ({
              group: r.group.trim(),
              label: r.label.trim(),
              value: r.value.trim(),
            }))
            .filter(
              (r) =>
                r.group &&
                r.label &&
                r.value,
            ),

        // Listing basics
        websiteDescription:
          description.trim() || null,

        websiteHighlights:
          highlights
            .map((h) => h.trim())
            .filter(Boolean),

        websiteImages:
          uploadedImages
            .map((i) => i.trim())
            .filter(Boolean),
      };

      // STEP 4: Update the motorcycle entity.
      // Use mutate with callbacks to remain compatible with
      // the existing useUpdateWebsiteMotorcycle hook.
      await new Promise<void>((resolve, reject) => {
        update.mutate(payload, {
          onSuccess: () => resolve(),
          onError: (error) => reject(error),
        });
      });

      toast.success("Website content saved");
      onOpenChange(false);

    } catch (e) {
      toast.error(
        e instanceof Error
          ? e.message
          : "Failed to save website content",
      );
    } finally {
      setUploadingImages(false);
    }
  }

  const TABS = [
    {
      value: "hero",
      label: "Hero & Overview",
      icon: ImageIcon,
    },
    {
      value: "gallery",
      label: "Design Gallery",
      icon: Images,
    },
    {
      value: "engine",
      label: "Engine Specs",
      icon: Gauge,
    },
    {
      value: "features",
      label: "Features",
      icon: Sparkles,
    },
    {
      value: "lifestyle",
      label: "Lifestyle",
      icon: Camera,
    },
    {
      value: "specs",
      label: "Tech Specs",
      icon: ListTree,
    },
    {
      value: "listing",
      label: "Listing",
      icon: Tag,
    },
  ] as const;

  const saving = uploadingImages || update.isPending;

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && saving) return;
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base">
            Website Content — {m.brand} {m.model}
          </DialogTitle>
        </DialogHeader>

        <Tabs
          value={tab}
          onValueChange={setTab}
        >
          <TabsList className="flex flex-wrap h-auto justify-start gap-1 bg-slate-100 p-1">
            {TABS.map((t) => (
              <TabsTrigger
                key={t.value}
                value={t.value}
                className="h-7 text-[11px] px-2.5 gap-1 data-[state=active]:bg-white"
              >
                <t.icon className="h-3.5 w-3.5" />
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>

          {/* 1 + 2 — Cinematic hero, tagline & overview */}
          <TabsContent
            value="hero"
            className="space-y-4 pt-3"
          >
            <div className="rounded-md border border-slate-200 bg-slate-900 p-3">
              <p className="text-[10px] font-semibold uppercase tracking-widest text-orange-400">
                Cinematic hero
              </p>

              <p className="mt-1 text-[11px] text-slate-400">
                A side-profile photo on a dark/plain background works best — it blends into the website hero band like a transparent cutout.
              </p>

              <div className="mt-2">
                <ImageManager
                  images={heroImage}
                  onChange={(next) =>
                    setHeroImage(next.slice(0, 1))
                  }
                  max={1}
                  kind="motorcycle"
                  disabled={saving}
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">
                Tagline
              </Label>

              <Input
                className="h-8 text-sm"
                value={tagline}
                onChange={(e) =>
                  setTagline(e.target.value)
                }
                placeholder="e.g. Born for the streets. Built for the Himalayas."
                maxLength={200}
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">
                Overview
              </Label>

              <Textarea
                className="text-sm min-h-32"
                value={overview}
                onChange={(e) =>
                  setOverview(e.target.value)
                }
                placeholder="The full overview text shown in the Overview section of the bike's page. Line breaks are kept."
              />
            </div>
          </TabsContent>

          {/* 3 — Design & styling gallery */}
          <TabsContent
            value="gallery"
            className="space-y-3 pt-3"
          >
            <p className="text-[11px] text-muted-foreground">
              Close-up shots of the headlight, tank, exhaust, wheels — the styling details that sell the design.
            </p>

            <ImageManager
              images={gallery}
              onChange={setGallery}
              max={8}
              kind="motorcycle"
              disabled={saving}
            />
          </TabsContent>

          {/* 4 — Engine & performance */}
          <TabsContent
            value="engine"
            className="space-y-3 pt-3"
          >
            <EngineSpecsEditor
              rows={engineSpecs}
              onChange={setEngineSpecs}
            />
          </TabsContent>

          {/* 5 — Features & technology */}
          <TabsContent
            value="features"
            className="space-y-3 pt-3"
          >
            <FeaturesEditor
              rows={features}
              onChange={setFeatures}
            />
          </TabsContent>

          {/* 6 — Lifestyle photography */}
          <TabsContent
            value="lifestyle"
            className="space-y-3 pt-3"
          >
            <p className="text-[11px] text-muted-foreground">
              The bike out in the world — mountain roads, city nights, café stops. Shown as a photo collage.
            </p>

            <ImageManager
              images={lifestyle}
              onChange={setLifestyle}
              max={8}
              kind="motorcycle"
              disabled={saving}
            />
          </TabsContent>

          {/* 7 — Available colors are managed via Variant CRUD */}

          {/* 8 — Technical specifications */}
          <TabsContent
            value="specs"
            className="space-y-3 pt-3"
          >
            <TechSpecsEditor
              rows={techSpecs}
              onChange={setTechSpecs}
            />
          </TabsContent>

          {/* 9 — Listing basics */}
          <TabsContent
            value="listing"
            className="space-y-4 pt-3"
          >
            <div className="space-y-1">
              <Label className="text-xs">
                Short public description
              </Label>

              <Textarea
                className="text-sm min-h-20"
                value={description}
                onChange={(e) =>
                  setDescription(e.target.value)
                }
                placeholder="Shown on the public listing card"
              />
            </div>

            <ImageManager
              images={images}
              onChange={setImages}
              max={8}
              kind="motorcycle"
              disabled={saving}
            />

            <p className="text-[11px] text-muted-foreground">
              Pricing is managed per-variant in the Variants section of the catalog. The first image is used as the card cover.
            </p>

            <StringListEditor
              label="Highlights"
              values={highlights}
              onChange={setHighlights}
              placeholder="e.g. 450cc liquid-cooled engine"
              max={10}
            />
          </TabsContent>
        </Tabs>

        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            size="sm"
            className="h-8 text-xs"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            Cancel
          </Button>

          <Button
            size="sm"
            className="h-8 text-xs"
            onClick={save}
            disabled={saving}
          >
            {uploadingImages
              ? "Uploading images..."
              : update.isPending
                ? "Saving..."
                : "Save website content"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
