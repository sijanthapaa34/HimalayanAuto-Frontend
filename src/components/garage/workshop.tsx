"use client";

// Workshop — today's service board: schedule, active job cards, quick actions.

import { useEffect, useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, qs } from "@/lib/api";
import { useNav, useAuth } from "@/lib/store";
import { DataTable } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { bikeLine } from "./helpers";
import { formatNPR, humanize, todayISO } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { toast } from "sonner";
import {
  CalendarClock,
  CircleCheck,
  ClipboardList,
  FilePlus2,
  Hourglass,
  PackagePlus,
  Play,
  Timer,
  Users,
  Wrench,
} from "lucide-react";
import type { JobCard, ServiceAppointment } from "@/lib/types";

/** List row shape returned by GET /api/jobcards (customer/motorcycle are narrowed selects). */
type JobCardRow = Omit<JobCard, "customer" | "motorcycle"> & {
  customer?: { id: string; name: string; phone: string } | null;
  motorcycle?: { id: string; brand: string; model: string; color: string; regNumber?: string | null } | null;
  _count?: { parts: number };
}

export function WorkshopView() {
  const navigate = useNav((s) => s.navigate);
  const params = useNav((s) => s.params);
  const user = useAuth((s) => s.user);
  const qc = useQueryClient();
  const today = todayISO();
  const [completeJob, setCompleteJob] = useState<JobCardRow | null>(null);

  const canManage = user?.role === "ADMIN" || user?.role === "SERVICE";

  // Daily auto generation — runs once on mount; server decides if it is due.
  useEffect(() => {
    let cancelled = false;
    api
      .post<{ created: number; skipped?: string }>("/api/jobs/generate", { mode: "auto" })
      .then((res) => {
        if (cancelled) return;
        if (res.created > 0) {
          toast.success(`${res.created} job card(s) generated from today's appointments`);
          qc.invalidateQueries({ queryKey: ["jobcards"] });
          qc.invalidateQueries({ queryKey: ["appointments"] });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Passthrough: navigating here with ?appointmentId forwards to the job card create form
  useEffect(() => {
    if (params.appointmentId) {
      navigate("jobcard-details", { id: "new", appointmentId: params.appointmentId });
    }
  }, [params.appointmentId, navigate]);

  const { data: todayJobsData, isLoading: loadingToday } = useQuery({
    queryKey: ["jobcards", "workshop-today", today],
    queryFn: () => api.get<{ items: JobCardRow[] }>(`/api/jobcards${qs({ date: today })}`),
  });
  const { data: allJobsData, isLoading: loadingAll } = useQuery({
    queryKey: ["jobcards", "workshop-all"],
    queryFn: () => api.get<{ items: JobCardRow[] }>("/api/jobcards"),
  });
  const { data: todayApptsData, isLoading: loadingAppts } = useQuery({
    queryKey: ["appointments", "workshop-today", today],
    queryFn: () => api.get<{ items: ServiceAppointment[] }>(`/api/appointments${qs({ date: today })}`),
  });

  const todayJobs = useMemo(() => todayJobsData?.items ?? [], [todayJobsData]);
  const allJobs = useMemo(() => allJobsData?.items ?? [], [allJobsData]);
  const todayAppts = useMemo(() => todayApptsData?.items ?? [], [todayApptsData]);

  const activeJobs = useMemo(
    () => allJobs.filter((j) => ["OPEN", "IN_PROGRESS", "WAITING_PARTS", "READY"].includes(j.status)),
    [allJobs]
  );
  const completedToday = useMemo(
    () => todayJobs.filter((j) => j.completedAt && j.completedAt.slice(0, 10) === today).length,
    [todayJobs, today]
  );
  const openCount = useMemo(() => allJobs.filter((j) => j.status === "OPEN").length, [allJobs]);
  const inProgressCount = useMemo(() => allJobs.filter((j) => j.status === "IN_PROGRESS").length, [allJobs]);
  const waitingPartsCount = useMemo(() => allJobs.filter((j) => j.status === "WAITING_PARTS").length, [allJobs]);

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch(`/api/jobcard-details?id=${id}`, { status }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["jobcards"] });
      toast.success("Job card updated");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed to update job card"),
  });

  const quickAction = (job: JobCardRow) => {
    switch (job.status) {
      case "OPEN":
        return (
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs"
            disabled={statusMutation.isPending}
            onClick={(e) => {
              e.stopPropagation();
              statusMutation.mutate({ id: job.id, status: "IN_PROGRESS" });
            }}
          >
            <Play className="h-3 w-3 mr-1" /> Start Work
          </Button>
        );
      case "IN_PROGRESS":
      case "WAITING_PARTS":
        return (
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs"
            disabled={statusMutation.isPending}
            onClick={(e) => {
              e.stopPropagation();
              statusMutation.mutate({ id: job.id, status: "READY" });
            }}
          >
            <CircleCheck className="h-3 w-3 mr-1" /> Mark Ready
          </Button>
        );
      case "READY":
        return (
          <Button
            size="sm"
            className="h-7 text-xs bg-orange-600 hover:bg-orange-700 text-white"
            onClick={(e) => {
              e.stopPropagation();
              setCompleteJob(job);
            }}
          >
            <ClipboardList className="h-3 w-3 mr-1" /> Complete
          </Button>
        );
      default:
        return null;
    }
  };

  return (
    <div>
      <PageHeader
        title="Workshop"
        description="Today's service board — schedule, active jobs and quick actions"
      />

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-4">
        <StatCard label="Today's Jobs" value={todayJobs.length} icon={CalendarClock} tone="brand" />
        <StatCard label="Waiting (Open)" value={openCount} icon={Hourglass} />
        <StatCard label="In Progress" value={inProgressCount} icon={Timer} />
        <StatCard label="Completed Today" value={completedToday} icon={CircleCheck} tone="success" />
        <StatCard label="Waiting for Parts" value={waitingPartsCount} icon={Wrench} tone={waitingPartsCount > 0 ? "warning" : "default"} />
      </div>

      {/* Quick actions */}
      <div className="flex items-center gap-2 flex-wrap mb-4">
        <Button size="sm" className="h-8 text-xs bg-orange-600 hover:bg-orange-700 text-white" onClick={() => navigate("jobcard-details", { id: "new" })}>
          <FilePlus2 className="h-3.5 w-3.5 mr-1.5" /> Create Job Card
        </Button>
        <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => navigate("customers")}>
          <Users className="h-3.5 w-3.5 mr-1.5" /> Find Customer
        </Button>
        <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => navigate("purchases")}>
          <PackagePlus className="h-3.5 w-3.5 mr-1.5" /> Receive Stock
        </Button>
        <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => navigate("inventory")}>
          <Wrench className="h-3.5 w-3.5 mr-1.5" /> Add Spare Part
        </Button>
      </div>

      {/* Today's Schedule */}
      <Card className="border shadow-none mb-4">
        <CardContent className="p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-800">Today&apos;s Schedule</h2>
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => navigate("appointments")}>
              Manage appointments
            </Button>
          </div>
          <DataTable<ServiceAppointment & { customer?: { name: string; phone: string } | null }>
            columns={[
              { key: "timeSlot", header: "Time", className: "w-20", render: (a) => <span className="font-mono text-xs">{a.timeSlot ?? "—"}</span> },
              {
                key: "customer",
                header: "Customer",
                render: (a) => (
                  <div>
                    <p className="font-medium text-slate-800 text-xs">{a.customer?.name ?? "—"}</p>
                    <p className="text-[11px] text-muted-foreground">{a.customer?.phone}</p>
                  </div>
                ),
              },
              {
                key: "bike",
                header: "Bike",
                render: (a) => <span className="text-xs">{bikeLine(a)}</span>,
              },
              { key: "serviceType", header: "Service Type", render: (a) => <span className="text-xs">{humanize(a.serviceType)}</span> },
              { key: "status", header: "Status", render: (a) => <StatusBadge value={a.status} /> },
              {
                key: "actions",
                header: "",
                className: "text-right w-32",
                render: (a) =>
                  a.jobCardId ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate("jobcard-details", { id: a.jobCardId as string });
                      }}
                    >
                      Open Job Card
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      className="h-7 text-xs bg-orange-600 hover:bg-orange-700 text-white"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate("jobcard-details", { id: "new", appointmentId: a.id });
                      }}
                    >
                      Create Job Card
                    </Button>
                  ),
              },
            ]}
            rows={todayAppts}
            loading={loadingAppts}
            pageSize={8}
            emptyMessage="No appointments scheduled for today"
            emptyAction={
              <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => navigate("appointments")}>
                <CalendarClock className="h-3.5 w-3.5 mr-1.5" /> Schedule an appointment
              </Button>
            }
          />
        </CardContent>
      </Card>

      {/* Active Job Cards */}
      <Card className="border shadow-none">
        <CardContent className="p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-800">Active Job Cards</h2>
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => navigate("jobcards")}>
              View all job cards
            </Button>
          </div>
          <DataTable<JobCardRow>
            columns={[
              { key: "number", header: "Number", render: (j) => <span className="font-mono text-xs font-medium">{j.number}</span> },
              {
                key: "customer",
                header: "Customer",
                render: (j) => <span className="text-xs">{j.customer?.name ?? "—"}</span>,
              },
              { key: "bike", header: "Bike", render: (j) => <span className="text-xs">{bikeLine(j)}</span> },
              { key: "serviceType", header: "Service Type", render: (j) => <span className="text-xs">{humanize(j.serviceType)}</span> },
              {
                key: "technicianName",
                header: "Technician",
                render: (j) => <span className="text-xs">{j.technicianName ?? "Unassigned"}</span>,
              },
              { key: "status", header: "Status", render: (j) => <StatusBadge value={j.status} /> },
              { key: "total", header: "Total", className: "text-right", render: (j) => <span className="text-xs tabular-nums">{formatNPR(j.total)}</span> },
              {
                key: "actions",
                header: "Action",
                className: "text-right w-36",
                render: (j) => (canManage ? quickAction(j) : null),
              },
            ]}
            rows={activeJobs}
            loading={loadingToday || loadingAll}
            pageSize={10}
            emptyMessage="No active job cards — all clear"
            emptyAction={
              <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => navigate("jobcard-details", { id: "new" })}>
                <FilePlus2 className="h-3.5 w-3.5 mr-1.5" /> Create a job card
              </Button>
            }
            onRowClick={(j) => navigate("jobcard-details", { id: j.id })}
          />
        </CardContent>
      </Card>

      <ConfirmDialog
        open={!!completeJob}
        onOpenChange={(o) => !o && setCompleteJob(null)}
        title="Complete this job?"
        description={
          completeJob
            ? `Completing ${completeJob.number} will deduct all reserved spare parts from stock (${completeJob._count?.parts ?? 0} part line(s) on this job). Make sure all work is finished and parts are fitted.`
            : ""
        }
        confirmLabel="Complete Job"
        loading={statusMutation.isPending}
        onConfirm={() => {
          if (!completeJob) return;
          statusMutation.mutate(
            { id: completeJob.id, status: "COMPLETED" },
            { onSettled: () => setCompleteJob(null) }
          );
        }}
      />
    </div>
  );
}

