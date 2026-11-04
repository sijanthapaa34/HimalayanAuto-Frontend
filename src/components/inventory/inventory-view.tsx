"use client";

// Parts & Accessories inventory with tabs, stats, filters and product table.

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useNav, useAuth } from "@/lib/store";
import { can, canViewCost } from "@/lib/permissions";
import { formatNPR, productFinalPrice, stockStatus } from "@/lib/format";
import type { Product, Supplier } from "@/lib/types";
import { DataTable } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { ImagePlaceholder } from "@/components/shared/image-placeholder";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Package, AlertTriangle, PackageX, Wallet, Plus, Pencil, ScanLine } from "lucide-react";
import { ProductFormDialog } from "./product-form";
import { StockAdjustDialog } from "./movements-view";

export function InventoryView() {
  const navigate = useNav((s) => s.navigate);
  const user = useAuth((s) => s.user);
  const seeCost = canViewCost(user);
  const canManage = user?.role === "ADMIN" || user?.role === "SERVICE";

  const [tab, setTab] = useState<"PART" | "ACCESSORY">("PART");
  const [brandFilter, setBrandFilter] = useState("all");
  const [stockFilter, setStockFilter] = useState("all");
  const [supplierFilter, setSupplierFilter] = useState("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [adjusting, setAdjusting] = useState<Product | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["products", tab],
    queryFn: () => api.get<{ items: Product[] }>(`/api/products?category=${tab}`),
  });

  const suppliersQ = useQuery({
    queryKey: ["suppliers"],
    queryFn: () => api.get<{ items: Supplier[] }>("/api/suppliers"),
    enabled: seeCost,
  });

  const all = data?.items ?? [];

  const brands = useMemo(
    () => Array.from(new Set(all.map((p) => p.brand).filter(Boolean))) as string[],
    [all]
  );

  const items = useMemo(
    () =>
      all.filter((p) => {
        if (brandFilter !== "all" && p.brand !== brandFilter) return false;
        if (supplierFilter !== "all" && p.supplierId !== supplierFilter) return false;
        if (stockFilter !== "all") {
          const st = stockStatus(p);
          if (stockFilter === "IN_STOCK" && st !== "IN_STOCK") return false;
          if (stockFilter === "LOW_STOCK" && st !== "LOW_STOCK") return false;
          if (stockFilter === "OUT_OF_STOCK" && st !== "OUT_OF_STOCK") return false;
        }
        return true;
      }),
    [all, brandFilter, stockFilter, supplierFilter]
  );

  const stats = useMemo(() => {
    const stockValue = all.reduce((s, p) => s + p.stock * p.costPrice, 0);
    return {
      total: all.length,
      stockValue,
      low: all.filter((p) => stockStatus(p) === "LOW_STOCK").length,
      out: all.filter((p) => stockStatus(p) === "OUT_OF_STOCK").length,
    };
  }, [all]);

  const clearFilters = (
    <Button
      variant="ghost"
      size="sm"
      className="h-8 text-xs"
      onClick={() => {
        setBrandFilter("all");
        setStockFilter("all");
        setSupplierFilter("all");
      }}
    >
      Clear filters
    </Button>
  );

  return (
    <div>
      <PageHeader
        title="Parts & Accessories Inventory"
        description="Stock levels, pricing and shelf locations for spare parts and accessories"
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <StatCard label={tab === "PART" ? "Total Spare Parts" : "Total Accessories"} value={stats.total} icon={Package} />
        {seeCost && (
          <StatCard label="Stock Value (cost)" value={formatNPR(stats.stockValue)} icon={Wallet} tone="brand" hint="Stock qty × cost price" />
        )}
        <StatCard label="Low Stock" value={stats.low} icon={AlertTriangle} tone={stats.low > 0 ? "warning" : "default"} hint="At or below min level" />
        <StatCard label="Out of Stock" value={stats.out} icon={PackageX} tone={stats.out > 0 ? "danger" : "success"} hint="Needs restocking" />
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as "PART" | "ACCESSORY")} className="space-y-3">
        <TabsList className="h-8">
          <TabsTrigger value="PART" className="text-xs h-7">Spare Parts</TabsTrigger>
          <TabsTrigger value="ACCESSORY" className="text-xs h-7">Accessories</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="mt-3">
        <DataTable
          columns={[
            {
              key: "thumb",
              header: "",
              className: "w-14",
              render: (p) => (
                <ImagePlaceholder kind={tab === "PART" ? "part" : "accessory"} className="h-8 w-10" />
              ),
            },
            {
              key: "name",
              header: "Name",
              render: (p) => (
                <div className="min-w-0">
                  <p className="font-medium text-slate-800 truncate max-w-52">{p.name}</p>
                  {p.subCategory && <p className="text-[11px] text-muted-foreground">{p.subCategory}</p>}
                </div>
              ),
            },
            { key: "sku", header: "SKU", render: (p) => <span className="font-mono text-xs">{p.sku}</span> },
            { key: "brand", header: "Brand", render: (p) => <span className="text-xs">{p.brand ?? "—"}</span> },
            {
              key: "stock",
              header: "Stock",
              render: (p) => (
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold tabular-nums">
                    {p.stock}
                    <span className="text-[11px] font-normal text-muted-foreground"> {p.unit}</span>
                  </span>
                  <StatusBadge value={stockStatus(p)} />
                </div>
              ),
            },
            {
              key: "sellingPrice",
              header: "Selling Price",
              render: (p) => {
                const final = productFinalPrice(p);
                const hasDiscount = p.discountType !== "NONE" && p.discountValue > 0;
                return (
                  <div className="text-xs">
                    <span className="font-medium">{formatNPR(final)}</span>
                    {hasDiscount && (
                      <span className="ml-1.5 text-[11px] text-muted-foreground line-through">
                        {formatNPR(p.sellingPrice)}
                      </span>
                    )}
                  </div>
                );
              },
            },
            ...(seeCost
              ? [
                  {
                    key: "costPrice",
                    header: "Cost Price",
                    render: (p: Product) => <span className="text-xs">{formatNPR(p.costPrice)}</span>,
                  },
                  {
                    key: "stockValue",
                    header: "Stock Value",
                    render: (p: Product) => (
                      <span className="text-xs font-medium">{formatNPR(p.stock * p.costPrice)}</span>
                    ),
                  },
                ]
              : []),
            { key: "status", header: "Status", render: (p) => <StatusBadge value={p.status} /> },
            {
              key: "actions",
              header: "",
              className: "text-right w-44",
              render: (p) => (
                <div className="flex items-center justify-end gap-0.5" onClick={(e) => e.stopPropagation()}>
                  <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => navigate("product-details", { id: p.id })}>
                    View
                  </Button>
                  {canManage && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() => {
                        setEditing(p);
                        setFormOpen(true);
                      }}
                    >
                      <Pencil className="h-3 w-3 mr-1" /> Edit
                    </Button>
                  )}
                  {can(user, "adjust_stock") && (
                    <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setAdjusting(p)}>
                      <ScanLine className="h-3 w-3 mr-1" /> Adjust
                    </Button>
                  )}
                </div>
              ),
            },
          ]}
          rows={items}
          loading={isLoading}
          searchable
          searchPlaceholder="Search name, SKU or barcode..."
          pageSize={12}
          emptyMessage={all.length === 0 ? `No ${tab === "PART" ? "spare parts" : "accessories"} yet` : "No items match the current filters"}
          emptyAction={
            all.length === 0 && canManage ? (
              <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => { setEditing(null); setFormOpen(true); }}>
                <Plus className="h-3.5 w-3.5 mr-1.5" /> Add {tab === "PART" ? "spare part" : "accessory"}
              </Button>
            ) : undefined
          }
          toolbar={
            <>
              {canManage && (
                <Button size="sm" className="h-8 text-xs" onClick={() => { setEditing(null); setFormOpen(true); }}>
                  <Plus className="h-3.5 w-3.5 mr-1.5" /> Add {tab === "PART" ? "Spare Part" : "Accessory"}
                </Button>
              )}
              <Select value={brandFilter} onValueChange={setBrandFilter}>
                <SelectTrigger className="h-8 w-36 text-xs"><SelectValue placeholder="Brand" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all" className="text-xs">All brands</SelectItem>
                  {brands.map((b) => (
                    <SelectItem key={b} value={b} className="text-xs">{b}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={stockFilter} onValueChange={setStockFilter}>
                <SelectTrigger className="h-8 w-36 text-xs"><SelectValue placeholder="Stock" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all" className="text-xs">All stock levels</SelectItem>
                  <SelectItem value="IN_STOCK" className="text-xs">In stock</SelectItem>
                  <SelectItem value="LOW_STOCK" className="text-xs">Low stock</SelectItem>
                  <SelectItem value="OUT_OF_STOCK" className="text-xs">Out of stock</SelectItem>
                </SelectContent>
              </Select>
              {seeCost && (suppliersQ.data?.items.length ?? 0) > 0 && (
                <Select value={supplierFilter} onValueChange={setSupplierFilter}>
                  <SelectTrigger className="h-8 w-40 text-xs"><SelectValue placeholder="Supplier" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all" className="text-xs">All suppliers</SelectItem>
                    {(suppliersQ.data?.items ?? []).map((s) => (
                      <SelectItem key={s.id} value={s.id} className="text-xs">{s.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              {(brandFilter !== "all" || stockFilter !== "all" || supplierFilter !== "all") && clearFilters}
            </>
          }
          onRowClick={(p) => navigate("product-details", { id: p.id })}
        />
      </div>

      <ProductFormDialog
        open={formOpen}
        product={editing}
        defaultCategory={tab}
        onOpenChange={setFormOpen}
        onSaved={() => {
          // queries invalidated inside dialog via queryKey prefixes
        }}
      />
      <StockAdjustDialog open={!!adjusting} product={adjusting} onOpenChange={(o) => !o && setAdjusting(null)} />
    </div>
  );
}
