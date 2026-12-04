"use client";

// Parts & Accessories inventory with tabs, stats, filters and product table.

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, qs } from "@/lib/api";
import { useAuth, useNav } from "@/lib/store";
import { formatNPR } from "@/lib/format";
import type { InventoryItemListResponse, Product, Supplier } from "@/lib/types";
import { inventoryListToProduct } from "@/lib/inventory";
import { pageItems, pageTotal, type PagedList } from "@/lib/pagination";
import { DataTable } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { ImagePlaceholder } from "@/components/shared/image-placeholder";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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

interface ProductStatistics {
  totalSpareParts: number;
  stockValue: number;
  lowStock: number;
  outOfStock: number;
}

const PAGE_SIZE = 12;

export function InventoryView() {
  const navigate = useNav((s) => s.navigate);
  const user = useAuth((s) => s.user);
  const canManage = user?.role === "ADMIN" || user?.role === "SERVICE";
  const [tab, setTab] = useState<"SPARE_PART" | "ACCESSORY">("SPARE_PART");
  const [brandFilter, setBrandFilter] = useState("all");
  const [stockFilter, setStockFilter] = useState("all");
  const [supplierFilter, setSupplierFilter] = useState("all");
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [adjusting, setAdjusting] = useState<Product | null>(null);

  const { data, isLoading, isError: listFailed, error: listError } = useQuery({
    queryKey: ["products", tab, page, brandFilter, stockFilter, supplierFilter, search],
    queryFn: () =>
      api.get<PagedList<InventoryItemListResponse>>(
        `/api/inventory${qs({
          itemType: tab,
          brand: brandFilter === "all" ? undefined : brandFilter,
          supplierId: supplierFilter === "all" ? undefined : supplierFilter,
          lowStockOnly: stockFilter === "LOW_STOCK" ? "true" : undefined,
          inStockOnly: stockFilter === "IN_STOCK" ? "true" : undefined,
          outOfStockOnly: stockFilter === "OUT_OF_STOCK" ? "true" : undefined,
          search: search.trim(),
          page,
          size: PAGE_SIZE,
        })}`
      ),
  });

  const brandsQ = useQuery({
    queryKey: ["inventory-brands", tab],
    queryFn: () =>
      api.get<Record<string, string>>(`/api/inventory/brands${qs({ itemType: tab })}`),
  });

  const { data: stats, isError: statsFailed, error: statsError } = useQuery({
    queryKey: ["products", "statistics", tab],
    queryFn: () => api.get<ProductStatistics>(`/api/statistics/inventory${qs({ itemType: tab })}`),
  });

const suppliersQ = useQuery({
  queryKey: ["suppliers"],
  queryFn: () =>
    api.get<{
      content: Supplier[];
      totalPages: number;
      totalElements: number;
      number: number;
      size: number;
    }>("/api/suppliers"),
});

  const items = pageItems(data);
  const totalItems = pageTotal(data);
  const hasFilters =
    brandFilter !== "all" ||
    stockFilter !== "all" ||
    supplierFilter !== "all" ||
    search.trim() !== "";

  const clearFilters = (
    <Button
      variant="ghost"
      size="sm"
      className="h-8 text-xs"
      onClick={() => {
        setBrandFilter("all");
        setStockFilter("all");
        setSupplierFilter("all");
        setPage(0);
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

      {statsFailed && (
        <p role="alert" className="mb-3 text-xs text-red-600">
          Could not load inventory statistics{statsError instanceof Error ? `: ${statsError.message}` : "."}
        </p>
      )}
      {listFailed && (
        <p role="alert" className="mb-3 text-xs text-red-600">
          Could not load inventory items{listError instanceof Error ? `: ${listError.message}` : "."}
        </p>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <StatCard label={tab === "SPARE_PART" ? "Total Spare Parts" : "Total Accessories"} value={stats?.totalSpareParts ?? "—"} icon={Package} />
        <StatCard label="Stock Value (cost)" value={stats ? formatNPR(stats.stockValue) : "—"} icon={Wallet} tone="brand" hint="Stock qty × cost price" />
        <StatCard label="Low Stock" value={stats?.lowStock ?? "—"} icon={AlertTriangle} tone={(stats?.lowStock ?? 0) > 0 ? "warning" : "default"} hint="At or below min level" />
        <StatCard label="Out of Stock" value={stats?.outOfStock ?? "—"} icon={PackageX} tone={(stats?.outOfStock ?? 0) > 0 ? "danger" : "success"} hint="Needs restocking" />
      </div>

      <Tabs value={tab} onValueChange={(v) => { setTab(v as "SPARE_PART" | "ACCESSORY"); setBrandFilter("all"); setPage(0); }} className="space-y-3">
        <TabsList className="h-8">
          <TabsTrigger value="SPARE_PART" className="text-xs h-7">Spare Parts</TabsTrigger>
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
                <ImagePlaceholder kind={tab === "SPARE_PART" ? "part" : "accessory"} className="h-8 w-10" />
              ),
            },
            {
              key: "name",
              header: "Name",
              render: (p) => (
                <div className="min-w-0">
                  <p className="font-medium text-slate-800 truncate max-w-52">{p.name}</p>
                </div>
              ),
            },
            { key: "sku", header: "SKU", render: (p) => <span className="font-mono text-xs">{p.sku}</span> },
            { key: "brandName", header: "Brand", render: (p) => <span className="text-xs">{p.brandName ?? "—"}</span> },
            {
              key: "size",
              header: "Size",
              render: (p) => <span className="text-xs">{p.size ?? "—"}</span>,
            },
            {
              key: "stock",
              header: "Stock",
              render: (p) => (
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold tabular-nums">
                    {p.qtyOnHand}
                    <span className="text-[11px] font-normal text-muted-foreground"> pcs</span>
                  </span>
                  <StatusBadge value={p.statusCategories[0] ?? "IN_STOCK"} />
                </div>
              ),
            },
            {
              key: "sellingPrice",
              header: "Selling Price",
              render: (p) => <span className="text-xs font-medium">{formatNPR(p.sellingPrice)}</span>,
            },
            {
              key: "costPrice",
              header: "Cost Price",
              render: (p) => <span className="text-xs">{formatNPR(p.costPrice)}</span>,
            },
            {
              key: "stockValue",
              header: "Stock Value",
              render: (p) => (
                <span className="text-xs font-medium">{formatNPR(p.stockValue)}</span>
              ),
            },
            {
              key: "statusCategories",
              header: "Status",
              render: (p) => <StatusBadge value={p.statusCategories[0] ?? "IN_STOCK"} />,
            },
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
                    <>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs"
                        onClick={() => {
                          setEditing(inventoryListToProduct(p));
                          setFormOpen(true);
                        }}
                      >
                        <Pencil className="h-3 w-3 mr-1" /> Edit
                      </Button>
                      <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setAdjusting(inventoryListToProduct(p))}>
                        <ScanLine className="h-3 w-3 mr-1" /> Adjust
                      </Button>
                    </>
                  )}
                </div>
              ),
            },
          ]}
          rows={items}
          loading={isLoading}
          searchable
          searchValue={search}
          onSearchChange={(value) => { setSearch(value); setPage(0); }}
          searchPlaceholder="Search name, SKU or barcode..."
          pageSize={PAGE_SIZE}
          serverPagination={{ page, pageSize: PAGE_SIZE, totalItems, onPageChange: setPage }}
          emptyMessage={
            canManage && totalItems === 0 && !hasFilters
              ? `No ${tab === "SPARE_PART" ? "spare parts" : "accessories"} yet`
              : "No items match the current filters"
          }
          emptyAction={
            canManage && totalItems === 0 && !hasFilters ? (
              <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => { setEditing(null); setFormOpen(true); }}>
                <Plus className="h-3.5 w-3.5 mr-1.5" /> Add {tab === "SPARE_PART" ? "spare part" : "accessory"}
              </Button>
            ) : undefined
          }
          toolbar={
            <>
              {canManage && (
                <Button size="sm" className="h-8 text-xs" onClick={() => { setEditing(null); setFormOpen(true); }}>
                  <Plus className="h-3.5 w-3.5 mr-1.5" /> Add {tab === "SPARE_PART" ? "Spare Part" : "Accessory"}
                </Button>
              )}
              <Select value={brandFilter} onValueChange={(value) => { setBrandFilter(value); setPage(0); }}>
                <SelectTrigger className="h-8 w-36 text-xs"><SelectValue placeholder="Brand" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all" className="text-xs">All brands</SelectItem>
                  {Object.entries(brandsQ.data ?? {}).map(([slug, name]) => (
                    <SelectItem key={slug} value={slug} className="text-xs">{name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={stockFilter} onValueChange={(value) => { setStockFilter(value); setPage(0); }}>
                <SelectTrigger className="h-8 w-36 text-xs"><SelectValue placeholder="Stock" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all" className="text-xs">All stock levels</SelectItem>
                  <SelectItem value="IN_STOCK" className="text-xs">In stock</SelectItem>
                  <SelectItem value="LOW_STOCK" className="text-xs">Low stock</SelectItem>
                  <SelectItem value="OUT_OF_STOCK" className="text-xs">Out of stock</SelectItem>
                </SelectContent>
              </Select>
              <Select value={supplierFilter} onValueChange={(value) => { setSupplierFilter(value); setPage(0); }}>
                <SelectTrigger className="h-8 w-40 text-xs"><SelectValue placeholder="Supplier" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all" className="text-xs">All suppliers</SelectItem>
                  {(suppliersQ.data?.content ?? []).map((s) => (
  <SelectItem key={s.id} value={s.id} className="text-xs">
    {s.name}
  </SelectItem>
))}
                </SelectContent>
              </Select>
              {(brandFilter !== "all" || stockFilter !== "all" || supplierFilter !== "all") && clearFilters}
            </>
          }
          onRowClick={(p) => navigate("product-details", { id: p.id })}
        />
      </div>

      {canManage && (
        <ProductFormDialog
          open={formOpen}
          product={editing}
          defaultCategory={tab}
          onOpenChange={setFormOpen}
        />
      )}
      {canManage && adjusting && (
        <StockAdjustDialog
          open
          product={adjusting}
          onOpenChange={(o) => !o && setAdjusting(null)}
        />
      )}
    </div>
  );
}
