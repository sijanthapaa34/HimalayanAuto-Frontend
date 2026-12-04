"use client";

// ADMIN MODULE — System settings
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { Store, Percent, ReceiptText, Save } from "lucide-react";

type SettingsMap = Record<string, string>;

const DEFAULTS: SettingsMap = {
  shop_name: "Himalayan Auto Nexus",
  shop_address: "",
  shop_phone: "",
  sales_max_discount_percent: "5",
  invoice_footer: "Thank you for your business!",
};

export function SettingsView() {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<SettingsMap>({});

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

          {/* Sales rules */}
          <Card className="border shadow-none">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-1.5">
                <Percent className="h-4 w-4 text-orange-600" /> Sales Rules
              </CardTitle>
              <CardDescription className="text-xs">Discount approval thresholds.</CardDescription>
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
              <Button
                size="sm"
                className="h-8 text-xs"
                onClick={() => save.mutate(["sales_max_discount_percent"])}
                disabled={save.isPending || !dirty("sales_max_discount_percent")}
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
