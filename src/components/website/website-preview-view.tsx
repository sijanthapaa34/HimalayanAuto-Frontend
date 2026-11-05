"use client";

// Preview Website (ADMIN) — simulated public homepage built from currently published content only.

import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Globe2,
  Mail,
  MapPin,
  Monitor,
  PauseCircle,
  Phone,
  RefreshCw,
  Smartphone,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { api } from "@/lib/api";
import { formatNPR, productFinalPrice } from "@/lib/format";
import { parseHighlights, parseImages, publicBasePrice, publicDiscountPercent, publicPrice, useRefreshWebsite, useSections, useWebsiteMotorcycles, useWebsiteProducts, useWebsiteSettings, useBanners } from "./hooks";
import { CenterSpinner, Thumb } from "./shared";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";

type Device = "desktop" | "mobile";

interface RideForm {
  name: string;
  phone: string;
  email: string;
  message: string;
  motorcycleId: string;
}

const EMPTY_RIDE_FORM: RideForm = { name: "", phone: "", email: "", message: "", motorcycleId: "" };

export function WebsitePreviewView() {
  const [device, setDevice] = useState<Device>("desktop");
  const [bannerIdx, setBannerIdx] = useState(0);
  const [form, setForm] = useState<RideForm>(EMPTY_RIDE_FORM);
  const [sending, setSending] = useState(false);

  const settingsQ = useWebsiteSettings();
  const bannersQ = useBanners();
  const homeQ = useSections("HOME");
  const aboutQ = useSections("ABOUT");
  const bikesQ = useWebsiteMotorcycles({ status: "PUBLISHED" });
  const productsQ = useWebsiteProducts({ visible: true });
  const refresh = useRefreshWebsite();

  const settings = settingsQ.data?.settings;
  const siteTitle = settings?.siteTitle ?? "CF Motor";

  // Only published / visible content reaches this preview.
  const banners = useMemo(
    () => [...(bannersQ.data?.items ?? [])].filter((b) => b.active).sort((a, b) => a.sortOrder - b.sortOrder),
    [bannersQ.data]
  );
  const homeSections = useMemo(
    () =>
      [...(homeQ.data?.items ?? [])]
        .filter((s) => s.published)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [homeQ.data]
  );
  const aboutIntro = useMemo(
    () => (aboutQ.data?.items ?? []).find((s) => s.key === "about_intro" && s.published),
    [aboutQ.data]
  );
  const featuredBikes = useMemo(
    () => (bikesQ.data?.items ?? []).filter((m) => m.websiteFeatured),
    [bikesQ.data]
  );
  const featuredProducts = useMemo(
    () => (productsQ.data?.items ?? []).filter((p) => p.websiteFeatured),
    [productsQ.data]
  );

  // Simple auto-rotation of hero banners every 5s.
  useEffect(() => {
    if (banners.length <= 1) return;
    const t = setInterval(() => setBannerIdx((i) => (i + 1) % banners.length), 5000);
    return () => clearInterval(t);
  }, [banners.length]);

  const banner = banners.length > 0 ? banners[Math.min(bannerIdx, banners.length - 1)] : null;

  function scrollToId(id?: string | null) {
    if (!id) return;
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function bookRide(motorcycleId: string) {
    setForm((f) => ({ ...f, motorcycleId }));
    document.getElementById("test-ride-form")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  async function submitRide() {
    if (!form.name.trim() || !form.phone.trim()) {
      toast.error("Name and phone are required");
      return;
    }
    setSending(true);
    try {
      const res = await api.post<{ ok: boolean; number: string }>("/api/website/public-inquiry", {
        type: "TEST_RIDE",
        name: form.name.trim(),
        phone: form.phone.trim(),
        email: form.email.trim() || undefined,
        message: form.message.trim() || undefined,
        motorcycleId: form.motorcycleId || undefined,
      });
      toast.success(`Request ${res.number} sent!`);
      setForm(EMPTY_RIDE_FORM);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to send request");
    } finally {
      setSending(false);
    }
  }

  const set = (k: keyof RideForm, v: string) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <div>
      <PageHeader
        title="Preview Website"
        description="How the public homepage appears to visitors with currently published content."
        actions={
          <>
            <div className="flex items-center rounded-md border bg-white p-0.5">
              <Button
                variant={device === "desktop" ? "default" : "ghost"}
                size="sm"
                className="h-7 text-xs"
                aria-label="Desktop width preview"
                onClick={() => setDevice("desktop")}
              >
                <Monitor className="h-3.5 w-3.5 mr-1" /> Desktop
              </Button>
              <Button
                variant={device === "mobile" ? "default" : "ghost"}
                size="sm"
                className="h-7 text-xs"
                aria-label="Mobile width preview"
                onClick={() => setDevice("mobile")}
              >
                <Smartphone className="h-3.5 w-3.5 mr-1" /> Mobile
              </Button>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              onClick={() => {
                refresh();
                toast.success("Preview refreshed");
              }}
            >
              <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> Refresh
            </Button>
          </>
        }
      />

      {/* Browser frame */}
      <div className="relative rounded-lg border bg-slate-100 p-3 sm:p-4">
        <div className="pointer-events-none absolute right-6 top-6 z-10 rotate-6 rounded border-2 border-orange-300 bg-orange-100/80 px-3 py-0.5 text-[10px] font-bold tracking-widest text-orange-600">
          PREVIEW
        </div>
        <div className="overflow-hidden rounded-lg border bg-white shadow-sm">
          {/* Fake browser chrome */}
          <div className="flex items-center gap-1.5 border-b bg-slate-50 px-3 py-2">
            <span className="h-2.5 w-2.5 rounded-full bg-red-400" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
            <div className="mx-3 flex-1 truncate rounded border bg-white px-2 py-0.5 text-center text-[10px] text-muted-foreground">
              cfmotor.com.np
            </div>
            <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-orange-200 bg-orange-50 text-orange-700">
              <Globe2 className="h-3 w-3 mr-1" />
              Preview
            </Badge>
          </div>

          {/* Page body */}
          <div className="max-h-[75vh] overflow-y-auto bg-slate-50/60 p-3 sm:p-6">
            <div className={cn("mx-auto w-full space-y-6 transition-all", device === "desktop" ? "max-w-5xl" : "max-w-sm")}>
              {settingsQ.isLoading ? (
                <CenterSpinner label="Loading preview..." />
              ) : settings && !settings.sitePublished ? (
                /* Paused notice */
                <div className="flex flex-col items-center justify-center gap-3 rounded-lg border bg-white py-16 text-center">
                  <div className="rounded-full bg-slate-100 p-3">
                    <PauseCircle className="h-6 w-6 text-slate-400" />
                  </div>
                  <h2 className="text-base font-semibold text-slate-800">Website is currently paused</h2>
                  <p className="max-w-sm text-xs text-muted-foreground">
                    The public website shows a temporary notice to visitors. Turn it back on from Pages &amp; Settings.
                  </p>
                </div>
              ) : (
                <>
                  {/* Hero */}
                  <section className="relative overflow-hidden rounded-lg border bg-slate-900 text-white">
                    {banner?.imageUrl && (
                      <img
                        src={banner.imageUrl}
                        alt={banner.title}
                        className="absolute inset-0 h-full w-full object-cover opacity-40"
                      />
                    )}
                    <div className="relative space-y-3 px-6 py-10 sm:px-10 sm:py-14">
                      <p className="text-[11px] font-semibold uppercase tracking-widest text-orange-400">
                        {siteTitle}
                      </p>
                      <h2 className="max-w-xl text-2xl font-bold sm:text-3xl">
                        {banner?.title ?? settings?.tagline ?? "Ride home on a CFMoto"}
                      </h2>
                      {(banner?.subtitle || (!banner && settings?.tagline)) && (
                        <p className="max-w-md text-sm text-slate-200">
                          {banner?.subtitle ?? settings?.tagline}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-2 pt-1">
                        {(banner?.ctaLabel || !banner) && (
                          <Button
                            size="sm"
                            className="h-8 text-xs bg-orange-600 hover:bg-orange-700"
                            onClick={() => scrollToId(banner?.ctaView ?? "motorcycles")}
                          >
                            {banner?.ctaLabel ?? "View Bikes"}
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 border-white/30 bg-white/10 text-xs text-white hover:bg-white/20 hover:text-white"
                          onClick={() => scrollToId("contact")}
                        >
                          Contact Us
                        </Button>
                      </div>
                    </div>
                    {banners.length > 1 && (
                      <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5">
                        {banners.map((b, i) => (
                          <button
                            key={b.id}
                            aria-label={`Show banner ${i + 1}: ${b.title}`}
                            onClick={() => setBannerIdx(i)}
                            className={cn(
                              "h-1.5 rounded-full transition-all",
                              i === Math.min(bannerIdx, banners.length - 1) ? "w-4 bg-orange-500" : "w-1.5 bg-white/50"
                            )}
                          />
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Featured motorcycles */}
                  <section id="motorcycles" className="space-y-3">
                    <div>
                      <h3 className="text-base font-semibold text-slate-900">Featured Motorcycles</h3>
                      <p className="text-xs text-muted-foreground">Hand-picked units available now at {siteTitle}.</p>
                    </div>
                    {featuredBikes.length === 0 ? (
                      <p className="rounded-lg border bg-white p-4 text-xs text-muted-foreground">
                        No featured motorcycles yet.
                      </p>
                    ) : (
                      <div className={cn("grid gap-3", device === "mobile" ? "grid-cols-1" : "sm:grid-cols-2 lg:grid-cols-3")}>
                        {featuredBikes.map((m) => {
                          const imgs = parseImages(m.websiteImages);
                          const highlights = parseHighlights(m.websiteHighlights);
                          return (
                            <div key={m.id} className="overflow-hidden rounded-lg border bg-white">
                              <Thumb
                                src={imgs[0]}
                                kind="motorcycle"
                                alt={`${m.brand} ${m.model}`}
                                className="h-36 w-full rounded-none border-0 border-b"
                                imgClassName="h-36 w-full rounded-none border-0 border-b"
                              />
                              <div className="space-y-2 p-3">
                                <div>
                                  <p className="truncate text-sm font-semibold text-slate-900">
                                    {m.brand} {m.model} {m.variant}
                                  </p>
                                  <p className="text-[11px] text-muted-foreground">
                                    {m.year} · {m.color}
                                  </p>
                                </div>
                                {highlights.length > 0 && (
                                  <ul className="space-y-1">
                                    {highlights.slice(0, 3).map((h, i) => (
                                      <li key={i} className="flex items-start gap-1.5 text-xs text-slate-700">
                                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                                        <span>{h}</span>
                                      </li>
                                    ))}
                                  </ul>
                                )}
                                <div className="flex items-center justify-between border-t pt-2">
                                  <div>
                                    {publicDiscountPercent(m) > 0 && (
                                      <p className="text-[11px] text-slate-400 line-through">{formatNPR(publicBasePrice(m))}</p>
                                    )}
                                    <span className="text-sm font-bold text-orange-600">{formatNPR(publicPrice(m))}</span>
                                    {publicDiscountPercent(m) > 0 && (
                                      <span className="ml-1.5 rounded bg-orange-100 px-1 py-0.5 text-[10px] font-semibold text-orange-700">
                                        {publicDiscountPercent(m)}% OFF
                                      </span>
                                    )}
                                  </div>
                                  <Button size="sm" className="h-7 text-xs" onClick={() => bookRide(m.id)}>
                                    Book Test Ride
                                  </Button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>

                  {/* Promotional sections (HOME) */}
                  {homeSections.length > 0 && (
                    <section id="services" className={cn("grid gap-3", device === "mobile" ? "grid-cols-1" : "sm:grid-cols-2")}>
                      {homeSections.map((s) => (
                        <div key={s.id} className="space-y-1.5 rounded-lg border bg-white p-4">
                          <h3 className="text-sm font-semibold text-slate-900">{s.title}</h3>
                          {s.body && <p className="text-xs text-slate-600 whitespace-pre-line">{s.body}</p>}
                          {s.ctaLabel && (
                            <button
                              className="pt-1 text-xs font-medium text-orange-600 hover:underline"
                              onClick={() => scrollToId(s.ctaView)}
                            >
                              {s.ctaLabel} →
                            </button>
                          )}
                        </div>
                      ))}
                    </section>
                  )}

                  {/* Featured products */}
                  <section id="accessories" className="space-y-3">
                    <div>
                      <h3 className="text-base font-semibold text-slate-900">Accessories &amp; Parts</h3>
                      <p className="text-xs text-muted-foreground">Genuine parts and riding gear from the shop.</p>
                    </div>
                    {featuredProducts.length === 0 ? (
                      <p className="rounded-lg border bg-white p-4 text-xs text-muted-foreground">
                        No featured products yet.
                      </p>
                    ) : (
                      <div className={cn("grid gap-3", device === "mobile" ? "grid-cols-1" : "sm:grid-cols-3 lg:grid-cols-4")}>
                        {featuredProducts.map((p) => (
                          <div key={p.id} className="overflow-hidden rounded-lg border bg-white">
                            <Thumb
                              src={parseImages(p.websiteImages)[0]}
                              kind={p.category === "PART" ? "part" : "accessory"}
                              alt={p.name}
                              className="h-28 w-full rounded-none border-0 border-b"
                              imgClassName="h-28 w-full rounded-none border-0 border-b"
                            />
                            <div className="space-y-1 p-2.5">
                              <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                                {p.category === "PART" ? "Spare Part" : "Accessory"}
                              </p>
                              <p className="truncate text-sm font-semibold text-slate-900">{p.name}</p>
                              <div className="flex items-center justify-between">
                                <span className="text-sm font-bold text-orange-600">
                                  {formatNPR(p.websitePrice ?? productFinalPrice(p))}
                                </span>
                                <span className={cn("text-[11px]", p.stock > 0 ? "text-emerald-600" : "text-red-600")}>
                                  {p.stock > 0 ? "In stock" : "Out of stock"}
                                </span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* About snippet */}
                  {aboutIntro && (
                    <section className="rounded-lg border bg-white p-4 sm:p-5">
                      <p className="text-[10px] font-semibold uppercase tracking-widest text-orange-600">About us</p>
                      <h3 className="mt-1 text-base font-semibold text-slate-900">{aboutIntro.title}</h3>
                      {aboutIntro.body && (
                        <p className="mt-2 text-xs text-slate-600 whitespace-pre-line">{aboutIntro.body}</p>
                      )}
                      {aboutIntro.ctaLabel && (
                        <Button variant="outline" size="sm" className="mt-3 h-7 text-xs" onClick={() => scrollToId(aboutIntro.ctaView)}>
                          {aboutIntro.ctaLabel}
                        </Button>
                      )}
                    </section>
                  )}

                  {/* Test ride form */}
                  <section id="test-ride-form" className="space-y-3 rounded-lg border bg-white p-4 sm:p-5">
                    <div>
                      <h3 className="text-base font-semibold text-slate-900">Request a Test Ride</h3>
                      <p className="text-xs text-muted-foreground">Fill in your details and our team will call you back.</p>
                    </div>
                    <div className={cn("grid gap-3", device === "mobile" ? "grid-cols-1" : "sm:grid-cols-2")}>
                      <div className="space-y-1">
                        <Label className="text-xs">Name *</Label>
                        <Input className="h-8 text-sm" value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="Your full name" />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Phone *</Label>
                        <Input className="h-8 text-sm" value={form.phone} onChange={(e) => set("phone", e.target.value)} placeholder="98XXXXXXXX" />
                      </div>
                      <div className={cn("space-y-1", device === "desktop" && "sm:col-span-2")}>
                        <Label className="text-xs">Email (optional)</Label>
                        <Input className="h-8 text-sm" value={form.email} onChange={(e) => set("email", e.target.value)} placeholder="you@example.com" />
                      </div>
                      <div className={cn("space-y-1", device === "desktop" && "sm:col-span-2")}>
                        <Label className="text-xs">Motorcycle</Label>
                        <Select value={form.motorcycleId || "__none"} onValueChange={(v) => set("motorcycleId", v === "__none" ? "" : v)}>
                          <SelectTrigger className="h-8 text-xs" aria-label="Choose a motorcycle">
                            <SelectValue placeholder="Choose a bike" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="__none" className="text-xs">— Any bike —</SelectItem>
                            {(bikesQ.data?.items ?? []).map((b) => (
                              <SelectItem key={b.id} value={b.id} className="text-xs">
                                {b.brand} {b.model} {b.year}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className={cn("space-y-1", device === "desktop" && "sm:col-span-2")}>
                        <Label className="text-xs">Message (optional)</Label>
                        <Textarea
                          className="min-h-16 text-sm"
                          value={form.message}
                          onChange={(e) => set("message", e.target.value)}
                          placeholder="Preferred date / time, questions..."
                        />
                      </div>
                    </div>
                    <Button size="sm" className="h-8 text-xs" onClick={submitRide} disabled={sending}>
                      {sending ? "Sending..." : "Send request"}
                    </Button>
                  </section>

                  {/* Contact footer */}
                  <footer id="contact" className="space-y-2 rounded-lg bg-slate-900 p-5 text-slate-300">
                    <p className="text-sm font-bold text-white">{siteTitle}</p>
                    {settings?.tagline && <p className="text-xs text-slate-400">{settings.tagline}</p>}
                    <div className={cn("grid gap-2 pt-2 text-xs", device === "mobile" ? "grid-cols-1" : "sm:grid-cols-3")}>
                      {settings?.phone && (
                        <p className="flex items-center gap-1.5">
                          <Phone className="h-3.5 w-3.5 shrink-0 text-orange-500" /> {settings.phone}
                        </p>
                      )}
                      {settings?.email && (
                        <p className="flex items-center gap-1.5">
                          <Mail className="h-3.5 w-3.5 shrink-0 text-orange-500" /> {settings.email}
                        </p>
                      )}
                      {settings?.address && (
                        <p className="flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-orange-500" /> {settings.address}
                        </p>
                      )}
                    </div>
                    {(settings?.facebook || settings?.instagram) && (
                      <div className="flex gap-3 pt-1 text-xs">
                        {settings?.facebook && (
                          <a href={settings.facebook} target="_blank" rel="noreferrer" className="text-orange-400 hover:underline">
                            Facebook
                          </a>
                        )}
                        {settings?.instagram && (
                          <a href={settings.instagram} target="_blank" rel="noreferrer" className="text-orange-400 hover:underline">
                            Instagram
                          </a>
                        )}
                      </div>
                    )}
                    <p className="border-t border-slate-800 pt-2 text-[10px] text-slate-500">
                      © {new Date().getFullYear()} {siteTitle} · All rights reserved
                    </p>
                  </footer>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
