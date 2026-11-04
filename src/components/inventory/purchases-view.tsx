"use client";

// Purchase orders list.

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useNav, useAuth } from "@/lib/store";
import { canViewCost } from "@/lib/permissions";
import { formatNPR, formatDate } from "@/lib/format";
import type { Purchase } from "@/lib/types";
import { DataTable } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { Button } from "@/components/ui/button";
import { ShoppingCart, Clock, PackageCheck, Wallet } from "lucide-react";

interface PurchaseRow extends Purchase {
  _count?: { items: number };
}

export function PurchasesView() {
  const navigate = useNav((s) => s.navigate);
  useAuth((s) => s.user); // view itself is role-gated by navigation

  const { data, isLoading } = useQuery({
    queryKey: ["purchases"],
    queryFn: () => api.get<{ items: PurchaseRow[] }>("/api/purchases"),
  });

  const items = data?.items ?? [];
  const pending = items.filter((p) => p.status === "PENDING" || p.status === "PARTIALLY_RECEIVED").length;
  const received = items.filter((p) => p.status === "RECEIVED" || p.status === "COMPLETED").length;
  const unpaid = items.filter((p) => p.paymentStatus !== "PAID" && p.status !== "CANCELLED").length;

  return (
    <div>
      <PageHeader
        title="Purchases"
        description="Supplier orders for motorcycles, parts and accessories"
        actions={
          <Button size="sm" className="h-8 text-xs" onClick={() => navigate("purchase-details", { id: "new" })}>
            <ShoppingCart className="h-3.5 w-3.5 mr-1.5" /> Record Purchase
          </Button>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <StatCard label="Total Orders" value={items.length} icon={ShoppingCart} />
        <StatCard label="Awaiting / Partial" value={pending} icon={Clock} tone={pending > 0 ? "warning" : "default"} hint="Not fully received" />
        <StatCard label="Received" value={received} icon={PackageCheck} tone="success" />
        <StatCard label="Unpaid Orders" value={unpaid} icon={Wallet} tone={unpaid > 0 ? "danger" : "success"} hint="Payment pending" />
      </div>

      <DataTable
        columns={[
          { key: "number", header: "Number", render: (p) => <span className="font-mono text-xs font-medium">{p.number}</span> },
          { key: "supplier", header: "Supplier", render: (p) => <span className="text-xs">{p.supplier?.name ?? "—"}</span> },
          { key: "date", header: "Date", render: (p) => <span className="text-xs whitespace-nowrap">{formatDate(p.date)}</span> },
          { key: "invoiceNumber", header: "Invoice No.", render: (p) => <span className="font-mono text-xs">{p.invoiceNumber ?? "—"}</span> },
          {
            key: "itemsCount",
            header: "Items",
            className: "text-center",
            render: (p) => <span className="text-xs tabular-nums">{p._count?.items ?? p.items?.length ?? 0}</span>,
          },
          {
            key: "total",
            header: "Total",
            className: "text-right",
            render: (p) => <span className="text-xs font-medium">{formatNPR(p.total)}</span>,
          },
          { key: "paymentStatus", header: "Payment", render: (p) => <StatusBadge value={p.paymentStatus} /> },
          { key: "status", header: "Status", render: (p) => <StatusBadge value={p.status} /> },
          {
            key: "actions",
            header: "",
            className: "text-right w-16",
            render: (p) => (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-xs"
                onClick={(e) => {
                  e.stopPropagation();
                  navigate("purchase-details", { id: p.id });
                }}
              >
                View
              </Button>
            ),
          },
        ]}
        rows={items}
        loading={isLoading}
        searchable
        searchPlaceholder="Search number or invoice..."
        pageSize={12}
        emptyMessage="No purchase orders yet"
        emptyAction={
          <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => navigate("purchase-details", { id: "new" })}>
            <ShoppingCart className="h-3.5 w-3.5 mr-1.5" /> Record first purchase
          </Button>
        }
        onRowClick={(p) => navigate("purchase-details", { id: p.id })}
      />
    </div>
  );
}
