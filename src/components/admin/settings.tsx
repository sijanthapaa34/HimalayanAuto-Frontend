"use client";

// ADMIN MODULE — System settings
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { Store, CalendarClock, Percent, ReceiptText, Zap, Save } from "lucide-react";

type SettingsMap = Record<string, string>;

const DEFAULTS: SettingsMap = {
  shop_name: "Himalayan Auto Nexus",
  shop_address: "",
  shop_phone: "",
  jobcard_gen_enabled: "false",
  jobcard_gen_time: "08:00",
  jobcard_gen_last_date: "",
  sales_max_discount_percent: "5",
  default_tax_percent: "13",
  invoice_footer: "Thank you for your business!",
};

export function SettingsView() {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<SettingsMap>({});
  const [genRunning, setGenRunning] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["settings"],
    queryFn: () => api.get<{ settings: SettingsMap }>("/api/settings"),
  });

  const settings = useMemo<SettingsMap>(() => {
    const merged = { ...DEFAULTS, ...(data?.settings ?? {}) };
    // overlay local edits that haven't been saved yet
    return { ...merged, ...draft };
  }, [data, draft]);

  const setKey = (key: string, value: string) => setDraft((d) => ({ ...d, [key]: value }));

  const save = useMutation({
    mutationFn: async (keys: string[]) => {
      if (keys.length === 0) return;
      const body: SettingsMap = {};
      for (const k of keys) body[k] = settings[k] ?? "";
      await api.patch("/api/settings", body);
    },
    onSuccess: (_d, keys) => {
      toast.success("Settings saved");
      setDraft((d) => {
        const next = { ...d };
        for (const k of keys) delete next[k];
        return next;
      });
      qc.invalidateQueries({ queryKey: ["settings"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed to save settings"),
  });

  const generateNow = async () => {
    setGenRunning(true);
    try {
      // Defensive call: the endpoint is owned by the garage module and may not exist yet.
      const res = await api.post<{ created?: number; message?: string }>("/api/jobs/generate", { mode: "manual" });
      const created = typeof res?.created === "number" ? res.created : 0;
      toast.success(res?.message ?? `${created} job card(s) generated`);
      qc.invalidateQueries({ queryKey: ["settings"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Job generation failed");
    } finally {
      setGenRunning(false);
    }
  };

  const dirty = (k: string) => draft[k] !== undefined;

  return (
    <div>
      <PageHeader title="Settings" description="Business configuration, automation and invoice rules" />

      {isLoading ? (
        <div className="grid lg:grid-cols-2 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-56" />
          ))}
        </div>
      ) : (
        <div className="grid lg:grid-cols-2 gap-3">
          {/* Business info */}
          <Card className="border shadow-none">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-1.5">
                <Store className="h-4 w-4 text-orange-600" /> Business Info
              </CardTitle>
              <CardDescription className="text-xs">Shown on invoices and reports.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1">
                <Label className="text-xs">Shop name</Label>
                <Input className="h-8 text-sm" value={settings.shop_name ?? ""} onChange={(e) => setKey("shop_name", e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Address</Label>
                <Input className="h-8 text-sm" value={settings.shop_address ?? ""} onChange={(e) => setKey("shop_address", e.target.value)} placeholder="e.g. Lakeside Rd, Pokhara" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Phone</Label>
                <Input className="h-8 text-sm" value={settings.shop_phone ?? ""} onChange={(e) => setKey("shop_phone", e.target.value)} placeholder="e.g. 061-XXXXXX" />
              </div>
              <Button
                size="sm"
                className="h-8 text-xs"
                onClick={() => save.mutate(["shop_name", "shop_address", "shop_phone"])}
                disabled={save.isPending || !dirty("shop_name") && !dirty("shop_address") && !dirty("shop_phone")}
              >
                <Save className="h-3.5 w-3.5 mr-1.5" /> Save
              </Button>
            </CardContent>
          </Card>

          {/* Job card auto-generation */}
          <Card className="border shadow-none">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-1.5">
                <CalendarClock className="h-4 w-4 text-orange-600" /> Job Card Auto-Generation
              </CardTitle>
              <CardDescription className="text-xs">Creates job cards automatically from the appointment book.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between rounded-md border p-3">
                <div>
                  <Label className="text-xs">Enabled</Label>
                  <p className="text-[11px] text-muted-foreground">Runs daily without manual action.</p>
                </div>
                <Switch
                  checked={settings.jobcard_gen_enabled === "true"}
                  onCheckedChange={(v) => setKey("jobcard_gen_enabled", String(v))}
                  aria-label="Toggle job card auto generation"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Run time (Nepal Time)</Label>
                <Input type="time" className="h-8 text-sm w-40" value={settings.jobcard_gen_time ?? "08:00"} onChange={(e) => setKey("jobcard_gen_time", e.target.value)} />
              </div>
              <p className="text-[11px] text-muted-foreground rounded bg-amber-50 border border-amber-200 p-2 text-slate-700">
                Generates job cards from scheduled/confirmed appointments daily at the configured time (Nepal Time). Duplicates are prevented automatically.
              </p>
              <div className="text-[11px] text-muted-foreground">
                Last generated: <span className="font-medium text-slate-700">{settings.jobcard_gen_last_date ? formatDateTime(settings.jobcard_gen_last_date) : "Never"}</span>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  className="h-8 text-xs"
                  onClick={() => save.mutate(["jobcard_gen_enabled", "jobcard_gen_time"])}
                  disabled={save.isPending || (!dirty("jobcard_gen_enabled") && !dirty("jobcard_gen_time"))}
                >
                  <Save className="h-3.5 w-3.5 mr-1.5" /> Save
                </Button>
                <Button size="sm" variant="outline" className="h-8 text-xs" onClick={generateNow} disabled={genRunning}>
                  <Zap className="h-3.5 w-3.5 mr-1.5" /> {genRunning ? "Generating..." : "Generate Now"}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Sales rules */}
          <Card className="border shadow-none">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-1.5">
                <Percent className="h-4 w-4 text-orange-600" /> Sales Rules
              </CardTitle>
              <CardDescription className="text-xs">Discount approval thresholds and default tax.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1">
                <Label className="text-xs">Max discount % (sales staff)</Label>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  className="h-8 text-sm w-32"
                  value={settings.sales_max_discount_percent ?? "5"}
                  onChange={(e) => setKey("sales_max_discount_percent", e.target.value)}
                />
                <p className="text-[11px] text-muted-foreground">Sales staff discounts above this % require admin approval.</p>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Default tax %</Label>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  className="h-8 text-sm w-32"
                  value={settings.default_tax_percent ?? "13"}
                  onChange={(e) => setKey("default_tax_percent", e.target.value)}
                />
                <p className="text-[11px] text-muted-foreground">Applied to new invoices (VAT 13% is standard in Nepal).</p>
              </div>
              <Button
                size="sm"
                className="h-8 text-xs"
                onClick={() => save.mutate(["sales_max_discount_percent", "default_tax_percent"])}
                disabled={save.isPending || (!dirty("sales_max_discount_percent") && !dirty("default_tax_percent"))}
              >
                <Save className="h-3.5 w-3.5 mr-1.5" /> Save
              </Button>
            </CardContent>
          </Card>

          {/* Invoice */}
          <Card className="border shadow-none">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-1.5">
                <ReceiptText className="h-4 w-4 text-orange-600" /> Invoice
              </CardTitle>
              <CardDescription className="text-xs">Footer text printed on every invoice.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1">
                <Label className="text-xs">Invoice footer</Label>
                <Textarea
                  className="text-sm min-h-20"
                  value={settings.invoice_footer ?? ""}
                  onChange={(e) => setKey("invoice_footer", e.target.value)}
                  placeholder="e.g. Goods once sold are not returnable. Warranty as per manufacturer terms."
                />
              </div>
              <Button size="sm" className="h-8 text-xs" onClick={() => save.mutate(["invoice_footer"])} disabled={save.isPending || !dirty("invoice_footer")}>
                <Save className="h-3.5 w-3.5 mr-1.5" /> Save
              </Button>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
