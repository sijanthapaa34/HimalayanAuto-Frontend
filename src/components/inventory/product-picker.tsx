"use client";

// Product search picker used by stock adjustment + purchase form.

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { inventoryListToProduct } from "@/lib/inventory";
import type { InventoryItemListResponse, Product } from "@/lib/types";
import { pageItems, type PagedList } from "@/lib/pagination";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Search, X } from "lucide-react";

export function ProductPicker({
  value,
  onChange,
  placeholder = "Search product by name or SKU...",
  includeArchived = false,
  autoClear = false,
}: {
  value: Product | null;
  onChange: (p: Product | null) => void;
  placeholder?: string;
  includeArchived?: boolean;
  autoClear?: boolean;
}) {
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 250);
    return () => clearTimeout(t);
  }, [search]);

  const { data, isFetching } = useQuery({
    queryKey: ["product-picker", debounced],
    queryFn: () =>
      api.get<PagedList<InventoryItemListResponse>>(
        `/api/inventory?search=${encodeURIComponent(debounced)}&page=0&size=8`
      ),
    enabled: !value && debounced.length > 0,
  });

  const results = pageItems(data)
    .map(inventoryListToProduct)
    .filter((p) => includeArchived || p.status !== "ARCHIVED")
    .slice(0, 8);

  if (value) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-md border bg-slate-50 px-2.5 py-2">
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-slate-800">{value.name}</p>
          <p className="text-[11px] text-muted-foreground font-mono">
            {value.sku} · {value.stock} {value.unit} in stock
          </p>
        </div>
        <Button variant="ghost" size="icon" className="h-6 w-6 shrink-0" onClick={() => onChange(null)} aria-label="Clear selection">
          <X className="h-3.5 w-3.5" />
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <div className="relative">
        <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={placeholder}
          className="pl-8 h-9 text-sm"
        />
      </div>
      {debounced.length > 0 && (
        <div className="max-h-36 overflow-y-auto rounded-md border bg-white divide-y">
          {isFetching && results.length === 0 && (
            <p className="px-3 py-2 text-xs text-muted-foreground">Searching...</p>
          )}
          {!isFetching && results.length === 0 && (
            <p className="px-3 py-2 text-xs text-muted-foreground">No products found</p>
          )}
          {results.map((p) => (
            <button
              key={p.id}
              type="button"
              className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-slate-50"
              onClick={() => {
                onChange(p);
                setSearch("");
                if (autoClear) return;
              }}
            >
              <span className="min-w-0">
                <span className="block truncate text-xs font-medium text-slate-800">{p.name}</span>
                <span className="block font-mono text-[11px] text-muted-foreground">{p.sku}</span>
              </span>
              <span className="shrink-0 text-[11px] text-muted-foreground">
                {p.stock} {p.unit} · {p.status !== "ACTIVE" ? p.status : ""}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
