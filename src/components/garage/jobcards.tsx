
"use client";

// Job Cards — full register with filters.

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, qs } from "@/lib/api";
import { useAuth, useNav } from "@/lib/store";
import { DataTable } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { PageHeader } from "@/components/shared/page-header";
import { formatNPR, formatDate, humanize } from "@/lib/format";
import { JOB_STATUSES } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FilePlus2, Search } from "lucide-react";

type JobCardApiRow = {
  id: string;
  jobCardNo: string;
  status: string;
  customerName: string;
  customerPhone: string;
  bikeBrand: string;
  bikeModel: string;
  bikeRegNo: string | null;
  technicianName: string | null;
  createdAt?: string | null;
  serviceType?: string | null;
  total?: number | null;
};

type JobCardPage = {
  content: JobCardApiRow[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
};

type JobCardRow = {
  id: string;
  number: string;
  date: string;
  customerName: string;
  customerPhone: string;
  bikeBrand: string;
  bikeModel: string;
  bikeRegNo: string | null;
  serviceType: string;
  technicianName: string | null;
  status: string;
  total: number | null;
};

export function JobCardsView() {
  const navigate = useNav((s) => s.navigate);
  const user = useAuth((s) => s.user);
  const canManage = user?.role === "ADMIN" || user?.role === "SERVICE";

  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [status, setStatus] = useState("all");
  const [technicianId, setTechnicianId] = useState("all");

  const statusFilter = status === "all" ? "" : status;
  const techFilter = technicianId === "all" ? "" : technicianId;

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(search);
    }, 300);

    return () => clearTimeout(timer);
  }, [search]);

  // Job card list
  const { data, isLoading, isError, error } = useQuery({
    queryKey: [
      "job-cards",
      "list",
      {
        status: statusFilter,
        technicianId: techFilter,
        search: debounced,
      },
    ],
    queryFn: () =>
      api.get<JobCardPage>(
        `/api/job-cards${qs({
          status: statusFilter,
          technicianId: techFilter,
          search: debounced,
        })}`
      ),
  });

  // Technicians
  const { data: techData } = useQuery({
    queryKey: ["technicians"],
    queryFn: () =>
      api.get<{
        content: {
          id: string;
          fullName: string;
        }[];
      }>("/api/technicians"),
    retry: false,
  });

  const technicians = useMemo(
    () => techData?.content ?? [],
    [techData]
  );

  // Map backend response to table rows
  const rows = useMemo<JobCardRow[]>(
    () =>
      (data?.content ?? []).map((j) => ({
        id: j.id,
        number: j.jobCardNo,
        date: j.createdAt ?? "",
        customerName: j.customerName,
        customerPhone: j.customerPhone,
        bikeBrand: j.bikeBrand,
        bikeModel: j.bikeModel,
        bikeRegNo: j.bikeRegNo,
        serviceType: j.serviceType ?? "",
        technicianName: j.technicianName,
        status: j.status,
        total: j.total ?? null,
      })),
    [data]
  );

  return (
    <div>
      <PageHeader
        title="Job Cards"
        description="Workshop job card register — every service visit on record"
        actions={canManage ? (
          <Button
            size="sm"
            className="h-8 text-xs bg-orange-600 hover:bg-orange-700 text-white"
            onClick={() =>
              navigate("jobcard-details", { id: "new" })
            }
          >
            <FilePlus2 className="h-3.5 w-3.5 mr-1.5" />
            Create Job Card
          </Button>
        ) : undefined}
      />

      {/* Filters */}
      <div className="flex items-end gap-2 flex-wrap mb-3">
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search number, reg, engine, customer..."
            className="pl-8 h-8 text-sm bg-white"
          />
        </div>

        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="h-8 w-40 text-xs">
            <SelectValue placeholder="All statuses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all" className="text-xs">
              All statuses
            </SelectItem>
            {JOB_STATUSES.map((s) => (
              <SelectItem key={s} value={s} className="text-xs">
                {humanize(s)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={technicianId} onValueChange={setTechnicianId}>
          <SelectTrigger className="h-8 w-44 text-xs">
            <SelectValue placeholder="All technicians" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all" className="text-xs">
              All technicians
            </SelectItem>
            {technicians.map((t) => (
              <SelectItem key={t.id} value={t.id} className="text-xs">
                {t.fullName}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

      </div>

      {/* Job card table */}
      <DataTable<JobCardRow>
        columns={[
          {
            key: "number",
            header: "Number",
            render: (j) => (
              <span className="font-mono text-xs font-medium text-slate-800">
                {j.number}
              </span>
            ),
          },
          {
            key: "date",
            header: "Date",
            render: (j) => (
              <span className="text-xs">
                {j.date ? formatDate(j.date) : "—"}
              </span>
            ),
          },
          {
            key: "customer",
            header: "Customer",
            render: (j) => (
              <div>
                <p className="font-medium text-slate-800 text-xs">
                  {j.customerName || "—"}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {j.customerPhone || "—"}
                </p>
              </div>
            ),
          },
          {
            key: "motorcycle",
            header: "Motorcycle",
            render: (j) => (
              <div>
                <p className="text-xs text-slate-700">
                  {[j.bikeBrand, j.bikeModel].filter(Boolean).join(" ") || "—"}
                </p>
                {j.bikeRegNo && (
                  <p className="text-[10px] text-muted-foreground">
                    Reg: {j.bikeRegNo}
                  </p>
                )}
              </div>
            ),
          },
          {
            key: "serviceType",
            header: "Service Type",
            render: (j) => (
              <span className="text-xs">
                {j.serviceType ? humanize(j.serviceType) : "—"}
              </span>
            ),
          },
          {
            key: "technicianName",
            header: "Technician",
            render: (j) => (
              <span className="text-xs">
                {j.technicianName ?? "Unassigned"}
              </span>
            ),
          },
          {
            key: "status",
            header: "Status",
            render: (j) => <StatusBadge value={j.status} />,
          },
          {
            key: "total",
            header: "Total",
            className: "text-right",
            render: (j) => (
              <span className="text-xs tabular-nums font-medium">
                {j.total != null ? formatNPR(j.total) : "—"}
              </span>
            ),
          },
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
        emptyMessage={
          isError
            ? error instanceof Error
              ? error.message
              : "Unable to load job cards"
            : "No job cards match the current filters"
        }
        emptyAction={
          <Button
            size="sm"
            variant="outline"
            className="h-8 text-xs"
            onClick={() =>
              navigate("jobcard-details", { id: "new" })
            }
          >
            <FilePlus2 className="h-3.5 w-3.5 mr-1.5" />
            Create job card
          </Button>
        }
        onRowClick={(j) =>
          navigate("jobcard-details", { id: j.id })
        }
      />
    </div>
  );
}
