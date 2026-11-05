"use client";

// Pages & Settings (ADMIN) — site information, master publish switch and ABOUT/SERVICES/CONTACT page sections.

import { useState } from "react";
import { FileText, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/store";
import { canPublishWebsite } from "@/lib/permissions";
import type { WebsiteSection, WebsiteSetting } from "@/lib/types";
import { useDeleteSection, useSections, useUpdateWebsiteSettings, useWebsiteSettings, type WebsiteSectionPage } from "./hooks";
import { PublishBadge, SectionEditorDialog, SkeletonRows } from "./shared";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const PAGES: WebsiteSectionPage[] = ["ABOUT", "SERVICES", "CONTACT"];

const PAGE_DESCRIPTIONS: Record<string, string> = {
  ABOUT: "Tell visitors about the showroom, its history and team.",
  SERVICES: "Describe workshop services, pricing and operating hours.",
  CONTACT: "Contact details, location and opening information.",
};

interface SettingsForm {
  siteTitle: string;
  tagline: string;
  phone: string;
  email: string;
  address: string;
  facebook: string;
  instagram: string;
}

export function WebsiteContentView() {
  const user = useAuth((s) => s.user);
  const canPublish = canPublishWebsite(user);
  const notAuthorized = canPublish ? undefined : "Not authorized";

  const settingsQ = useWebsiteSettings();
  const updateSettings = useUpdateWebsiteSettings();

  const [tab, setTab] = useState<WebsiteSectionPage>("ABOUT");

  const settings = settingsQ.data?.settings;
  const sitePublished = settings?.sitePublished ?? true;

  function togglePublished(v: boolean) {
    updateSettings.mutate(
      { sitePublished: v },
      {
        onSuccess: () => toast.success(v ? "Website published" : "Website paused"),
        onError: (e) => toast.error(e.message),
      }
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Pages & Settings"
        description="Edit public website pages and site information."
      />

      {/* Site information */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">Site Information</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {settingsQ.isLoading || !settings ? (
            <SkeletonRows rows={3} />
          ) : (
            /* Keyed by updatedAt: fresh state after saves, typing preserved across refetches */
            <SiteInfoForm
              key={`${settings.id}|${settings.updatedAt}`}
              initial={settings}
              canPublish={canPublish}
            />
          )}

          {/* Master publish switch */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-md border bg-slate-50 px-3 py-2.5">
            <div className="flex items-start gap-2.5">
              <span className={sitePublished ? "mt-1 h-2.5 w-2.5 rounded-full bg-emerald-500 shrink-0" : "mt-1 h-2.5 w-2.5 rounded-full bg-red-500 shrink-0"} />
              <div>
                <p className="text-xs font-medium text-slate-800">Website published</p>
                <p className="text-[11px] text-muted-foreground">
                  When off, the public website shows a temporary notice.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Badge
                variant="outline"
                className={
                  sitePublished
                    ? "text-[11px] bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "text-[11px] bg-red-50 text-red-700 border-red-200"
                }
              >
                {sitePublished ? "Live" : "Paused"}
              </Badge>
              <Switch
                checked={sitePublished}
                disabled={!canPublish || updateSettings.isPending}
                title={notAuthorized}
                aria-label="Toggle website published"
                onCheckedChange={togglePublished}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Page sections */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">Page Sections</CardTitle>
          <p className="text-xs text-muted-foreground mt-0.5">
            Content blocks rendered on each public page. Order them with sort order.
          </p>
        </CardHeader>
        <CardContent>
          <Tabs value={tab} onValueChange={(v) => setTab(v as WebsiteSectionPage)} className="space-y-3">
            <TabsList className="h-8">
              {PAGES.map((p) => (
                <TabsTrigger key={p} value={p} className="text-xs h-7">
                  {p.charAt(0) + p.slice(1).toLowerCase()}
                </TabsTrigger>
              ))}
            </TabsList>
            {PAGES.map((p) => (
              <TabsContent key={p} value={p} className="mt-0">
                <p className="text-[11px] text-muted-foreground mb-3">{PAGE_DESCRIPTIONS[p]}</p>
                <PageSections page={p} canPublish={canPublish} />
              </TabsContent>
            ))}
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}

/** Editable site information form. Owns its state, initialized once from `initial`. */
function SiteInfoForm({ initial, canPublish }: { initial: WebsiteSetting; canPublish: boolean }) {
  const updateSettings = useUpdateWebsiteSettings();
  const [form, setForm] = useState<SettingsForm>({
    siteTitle: initial.siteTitle,
    tagline: initial.tagline,
    phone: initial.phone ?? "",
    email: initial.email ?? "",
    address: initial.address ?? "",
    facebook: initial.facebook ?? "",
    instagram: initial.instagram ?? "",
  });

  const set = (k: keyof SettingsForm, v: string) => setForm((f) => ({ ...f, [k]: v }));

  function saveSite() {
    if (!form.siteTitle.trim()) {
      toast.error("Site title is required");
      return;
    }
    updateSettings.mutate(
      {
        siteTitle: form.siteTitle.trim(),
        tagline: form.tagline.trim(),
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        address: form.address.trim() || null,
        facebook: form.facebook.trim() || null,
        instagram: form.instagram.trim() || null,
      },
      {
        onSuccess: () => toast.success("Site information updated"),
        onError: (e) => toast.error(e.message),
      }
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label className="text-xs">Site title *</Label>
          <Input className="h-8 text-sm" value={form.siteTitle} onChange={(e) => set("siteTitle", e.target.value)} placeholder="CF Motor" />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Tagline</Label>
          <Input className="h-8 text-sm" value={form.tagline} onChange={(e) => set("tagline", e.target.value)} placeholder="Short line shown under the title" />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Phone</Label>
          <Input className="h-8 text-sm" value={form.phone} onChange={(e) => set("phone", e.target.value)} placeholder="+977 98XXXXXXXX" />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Email</Label>
          <Input className="h-8 text-sm" value={form.email} onChange={(e) => set("email", e.target.value)} placeholder="info@cfmotor.com.np" />
        </div>
        <div className="space-y-1 sm:col-span-2">
          <Label className="text-xs">Address</Label>
          <Input className="h-8 text-sm" value={form.address} onChange={(e) => set("address", e.target.value)} placeholder="Buddha Chowk, Pokhara" />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Facebook URL</Label>
          <Input className="h-8 text-sm" value={form.facebook} onChange={(e) => set("facebook", e.target.value)} placeholder="https://facebook.com/..." />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Instagram URL</Label>
          <Input className="h-8 text-sm" value={form.instagram} onChange={(e) => set("instagram", e.target.value)} placeholder="https://instagram.com/..." />
        </div>
      </div>
      <div className="flex justify-end">
        <Button
          size="sm"
          className="h-8 text-xs"
          onClick={saveSite}
          disabled={!canPublish || updateSettings.isPending}
          title={canPublish ? undefined : "Not authorized"}
        >
          {updateSettings.isPending ? "Saving..." : "Save site information"}
        </Button>
      </div>
    </div>
  );
}

/** Sections of one page, with add / edit / delete. */
function PageSections({ page, canPublish }: { page: WebsiteSectionPage; canPublish: boolean }) {
  const sectionsQ = useSections(page);
  const deleteSection = useDeleteSection();
  const notAuthorized = canPublish ? undefined : "Not authorized";

  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<WebsiteSection | null>(null);
  const [deleting, setDeleting] = useState<WebsiteSection | null>(null);

  const sections = [...(sectionsQ.data?.items ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);

  if (sectionsQ.isLoading) {
    return <SkeletonRows rows={2} />;
  }

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Button
          size="sm"
          className="h-8 text-xs"
          disabled={!canPublish}
          title={notAuthorized}
          onClick={() => {
            setEditing(null);
            setEditorOpen(true);
          }}
        >
          <Plus className="h-3.5 w-3.5 mr-1.5" /> Add section
        </Button>
      </div>

      {sections.length === 0 ? (
        <EmptyState
          icon={FileText}
          title={`No ${page} sections yet`}
          description={`Add a section to populate the public ${page.charAt(0) + page.slice(1).toLowerCase()} page.`}
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 max-h-96 overflow-y-auto">
          {sections.map((s) => (
            <div key={s.id} className="rounded-md border p-3 space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-800 truncate">{s.title}</p>
                  <p className="text-[10px] font-mono text-muted-foreground truncate">
                    {s.key} · order {s.sortOrder}
                  </p>
                </div>
                <PublishBadge published={s.published} />
              </div>
              {s.body ? (
                <p className="text-xs text-slate-600 whitespace-pre-line line-clamp-2">{s.body}</p>
              ) : (
                <p className="text-[11px] text-muted-foreground italic">No body text</p>
              )}
              <div className="flex justify-end gap-1 pt-1">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs"
                  disabled={!canPublish}
                  title={notAuthorized}
                  onClick={() => {
                    setEditing(s);
                    setEditorOpen(true);
                  }}
                >
                  <Pencil className="h-3 w-3 mr-1" /> Edit
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs text-red-600 hover:text-red-700 hover:bg-red-50"
                  disabled={!canPublish}
                  title={notAuthorized}
                  onClick={() => setDeleting(s)}
                >
                  <Trash2 className="h-3 w-3 mr-1" /> Delete
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <SectionEditorDialog
        open={editorOpen}
        section={editing}
        page={page}
        onOpenChange={(o) => {
          setEditorOpen(o);
          if (!o) setEditing(null);
        }}
      />

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete section?"
        description={`"${deleting?.title ?? ""}" (${deleting?.key ?? ""}) will be permanently removed from the ${page} page.`}
        confirmLabel="Delete"
        destructive
        loading={deleteSection.isPending}
        onConfirm={() => {
          if (!deleting) return;
          const s = deleting;
          deleteSection.mutate(s.id, {
            onSuccess: () => {
              toast.success("Section deleted");
              setDeleting(null);
            },
            onError: (e) => toast.error(e.message),
          });
        }}
      />
    </div>
  );
}
