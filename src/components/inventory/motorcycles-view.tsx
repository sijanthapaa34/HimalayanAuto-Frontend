"use client";

// Individual motorcycle unit tracking — showroom floor inventory.

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useNav, useAuth } from "@/lib/store";
import { canViewCost } from "@/lib/permissions";
import { formatNPR, humanize } from "@/lib/format";
import type { Motorcycle } from "@/lib/types";
import { MOTORCYCLE_STATUSES } from "@/lib/types";
import { DataTable } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Bike, CheckCircle2, Lock, BadgeCheck, Plus, Pencil } from "lucide-react";
import { MotorcycleFormDialog } from "./motorcycle-form";

export function MotorcyclesView() {
  const navigate = useNav((s) => s.navigate);
  const user = useAuth((s) => s.user);
  const seeCost = canViewCost(user);
  const canManage = user?.role === "ADMIN" || user?.role === "SERVICE";

  const [brandFilter, setBrandFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Motorcycle | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["motorcycles"],
    queryFn: () => api.get<{ items: Motorcycle[] }>("/api/motorcycles"),
  });

  const all = data?.items ?? [];

  const brands = useMemo(
    () => Array.from(new Set(all.map((m) => m.brand).filter(Boolean))) as string[],
    [all]
  );

  const items = useMemo(
    () =>
      all.filter((m) => {
        if (brandFilter !== "all" && m.brand !== brandFilter) return false;
        if (statusFilter !== "all" && m.status !== statusFilter) return false;
        return true;
      }),
    [all, brandFilter, statusFilter]
  );

  const stats = useMemo(
    () => ({
      total: all.length,
      inStock: all.filter((m) => m.status === "IN_STOCK").length,
      reserved: all.filter((m) => m.status === "RESERVED").length,
      sold: all.filter((m) => m.status === "SOLD" || m.status === "DELIVERED").length,
    }),
    [all]
  );

  return (
    <div>
      <PageHeader
        title="Motorcycle Inventory"
        description="Track every individual unit by VIN — from arrival in transit to delivery"
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <StatCard label="Total Units" value={stats.total} icon={Bike} />
        <StatCard label="In Stock" value={stats.inStock} icon={CheckCircle2} tone="success" hint="Available for sale" />
        <StatCard label="Reserved" value={stats.reserved} icon={Lock} tone="warning" hint="Booked by customers" />
        <StatCard label="Sold / Delivered" value={stats.sold} icon={BadgeCheck} tone="brand" />
      </div>

      <DataTable
        columns={[
          {
            key: "model",
            header: "Model",
            render: (m) => (
              <div className="min-w-0">
                <p className="font-medium text-slate-800 truncate">
                  {m.brand} {m.model} <span className="font-normal text-muted-foreground">{m.year}</span>
                </p>
                {m.variant && <p className="text-[11px] text-muted-foreground">{m.variant}</p>}
              </div>
            ),
          },
          { key: "color", header: "Color", render: (m) => <span className="text-xs">{m.color}</span> },
          { key: "vin", header: "VIN / Chassis", render: (m) => <span className="font-mono text-xs">{m.vin}</span> },
          { key: "engineNumber", header: "Engine No.", render: (m) => <span className="font-mono text-xs">{m.engineNumber}</span> },
          { key: "regNumber", header: "Reg. No.", render: (m) => <span className="font-mono text-xs">{m.regNumber ?? "—"}</span> },
          { key: "status", header: "Status", render: (m) => <StatusBadge value={m.status} /> },
          {
            key: "sellingPrice",
            header: "Selling Price",
            render: (m) => {
              const final = m.sellingPrice - (m.discount || 0);
              return (
                <div className="text-xs">
                  <span className="font-medium">{formatNPR(final)}</span>
                  {(m.discount || 0) > 0 && (
                    <span className="ml-1.5 text-[11px] text-muted-foreground line-through">{formatNPR(m.sellingPrice)}</span>
                  )}
                </div>
              );
            },
          },
          ...(seeCost
            ? [
                {
                  key: "costPrice",
                  header: "Cost",
                  render: (m: Motorcycle) => <span className="text-xs">{formatNPR(m.costPrice)}</span>,
                },
              ]
            : []),
          { key: "location", header: "Location", render: (m) => <span className="text-xs">{m.location ?? "—"}</span> },
          {
            key: "actions",
            header: "",
            className: "text-right w-28",
            render: (m) => (
              <div className="flex items-center justify-end gap-0.5" onClick={(e) => e.stopPropagation()}>
                <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => navigate("motorcycle-details", { id: m.id })}>
                  View
                </Button>
                {canManage && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => {
                      setEditing(m);
                      setFormOpen(true);
                    }}
                  >
                    <Pencil className="h-3 w-3 mr-1" /> Edit
                  </Button>
                )}
              </div>
            ),
          },
        ]}
        rows={items}
        loading={isLoading}
        searchable
        searchPlaceholder="Search model, VIN, engine or reg no..."
        pageSize={12}
        emptyMessage={all.length === 0 ? "No motorcycles in inventory yet" : "No units match the current filters"}
        emptyAction={
          all.length === 0 && canManage ? (
            <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => { setEditing(null); setFormOpen(true); }}>
              <Plus className="h-3.5 w-3.5 mr-1.5" /> Add first motorcycle
            </Button>
          ) : undefined
        }
        toolbar={
          <>
            {canManage && (
              <Button size="sm" className="h-8 text-xs" onClick={() => { setEditing(null); setFormOpen(true); }}>
                <Plus className="h-3.5 w-3.5 mr-1.5" /> Add Motorcycle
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
            <Select value={statusFilter} onValueChange={setStatusFilter}>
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

      <MotorcycleFormDialog open={formOpen} motorcycle={editing} onOpenChange={setFormOpen} />
    </div>
  );
}
