"use client";

import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { CatalogSpec } from "@/lib/types";

export function cleanSpecs(specs: CatalogSpec[]): CatalogSpec[] {
  return specs
    .filter((s) => s.key.trim() && s.value.trim())
    .map((s, i) => ({
      key: s.key.trim().toLowerCase().replace(/\s+/g, "_"),
      value: s.value.trim(),
      unit: s.unit?.trim() || undefined,
      group: s.group?.trim() || undefined,
      displayOrder: i + 1,
    }));
}

export function findDuplicateKey(specs: CatalogSpec[]): string | null {
  const seen = new Set<string>();
  for (const s of cleanSpecs(specs)) {
    if (seen.has(s.key)) return s.key;
    seen.add(s.key);
  }
  return null;
}

export function SpecEditor({
  value,
  onChange,
}: {
  value: CatalogSpec[];
  onChange: (v: CatalogSpec[]) => void;
}) {
  const update = (i: number, patch: Partial<CatalogSpec>) =>
    onChange(value.map((s, idx) => (idx === i ? { ...s, ...patch } : s)));

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium">Specifications</p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-8 text-xs"
          onClick={() => onChange([...value, { key: "", value: "", unit: "", group: "" }])}
        >
          <Plus className="mr-1 h-4 w-4" /> Add spec
        </Button>
      </div>

      {value.length === 0 && (
        <p className="text-sm text-muted-foreground">No specifications added.</p>
      )}

      {value.map((s, i) => (
        <div key={i} className="grid grid-cols-12 gap-2">
          <Input
            className="col-span-3 h-8 text-sm"
            placeholder="Group (Engine)"
            value={s.group ?? ""}
            onChange={(e) => update(i, { group: e.target.value })}
          />
          <Input
            className="col-span-3 h-8 text-sm"
            placeholder="Key (engine_type)"
            value={s.key}
            onChange={(e) => update(i, { key: e.target.value })}
          />
          <Input
            className="col-span-3 h-8 text-sm"
            placeholder="Value"
            value={s.value}
            onChange={(e) => update(i, { value: e.target.value })}
          />
          <Input
            className="col-span-2 h-8 text-sm"
            placeholder="Unit"
            value={s.unit ?? ""}
            onChange={(e) => update(i, { unit: e.target.value })}
          />
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="col-span-1"
            onClick={() => onChange(value.filter((_, idx) => idx !== i))}
          >
            <Trash2 className="h-4 w-4 text-destructive" />
          </Button>
        </div>
      ))}
    </div>
  );
}