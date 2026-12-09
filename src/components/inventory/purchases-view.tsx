
"use client";

// Purchase orders list.

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, qs } from "@/lib/api";
import { useAuth, useNav } from "@/lib/store";
import { formatNPR, formatDate } from "@/lib/format";
import type { PurchaseOrderListRecord } from "@/lib/types";
import type { Supplier } from "@/lib/types";
import { pageItems, pageTotal, type PagedList } from "@/lib/pagination";
import { DataTable } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { Button } from "@/components/ui/button";
import { ShoppingCart, Clock, PackageCheck, Wallet } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PurchaseFormDialog } from "./purchase-form";

interface PurchaseStatistics {
  totalOrders: number;
  pendingOrders: number;
  receivedOrders: number;
  unpaidOrders: number;
}
const PAGE_SIZE = 12;

export function PurchasesView() {
  const navigate = useNav((s) => s.navigate);
  const user = useAuth((s) => s.user);
  const canManage = user?.role === "ADMIN";
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [supplierFilter, setSupplierFilter] = useState("");
  const [createOpen, setCreateOpen] = useState(false);

  const suppliersQuery = useQuery({
    queryKey: ["suppliers"],
    queryFn: () => api.get<PagedList<Supplier>>("/api/suppliers"),
  });

  // Purchase order list
  const {
    data,
    isLoading,
    isError: listFailed,
    error: listError,
  } = useQuery({
    queryKey: ["purchases", page, search, statusFilter, supplierFilter],
    queryFn: () =>
      api.get<PagedList<PurchaseOrderListRecord>>(
        `/api/purchase-orders${qs({
          search: search.trim(),
          status: statusFilter || undefined,
          supplierId: supplierFilter || undefined,
          page,
          size: PAGE_SIZE,
        })}`
      ),
  });

  // Purchase statistics
  const {
    data: stats,
    isError: statsFailed,
    error: statsError,
  } = useQuery({
    queryKey: ["purchases", "statistics"],
    queryFn: () =>
      api.get<PurchaseStatistics>("/api/purchase-orders/statistics"),
  });

  const items = pageItems(data);
  const totalItems = pageTotal(data);

  return (
    <div>
      <PageHeader
        title="Purchases"
        description="Supplier orders for motorcycles, parts and accessories"
        actions={canManage ? (
          <Button
            size="sm"
            className="h-8 text-xs"
            onClick={() => setCreateOpen(true)}
          >
            <ShoppingCart className="h-3.5 w-3.5 mr-1.5" />
            Record Purchase
          </Button>
        ) : undefined}
      />

      {statsFailed && (
        <p role="alert" className="mb-3 text-xs text-red-600">
          Could not load purchase statistics
          {statsError instanceof Error ? `: ${statsError.message}` : "."}
        </p>
      )}

      {listFailed && (
        <p role="alert" className="mb-3 text-xs text-red-600">
          Could not load purchases
          {listError instanceof Error ? `: ${listError.message}` : "."}
        </p>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <StatCard
          label="Total Orders"
          value={stats?.totalOrders ?? 0}
          icon={ShoppingCart}
        />

        <StatCard
          label="Awaiting / Partial"
          value={stats?.pendingOrders ?? 0}
          icon={Clock}
          tone={(stats?.pendingOrders ?? 0) > 0 ? "warning" : "default"}
          hint="Not fully received"
        />

        <StatCard
          label="Received"
          value={stats?.receivedOrders ?? 0}
          icon={PackageCheck}
          tone="success"
        />

        <StatCard
          label="Unpaid Orders"
          value={stats?.unpaidOrders ?? 0}
          icon={Wallet}
          tone={(stats?.unpaidOrders ?? 0) > 0 ? "danger" : "success"}
          hint="Payment pending"
        />
      </div>

      <DataTable
        columns={[
          {
            key: "number",
            header: "Number",
            render: (p) => (
              <span className="font-mono text-xs font-medium">
                {p.poNo}
              </span>
            ),
          },
          {
            key: "supplier",
            header: "Supplier",
            render: (p) => (
              <span className="text-xs">{p.supplierName || "—"}</span>
            ),
          },
          {
            key: "date",
            header: "Date",
            render: (p) => (
              <span className="text-xs whitespace-nowrap">
                {formatDate(p.poDate)}
              </span>
            ),
          },
          {
            key: "invoiceNumber",
            header: "Invoice No.",
            render: (p) => (
              <span className="font-mono text-xs">
                {p.invoiceNo || "—"}
              </span>
            ),
          },
          {
            key: "itemsCount",
            header: "Items",
            className: "text-center",
            render: (p) => (
              <span className="text-xs tabular-nums">
                {p.itemCount}
              </span>
            ),
          },
          {
            key: "total",
            header: "Total",
            className: "text-right",
            render: (p) => (
              <span className="text-xs font-medium">
                {formatNPR(p.grandTotal)}
              </span>
            ),
          },
          {
            key: "paymentStatus",
            header: "Payment",
            render: (p) => (
              <StatusBadge value={p.paymentStatus} />
            ),
          },
          {
            key: "status",
            header: "Status",
            render: (p) => <StatusBadge value={p.status} />,
          },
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
        toolbar={
          <>
            <Select value={statusFilter || "ALL"} onValueChange={(value) => {
              setStatusFilter(value === "ALL" ? "" : value);
              setPage(0);
            }}>
              <SelectTrigger className="h-8 w-40 text-xs">
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                {["ALL", "DRAFT", "SUBMITTED", "APPROVED", "ORDERED", "PARTIAL_RECEIVED", "RECEIVED", "CLOSED", "CANCELLED"].map((status) => (
                  <SelectItem key={status} value={status} className="text-xs">
                    {status === "ALL" ? "All statuses" : status.replaceAll("_", " ")}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={supplierFilter || "ALL"} onValueChange={(value) => {
              setSupplierFilter(value === "ALL" ? "" : value);
              setPage(0);
            }}>
              <SelectTrigger className="h-8 w-44 text-xs">
                <SelectValue placeholder="All suppliers" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL" className="text-xs">All suppliers</SelectItem>
                {pageItems(suppliersQuery.data).map((supplier) => (
                  <SelectItem key={supplier.id} value={supplier.id} className="text-xs">
                    {supplier.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </>
        }
        searchable
        searchValue={search}
        onSearchChange={(value) => {
          setSearch(value);
          setPage(0);
        }}
        searchPlaceholder="Search number or invoice..."
        pageSize={PAGE_SIZE}
        serverPagination={{
          page,
          pageSize: PAGE_SIZE,
          totalItems,
          onPageChange: setPage,
        }}
        emptyMessage={
          totalItems === 0 && search.trim()
            ? "No purchases match your search"
            : "No purchase orders yet"
        }
        emptyAction={
          <Button
            size="sm"
            variant="outline"
            className="h-8 text-xs"
            onClick={() => setCreateOpen(true)}
          >
            <ShoppingCart className="h-3.5 w-3.5 mr-1.5" />
            Record first purchase
          </Button>
        }
        onRowClick={(p) =>
          navigate("purchase-details", { id: p.id })
        }
      />
      <PurchaseFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={(id) => navigate("purchase-details", { id })}
      />
    </div>
  );
}
