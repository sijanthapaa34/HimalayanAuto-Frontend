"use client";

import { Card, CardContent } from "@/components/ui/card";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const TONES = {
  default: "text-slate-700",
  success: "text-emerald-600",
  warning: "text-amber-600",
  danger: "text-red-600",
  brand: "text-orange-600",
} as const;

export function StatCard({
  label,
  value,
  icon: Icon,
  tone = "default",
  hint,
  onClick,
}: {
  label: string;
  value: React.ReactNode;
  icon?: LucideIcon;
  tone?: keyof typeof TONES;
  hint?: string;
  onClick?: () => void;
}) {
  return (
    <Card
      className={cn("border shadow-none", onClick && "cursor-pointer hover:border-slate-300 transition-colors")}
      onClick={onClick}
    >
      <CardContent className="px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-medium text-muted-foreground">{label}</p>
          {Icon && <Icon className={cn("h-4 w-4 shrink-0", TONES[tone])} />}
        </div>
        <p className={cn("text-xl font-semibold mt-1 tabular-nums", TONES[tone])}>{value}</p>
        {hint && <p className="text-[11px] text-muted-foreground mt-0.5">{hint}</p>}
      </CardContent>
    </Card>
  );
}
