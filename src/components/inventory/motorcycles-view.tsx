"use client";

// Individual motorcycle unit tracking — showroom floor inventory.

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, qs } from "@/lib/api";
import { catalogApi } from "@/lib/api/catalog";
import { catalogApi } from "@/lib/api/catalog";
import { useAuth, useNav } from "@/lib/store";
import { formatNPR, humanize } from "@/lib/format";
import type { Motorcycle } from "@/lib/types";
import { MOTORCYCLE_STATUSES } from "@/lib/types";
import { pageItems, pageTotal, type PagedList } from "@/lib/pagination";
import { DataTable } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Bike, CheckCircle2, Lock, BadgeCheck, Truck, Plus, Pencil } from "lucide-react";
import { MotorcycleFormDialog } from "./motorcycle-form";
import { toast } from "sonner";

interface MotorcycleStatistics {
  totalUnits: number;
  inStock: number;
  reserved: number;
  sold: number;
  delivered: number;
}

interface MotorcycleListItem {
  id: string;
  stockId: string;
  modelName: string;
  color: string;
  vin: string;
  engineNo: string;
  regNo: string | null;
  status: string;
  sellingPrice: number;
  costPrice: number;
}

const PAGE_SIZE = 20;

export function MotorcyclesView() {
  const navigate = useNav((s) => s.navigate);
  const user = useAuth((s) => s.user);
  const canEdit = user?.role === "ADMIN" || user?.role === "SERVICE";
  const [brandFilter, setBrandFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Motorcycle | null>(null);
  const [loadingEditId, setLoadingEditId] = useState<string | null>(null);

  const { data, isLoading, isError: listFailed, error: listError } = useQuery({
    queryKey: ["motorcycles", page, brandFilter, statusFilter, search],
    queryFn: () =>
      api.get<PagedList<MotorcycleListItem>>(
        `/api/motorcycles${qs({
          brand: brandFilter === "all" ? undefined : brandFilter,
          status: statusFilter === "all" ? undefined : statusFilter,
          search: search.trim(),
          page,
          size: PAGE_SIZE,
        })}`
      ),
  });

  const { data: stats, isError: statsFailed, error: statsError } = useQuery({
    queryKey: ["motorcycles", "statistics"],
    queryFn: () => api.get<MotorcycleStatistics>("/api/statistics/motorcycle"),
  });

  const brandsQ = useQuery({
    queryKey: ["catalog", "brands"],
    queryFn: catalogApi.brands,
  });

  const items = pageItems(data);
  const totalItems = pageTotal(data);
  const hasFilters = brandFilter !== "all" || statusFilter !== "all" || search.trim() !== "";

  async function editMotorcycle(id: string) {
    setLoadingEditId(id);
    try {
      const fullMotorcycle = await api.get<Motorcycle>(`/api/motorcycles/${id}`);
      setEditing(fullMotorcycle);
      setFormOpen(true);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not load motorcycle");
    } finally {
      setLoadingEditId(null);
    }
  }

  return (
    <div>
      <PageHeader
        title="Motorcycle Inventory"
        description="Track every individual unit by VIN — from arrival in transit to delivery"
      />

      {statsFailed && (
        <p role="alert" className="mb-3 text-xs text-red-600">
          Could not load motorcycle statistics{statsError instanceof Error ? `: ${statsError.message}` : "."}
        </p>
      )}
      {listFailed && (
        <p role="alert" className="mb-3 text-xs text-red-600">
          Could not load motorcycles{listError instanceof Error ? `: ${listError.message}` : "."}
        </p>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-4">
        <StatCard label="Total Units" value={stats?.totalUnits ?? "—"} icon={Bike} />
        <StatCard label="In Stock" value={stats?.inStock ?? "—"} icon={CheckCircle2} tone="success" hint="Available for sale" />
        <StatCard label="Reserved" value={stats?.reserved ?? "—"} icon={Lock} tone="warning" hint="Booked by customers" />
        <StatCard label="Sold" value={stats?.sold ?? "—"} icon={BadgeCheck} tone="brand" />
        <StatCard label="Delivered" value={stats?.delivered ?? "—"} icon={Truck} tone="brand" />
      </div>

      <DataTable
        columns={[
          {
            key: "modelName",
            header: "Model",
            render: (m) => (
              <div className="min-w-0">
                <p className="font-medium text-slate-800 truncate">{m.modelName}</p>
                <p className="text-[11px] text-muted-foreground">{m.stockId}</p>
              </div>
            ),
          },
          { key: "color", header: "Color", render: (m) => <span className="text-xs">{m.color}</span> },
          { key: "vin", header: "VIN / Chassis", render: (m) => <span className="font-mono text-xs">{m.vin}</span> },
          { key: "engineNo", header: "Engine No.", render: (m) => <span className="font-mono text-xs">{m.engineNo}</span> },
          { key: "regNo", header: "Reg. No.", render: (m) => <span className="font-mono text-xs">{m.regNo ?? "—"}</span> },
          { key: "status", header: "Status", render: (m) => <StatusBadge value={m.status} /> },
          {
            key: "sellingPrice",
            header: "Selling Price",
            render: (m) => <span className="text-xs font-medium">{formatNPR(m.sellingPrice)}</span>,
          },
          {
            key: "costPrice",
            header: "Cost",
            render: (m) => <span className="text-xs">{formatNPR(m.costPrice)}</span>,
          },
          {
            key: "actions",
            header: "",
            className: "text-right w-28",
            render: (m) => (
              <div className="flex items-center justify-end gap-0.5" onClick={(e) => e.stopPropagation()}>
                <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => navigate("motorcycle-details", { id: m.id })}>
                  View
                </Button>
                {canEdit && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs"
                    disabled={loadingEditId === m.id}
                    onClick={() => void editMotorcycle(m.id)}
                  >
                    <Pencil className="h-3 w-3 mr-1" /> {loadingEditId === m.id ? "Loading" : "Edit"}
                  </Button>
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
        searchPlaceholder="Search model, VIN, engine or reg no..."
        pageSize={PAGE_SIZE}
        serverPagination={{ page, pageSize: PAGE_SIZE, totalItems, onPageChange: setPage }}
        emptyMessage={totalItems === 0 && !hasFilters ? "No motorcycles in inventory yet" : "No units match the current filters"}
        emptyAction={
          canEdit && totalItems === 0 && !hasFilters ? (
            <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => { setEditing(null); setFormOpen(true); }}>
              <Plus className="h-3.5 w-3.5 mr-1.5" /> Add first motorcycle
            </Button>
          ) : undefined
        }
        toolbar={
          <>
            {canEdit && (
              <Button size="sm" className="h-8 text-xs" onClick={() => { setEditing(null); setFormOpen(true); }}>
                <Plus className="h-3.5 w-3.5 mr-1.5" /> Add Motorcycle
              </Button>
            )}
            <Select value={brandFilter} onValueChange={(value) => { setBrandFilter(value); setPage(0); }}>
              <SelectTrigger className="h-8 w-36 text-xs" aria-label="Filter by brand">
                <SelectValue placeholder="Brand" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs">All brands</SelectItem>
                {(brandsQ.data ?? []).map((brand) => (
                  <SelectItem key={brand.slug} value={brand.slug} className="text-xs">{brand.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={statusFilter} onValueChange={(value) => { setStatusFilter(value); setPage(0); }}>
              <SelectTrigger className="h-8 w-40 text-xs"><SelectValue placeholder="Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs">All statuses</SelectItem>
                {MOTORCYCLE_STATUSES.map((s) => (
                  <SelectItem key={s} value={s} className="text-xs">{humanize(s)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </>
        }
        onRowClick={(m) => navigate("motorcycle-details", { id: m.id })}
      />

      {formOpen && (
        <MotorcycleFormDialog open motorcycle={editing} onOpenChange={setFormOpen} />
      )}
    </div>
  );
}
