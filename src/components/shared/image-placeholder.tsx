"use client";

import { Bike, Package, Shirt, Wrench } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Neutral product placeholder. No AI images are used anywhere in this system —
 * staff can later upload real product photos.
 */
export function ImagePlaceholder({
  kind = "product",
  label,
  className,
}: {
  kind?: "motorcycle" | "product" | "accessory" | "part";
  label?: string;
  className?: string;
}) {
  const Icon = kind === "motorcycle" ? Bike : kind === "accessory" ? Shirt : kind === "part" ? Wrench : Package;
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-1 rounded border border-dashed border-slate-200 bg-slate-50 text-slate-400",
        className
      )}
    >
      <Icon className="h-5 w-5" />
      {label && <span className="text-[10px] text-center leading-tight px-1 truncate w-full">{label}</span>}
    </div>
  );
}
