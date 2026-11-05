"use client";

// Website Overview — public website status, content and customer inquiries at a glance.

import { Image as ImageIcon, LayoutTemplate, MessageSquare, MonitorPlay, Package, Star, Bike } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useAuth, useNav } from "@/lib/store";
import { canPublishWebsite } from "@/lib/permissions";
import { formatNPR, timeAgo } from "@/lib/format";
import type { WebsiteInquiry } from "@/lib/types";
import {
  publicPrice,
  useUpdateWebsiteSettings,
  useWebsiteOverview,
  useWebsiteSettings,
  type WebsiteTopMotorcycle,
} from "./hooks";
import { CenterSpinner, Thumb, WebsiteStatusBadge } from "./shared";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ViewKey } from "@/lib/types";

const TYPE_LABELS: Record<string, string> = {
  TEST_RIDE: "Test Ride",
  PRICE_QUOTE: "Price Quote",
  SERVICE_BOOKING: "Service Booking",
  GENERAL: "General",
};

export function WebsiteOverviewView() {
  const user = useAuth((s) => s.user);
  const navigate = useNav((s) => s.navigate);
  const canPublish = canPublishWebsite(user);

  const overviewQ = useWebsiteOverview();
  const settingsQ = useWebsiteSettings();
  const updateSettings = useUpdateWebsiteSettings();

  const stats = overviewQ.data?.stats;
  const recentInquiries = overviewQ.data?.recentInquiries ?? [];
  const topMotorcycles = overviewQ.data?.topMotorcycles ?? [];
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

  const quickActions: { label: string; icon: typeof Bike; view: ViewKey }[] = [
    { label: "Motorcycle Listings", icon: Bike, view: "website-motorcycles" },
    { label: "Parts on Website", icon: Package, view: "website-products" },
    { label: "Inquiries", icon: MessageSquare, view: "website-inquiries" },
    ...(user?.role === "ADMIN"
      ? ([
          { label: "Homepage & Banners", icon: LayoutTemplate, view: "website-homepage" },
          { label: "Preview Website", icon: MonitorPlay, view: "website-preview" },
        ] as { label: string; icon: typeof Bike; view: ViewKey }[])
      : []),
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Website Overview"
        description="Public website status, content and customer inquiries at a glance."
      />

      {overviewQ.isLoading ? (
        <CenterSpinner label="Loading website status..." />
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <StatCard label="Published Motorcycles" value={stats?.publishedMotorcycles ?? 0} icon={Bike} tone="success" hint="Live listings" />
            <StatCard label="Visible Products" value={stats?.visibleProducts ?? 0} icon={Package} hint="Shown on the website" />
            <StatCard
              label="New Inquiries"
              value={stats?.newInquiries ?? 0}
              icon={MessageSquare}
              tone={(stats?.newInquiries ?? 0) > 0 ? "brand" : "default"}
              hint={`${stats?.openInquiries ?? 0} open of ${stats?.totalInquiries ?? 0}`}
            />
            <StatCard label="Active Banners" value={stats?.activeBanners ?? 0} icon={ImageIcon} tone="brand" hint="Hero carousel" />
          </div>

          {/* Site status + quick actions */}
          <div className="grid gap-3 lg:grid-cols-2">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Site Status</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span
                      className={cn(
                        "mt-1 h-2.5 w-2.5 rounded-full shrink-0",
                        sitePublished ? "bg-emerald-500" : "bg-red-500"
                      )}
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-800">
                        {sitePublished ? "Website live" : "Website paused"}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {settings?.tagline || settings?.siteTitle || "—"}
                      </p>
                    </div>
                  </div>
                  <Switch
                    checked={sitePublished}
                    disabled={!canPublish || updateSettings.isPending}
                    title={canPublish ? undefined : "Not authorized"}
                    aria-label="Toggle website published"
                    onCheckedChange={togglePublished}
                  />
                </div>
                {settings && (
                  <p className="text-[11px] text-muted-foreground">
                    {sitePublished
                      ? "Visitors see the full public website."
                      : "Visitors currently see a temporary notice instead of the website."}
                  </p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Quick Actions</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2">
                {quickActions.map((a) => (
                  <Button key={a.view} variant="outline" size="sm" className="h-8 text-xs" onClick={() => navigate(a.view)}>
                    <a.icon className="h-3.5 w-3.5 mr-1.5" /> {a.label}
                  </Button>
                ))}
              </CardContent>
            </Card>
          </div>

          {/* Recent inquiries + top motorcycles */}
          <div className="grid gap-3 lg:grid-cols-2">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Recent Inquiries</CardTitle>
              </CardHeader>
              <CardContent>
                {recentInquiries.length === 0 ? (
                  <EmptyState
                    icon={MessageSquare}
                    title="No inquiries yet"
                    description="Website inquiries and test ride requests will appear here."
                  />
                ) : (
                  <div className="divide-y rounded-md border">
                    {recentInquiries.slice(0, 5).map((i) => (
                      <InquiryRow key={i.id} inquiry={i} onClick={() => navigate("website-inquiries")} />
                    ))}
                  </div>
                )}
                {recentInquiries.length > 0 && (
                  <div className="mt-2 flex justify-end">
                    <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => navigate("website-inquiries")}>
                      View all inquiries
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Top Motorcycles</CardTitle>
              </CardHeader>
              <CardContent>
                {topMotorcycles.length === 0 ? (
                  <EmptyState
                    icon={Bike}
                    title="No motorcycles yet"
                    description="Publish motorcycles to show them on the website."
                  />
                ) : (
                  <div className="divide-y rounded-md border max-h-96 overflow-y-auto">
                    {topMotorcycles.map((m) => (
                      <MotorcycleRow key={m.id} m={m} onClick={() => navigate("website-motorcycles")} />
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

function InquiryRow({ inquiry, onClick }: { inquiry: WebsiteInquiry; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="w-full flex items-center gap-3 px-3 py-2 text-left hover:bg-slate-50 transition-colors"
    >
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-slate-800 truncate">
          {inquiry.number} · {inquiry.name}
        </p>
        <p className="text-[11px] text-muted-foreground truncate">
          {TYPE_LABELS[inquiry.type] ?? inquiry.type} · {timeAgo(inquiry.createdAt)}
        </p>
      </div>
      <Badge
        variant="outline"
        className={cn(
          "text-[10px] px-1.5 py-0 shrink-0",
          inquiry.status === "NEW"
            ? "bg-orange-50 text-orange-700 border-orange-200"
            : "bg-slate-100 text-slate-600 border-slate-200"
        )}
      >
        {inquiry.status === "TEST_SCHEDULED" ? "Test Scheduled" : inquiry.status.charAt(0) + inquiry.status.slice(1).toLowerCase()}
      </Badge>
    </button>
  );
}

function MotorcycleRow({ m, onClick }: { m: WebsiteTopMotorcycle; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="w-full flex items-center gap-3 px-3 py-2 text-left hover:bg-slate-50 transition-colors"
    >
      <Thumb src={null} kind="motorcycle" alt={`${m.brand} ${m.model}`} className="h-9 w-14" imgClassName="h-9 w-14" />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-slate-800 truncate">
          {m.brand} {m.model} <span className="font-normal text-muted-foreground">{m.year}</span>
        </p>
        <p className="text-[11px] font-semibold text-orange-600">{formatNPR(publicPrice(m))}</p>
      </div>
      {m.websiteFeatured && <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400 shrink-0" />}
      <WebsiteStatusBadge value={m.websiteStatus} className="shrink-0" />
    </button>
  );
}
