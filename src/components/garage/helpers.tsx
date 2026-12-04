"use client";

// Garage module shared helpers: JSON list parsing, bike labels, Motorcycle/Product pickers.

import { useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { formatNPR } from "@/lib/format";
import type { Motorcycle, Product } from "@/lib/types";
import { Bike, Check, Loader2, PackageOpen, Search, Wrench } from "lucide-react";
import { cn } from "@/lib/utils";

export const TIME_SLOTS = ["09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00"];

/** Parse a JSON-encoded string column ("[...]") into a string array. */
export function parseJsonArray(value: string | null | undefined): string[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.map((v) => String(v)) : [];
  } catch {
    return [];
  }
}type BikeLineMotorcycle = {
  brand?: string | null;
  brandName?: string | null;
  model?: string | null;
  modelName?: string | null;
  color?: string | null;
  regNumber?: string | null;
  regNo?: string | null;
};

interface BikeLineInput {
  motorcycle?: BikeLineMotorcycle | null;
  bikeBrand?: string | null;
  bikeModel?: string | null;
  bikeRegNumber?: string | null;
  bikeRegNo?: string | null;
}

export function bikeLine(input: BikeLineInput): string {
  const brand =
    input.motorcycle?.brandName ??
    input.motorcycle?.brand ??
    input.bikeBrand;

  const model =
    input.motorcycle?.modelName ??
    input.motorcycle?.model ??
    input.bikeModel;

  const regNumber =
    input.motorcycle?.regNo ??
    input.motorcycle?.regNumber ??
    input.bikeRegNo ??
    input.bikeRegNumber;

  return [
    [brand, model].filter(Boolean).join(" "),
    regNumber,
  ]
    .filter(Boolean)
    .join(" · ") || "—";
}
// ---------------------------------------------------------------------------
// MotorcyclePicker — searchable select fed by GET /api/motorcycles?search=
// ---------------------------------------------------------------------------

export function MotorcyclePicker({
  value,
  onChange,
  disabled,
}: {
  value: Motorcycle | null;
  onChange: (m: Motorcycle | null) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Motorcycle[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function search(q: string) {
  setQuery(q);
  setLoading(true);
  setError(null);

  try {
    type MotorcycleApiResponse = {
      items?: Motorcycle[];
      content?: Motorcycle[];
      data?: {
        content?: Motorcycle[];
      };
    };

const res = await api.get<MotorcycleApiResponse>(
  `/api/motorcycles?search=${encodeURIComponent(q)}&forJobCard=true`
);

    setResults(
      res.data?.content ??
      res.content ??
      res.items ??
      []
    );
  } catch (e) {
    setResults([]);
    setError(
      e instanceof Error ? e.message : "Motorcycle list unavailable"
    );
  } finally {
    setLoading(false);
  }
}

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) {
          search("");
          setError(null);
        }
      }}
    >
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" role="combobox" disabled={disabled} className="w-full justify-between h-9 font-normal">
          {value ? (
            <span className="flex items-center gap-2 truncate">
              <Bike className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <span className="truncate">
                {value.modelName}
                {value.regNo ? ` · ${value.regNo}` : ""}
              </span>
            </span>
          ) : (
            <span className="text-muted-foreground">Select motorcycle from records...</span>
          )}
          <Search className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-0" align="start">
        <div className="p-2 border-b">
          <Input
            autoFocus
            value={query}
            onChange={(e) => search(e.target.value)}
            placeholder="Search brand, model or reg number..."
            className="h-8 text-sm"
          />
        </div>
        <div className="max-h-56 overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center py-6 text-xs text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin mr-2" /> Searching...
            </div>
          ) : error ? (
            <p className="text-xs text-muted-foreground text-center py-4 px-3">{error}</p>
          ) : results.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-4">No motorcycles found</p>
          ) : (
            results.map((m) => (
              <button
                key={m.id}
                type="button"
                className="w-full text-left px-3 py-2 text-sm hover:bg-slate-50 flex items-start justify-between gap-2"
                onClick={() => {
                  onChange(m);
                  setOpen(false);
                }}
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium text-slate-800">
                    {m.modelName}
                  </span>
                  <span className="block text-[11px] text-muted-foreground truncate">
                    {m.color}
                    {m.regNo ? ` · Reg ${m.regNo}` : ` · VIN ${m.vin}`}
                  </span>
                </span>
                {value?.id === m.id && <Check className="h-3.5 w-3.5 shrink-0 mt-1 text-emerald-600" />}
              </button>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export type PickerProduct = {
  id: string;
  name: string;
  sku: string;
  stock: number;
  sellingPrice: number;
  unit: string;
};

// ---------------------------------------------------------------------------
// ProductPicker — searchable spare parts from GET /api/inventory
// ---------------------------------------------------------------------------

export function ProductPicker({
  value,
  onChange,
  disabled,
}: {
  value: PickerProduct | null;
  onChange: (p: PickerProduct | null) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PickerProduct[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

async function search(q: string) {
  setQuery(q);
  setLoading(true);
  setError(null);

  try {
    type InventoryItem = {
      id: string;
      name: string;
      sku: string;
      qtyOnHand: number;
      sellingPrice: number;
    };

    type InventoryResponse = {
      content: InventoryItem[];
      page: number;
      size: number;
      totalElements: number;
      totalPages: number;
      last: boolean;
    };

    const res = await api.get<InventoryResponse>(
      `/api/inventory?itemType=SPARE_PART&search=${encodeURIComponent(q)}`
    );
  const items = res.content ?? [];

    const products: PickerProduct[] = items.map((item) => ({
      id: item.id,
      name: item.name,
      sku: item.sku,
      stock: item.qtyOnHand,
      sellingPrice: item.sellingPrice,
      unit: "pcs",
    }));

    setResults(products);
  } catch (e) {
    setResults([]);
    setError(
      e instanceof Error ? e.message : "Parts catalog unavailable"
    );
  } finally {
    setLoading(false);
  }
}


  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);

        if (o) {
          search("");
          setError(null);
        }
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          disabled={disabled}
          className="w-full justify-between h-8 font-normal text-xs"
        >
          {value ? (
            <span className="flex items-center gap-1.5 truncate">
              <Wrench className="h-3 w-3 shrink-0 text-muted-foreground" />
              <span className="truncate">{value.name}</span>
              <span className="text-[11px] text-muted-foreground shrink-0">
                stock {value.stock}
              </span>
            </span>
          ) : (
            <span className="text-muted-foreground">
              Search spare part...
            </span>
          )}

          <Search className="ml-1.5 h-3 w-3 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>

      <PopoverContent className="w-80 p-0" align="start">
        <div className="p-2 border-b">
          <Input
            autoFocus
            value={query}
            onChange={(e) => search(e.target.value)}
            placeholder="Search part name or SKU..."
            className="h-8 text-sm"
          />
        </div>

        <div className="max-h-56 overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center py-6 text-xs text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
              Searching...
            </div>
          ) : error ? (
            <p className="text-xs text-muted-foreground text-center py-4 px-3">
              {error}
            </p>
          ) : results.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-4">
              No parts found
            </p>
          ) : (
            results.map((p) => (
              <button
                key={p.id}
                type="button"
                disabled={p.stock <= 0}
                className={cn(
                  "w-full text-left px-3 py-2 text-sm hover:bg-slate-50 flex items-start justify-between gap-2 disabled:cursor-not-allowed",
                  p.stock <= 0 && "opacity-50"
                )}
                onClick={() => {
                  onChange(p);
                  setOpen(false);
                }}
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium text-slate-800">
                    {p.name}
                  </span>

                  <span className="block text-[11px] text-muted-foreground truncate">
                    {p.sku} · {formatNPR(p.sellingPrice)}
                  </span>
                </span>

                <span
                  className={cn(
                    "shrink-0 mt-0.5 text-[10px] px-1.5 py-0.5 rounded border",
                    p.stock <= 0
                      ? "text-red-600 border-red-200 bg-red-50"
                      : "text-slate-600 border-slate-200 bg-slate-50"
                  )}
                >
                  {p.stock} {p.unit}
                </span>
              </button>
            ))
          )}

          {!loading && !error && (
            <div className="border-t px-3 py-2 flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <PackageOpen className="h-3 w-3" />
              Out-of-stock parts cannot be added
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
