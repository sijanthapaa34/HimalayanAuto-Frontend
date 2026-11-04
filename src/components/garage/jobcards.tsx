"use client";

// Job Cards — full register with filters.

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, qs } from "@/lib/api";
import { useNav, useAuth } from "@/lib/store";
import { DataTable } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { PageHeader } from "@/components/shared/page-header";
import { bikeLine } from "./helpers";
import { formatNPR, formatDate, humanize } from "@/lib/format";
import { JOB_STATUSES } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FilePlus2, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import type { JobCard } from "@/lib/types";

/** List row shape returned by GET /api/jobcards (customer/motorcycle are narrowed selects). */
type JobCardRow = Omit<JobCard, "customer" | "motorcycle"> & {
  customer?: { id: string; name: string; phone: string } | null;
  motorcycle?: { id: string; brand: string; model: string; color: string; regNumber?: string | null } | null;
  _count?: { parts: number };
}

type GeneratedFilter = "" | "1" | "0";

export function JobCardsView() {
  const navigate = useNav((s) => s.navigate);
  const user = useAuth((s) => s.user);
  const canManage = user?.role === "ADMIN" || user?.role === "SERVICE";

  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [status, setStatus] = useState("");
  const [technicianId, setTechnicianId] = useState("");
  const [generated, setGenerated] = useState<GeneratedFilter>("");

  const statusFilter = status === "all" ? "" : status;
  const techFilter = technicianId === "all" ? "" : technicianId;

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  const { data, isLoading } = useQuery({
    queryKey: ["jobcards", "list", { status: statusFilter, technicianId: techFilter, generated, search: debounced }],
    queryFn: () =>
      api.get<{ items: JobCardRow[] }>(
        `/api/jobcards${qs({ status: statusFilter, technicianId: techFilter, generated, search: debounced })}`
      ),
  });

  const { data: techData } = useQuery({
    queryKey: ["technicians"],
    queryFn: () => api.get<{ items: { id: string; name: string; role: string }[] }>("/api/technicians"),
    enabled: canManage,
    retry: false,
  });
  const technicians = useMemo(() => techData?.items ?? [], [techData]);

  const rows = useMemo(() => data?.items ?? [], [data]);

  return (
    <div>
      <PageHeader
        title="Job Cards"
        description="Workshop job card register — every service visit on record"
        actions={
          canManage && (
            <Button
              size="sm"
              className="h-8 text-xs bg-orange-600 hover:bg-orange-700 text-white"
              onClick={() => navigate("jobcard-details", { id: "new" })}
            >
              <FilePlus2 className="h-3.5 w-3.5 mr-1.5" /> Create Job Card
            </Button>
          )
        }
      />

      {/* Filters */}
      <div className="flex items-end gap-2 flex-wrap mb-3">
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search number, reg, chassis, customer..."
            className="pl-8 h-8 text-sm bg-white"
          />
        </div>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="h-8 w-40 text-xs">
            <SelectValue placeholder="All statuses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all" className="text-xs">All statuses</SelectItem>
            {JOB_STATUSES.map((s) => (
              <SelectItem key={s} value={s} className="text-xs">
                {humanize(s)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {canManage && (
          <Select value={technicianId} onValueChange={setTechnicianId}>
            <SelectTrigger className="h-8 w-44 text-xs">
              <SelectValue placeholder="All technicians" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs">All technicians</SelectItem>
              {technicians.map((t) => (
                <SelectItem key={t.id} value={t.id} className="text-xs">
                  {t.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <div className="flex items-center rounded-md border overflow-hidden h-8">
          {(
            [
              { v: "", label: "All" },
              { v: "1", label: "Auto-generated" },
              { v: "0", label: "Manual" },
            ] as { v: GeneratedFilter; label: string }[]
          ).map((opt) => (
            <button
              key={opt.v}
              type="button"
              className={cn(
                "px-3 h-full text-xs transition-colors",
                generated === opt.v ? "bg-orange-600 text-white" : "bg-white text-slate-600 hover:bg-slate-50"
              )}
              onClick={() => setGenerated(opt.v)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <DataTable<JobCardRow>
        columns={[
          { key: "number", header: "Number", render: (j) => <span className="font-mono text-xs font-medium text-slate-800">{j.number}</span> },
          { key: "date", header: "Date", render: (j) => <span className="text-xs">{formatDate(j.date)}</span> },
          {
            key: "customer",
            header: "Customer",
            render: (j) => (
              <div>
                <p className="font-medium text-slate-800 text-xs">{j.customer?.name ?? "—"}</p>
                <p className="text-[11px] text-muted-foreground">{j.customer?.phone}</p>
              </div>
            ),
          },
          {
            key: "motorcycle",
            header: "Motorcycle",
            render: (j) => (
              <div>
                <p className="text-xs text-slate-700">{bikeLine(j)}</p>
                {!j.motorcycle && (j.bikeBrand || j.bikeRegNumber) && (
                  <p className="text-[10px] text-muted-foreground">manual entry</p>
                )}
              </div>
            ),
          },
          { key: "serviceType", header: "Service Type", render: (j) => <span className="text-xs">{humanize(j.serviceType)}</span> },
          {
            key: "technicianName",
            header: "Technician",
            render: (j) => <span className="text-xs">{j.technicianName ?? "Unassigned"}</span>,
          },
          { key: "status", header: "Status", render: (j) => <StatusBadge value={j.status} /> },
          { key: "total", header: "Total", className: "text-right", render: (j) => <span className="text-xs tabular-nums font-medium">{formatNPR(j.total)}</span> },
          {
            key: "actions",
            header: "",
            className: "text-right w-20",
            render: (j) => (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-xs"
                onClick={(e) => {
                  e.stopPropagation();
                  navigate("jobcard-details", { id: j.id });
                }}
              >
                View
              </Button>
            ),
          },
        ]}
        rows={rows}
        loading={isLoading}
        pageSize={12}
        emptyMessage="No job cards match the current filters"
        emptyAction={
          canManage ? (
            <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => navigate("jobcard-details", { id: "new" })}>
              <FilePlus2 className="h-3.5 w-3.5 mr-1.5" /> Create job card
            </Button>
          ) : undefined
        }
        onRowClick={(j) => navigate("jobcard-details", { id: j.id })}
      />
    </div>
  );
}
