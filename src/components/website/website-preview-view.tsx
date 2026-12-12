
"use client";

import { useState } from "react";
import {
  ExternalLink,
  Globe2,
  Monitor,
  RefreshCw,
  Smartphone,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";

type Device = "desktop" | "mobile";

const WEBSITE_URL = "https://www.himalayanauto.com/";

export function WebsitePreviewView() {
  const [device, setDevice] = useState<Device>("desktop");
  const [refreshKey, setRefreshKey] = useState(0);
  const [loading, setLoading] = useState(true);

  const refreshWebsite = () => {
    setLoading(true);
    setRefreshKey((current) => current + 1);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Preview Website"
        description="Preview the actual live Himalayan Auto Nexus website."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {/* Device selector */}
            <div className="flex items-center rounded-md border bg-white p-0.5">
              <Button
                type="button"
                variant={device === "desktop" ? "default" : "ghost"}
                size="sm"
                className="h-8 text-xs"
                onClick={() => setDevice("desktop")}
              >
                <Monitor className="mr-1.5 h-3.5 w-3.5" />
                Desktop
              </Button>

              <Button
                type="button"
                variant={device === "mobile" ? "default" : "ghost"}
                size="sm"
                className="h-8 text-xs"
                onClick={() => setDevice("mobile")}
              >
                <Smartphone className="mr-1.5 h-3.5 w-3.5" />
                Mobile
              </Button>
            </div>

            {/* Refresh */}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              onClick={refreshWebsite}
            >
              <RefreshCw
                className={cn(
                  "mr-1.5 h-3.5 w-3.5",
                  loading && "animate-spin"
                )}
              />
              Refresh
            </Button>

            {/* Open actual website */}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              onClick={() =>
                window.open(
                  WEBSITE_URL,
                  "_blank",
                  "noopener,noreferrer"
                )
              }
            >
              <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
              Open Website
            </Button>
          </div>
        }
      />

      {/* Preview browser */}
      <div className="overflow-hidden rounded-xl border bg-slate-100">
        {/* Browser toolbar */}
        <div className="flex items-center gap-2 border-b bg-white px-3 py-2.5 sm:px-4">
          <div className="flex shrink-0 items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-red-400" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
          </div>

          <div className="mx-2 flex min-w-0 flex-1 items-center gap-2 rounded-md border bg-slate-50 px-3 py-1.5">
            <Globe2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />

            <span className="truncate text-xs text-muted-foreground">
              https://www.himalayanauto.com/
            </span>
          </div>

          <span className="hidden shrink-0 items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-1 text-[10px] font-medium text-emerald-700 sm:flex">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Live Website
          </span>
        </div>

        {/* Website viewport */}
        <div className="flex justify-center overflow-auto bg-slate-200 p-2 sm:p-5">
          <div
            className={cn(
              "relative overflow-hidden bg-white shadow-lg transition-all duration-300",
              device === "desktop"
                ? "h-[75vh] min-h-[500px] w-full rounded-md"
                : "h-[75vh] min-h-[500px] w-[390px] max-w-full rounded-2xl border-[5px] border-slate-800"
            )}
          >
            {/* Loading indicator */}
            {loading && (
              <div className="absolute inset-0 z-10 flex items-center justify-center bg-white">
                <div className="flex flex-col items-center gap-3">
                  <RefreshCw className="h-6 w-6 animate-spin text-slate-400" />
                  <p className="text-xs text-muted-foreground">
                    Loading live website...
                  </p>
                </div>
              </div>
            )}

            <iframe
              key={refreshKey}
              src={WEBSITE_URL}
              title="Himalayan Auto Nexus Live Website"
              className="h-full w-full border-0"
              loading="eager"
              allow="fullscreen"
              onLoad={() => setLoading(false)}
            />
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-white px-4 py-2.5">
          <p className="text-[11px] text-muted-foreground">
            Displaying the currently deployed public website.
          </p>

          <button
            type="button"
            onClick={() =>
              window.open(
                WEBSITE_URL,
                "_blank",
                "noopener,noreferrer"
              )
            }
            className="text-[11px] font-medium text-blue-600 hover:underline"
          >
            Visit public website →
          </button>
        </div>
      </div>

      {/* Preview information */}
      <div className="rounded-lg border bg-white p-4">
        <h3 className="text-sm font-semibold text-slate-900">
          About this preview
        </h3>

        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          This preview loads the actual deployed website from
          himalayanauto.com. It does not generate a separate
          representation from the admin API. Changes made in the
          admin panel will appear here once they are published
          and reflected on the public website.
        </p>
      </div>
    </div>
  );
}
