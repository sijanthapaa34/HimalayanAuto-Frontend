"use client";

// Appointments — service scheduling: today / upcoming / past sections,
// confirm, job-card creation, complete, cancel and no-show actions.

import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useNav } from "@/lib/store";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { CustomerPicker } from "@/components/shared/customer-picker";
import { MotorcyclePicker, TIME_SLOTS } from "./helpers";
import { formatDate, humanize, todayISO } from "@/lib/format";
import { SERVICE_TYPES } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import {
  CalendarPlus,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  CircleCheck,
  FilePlus2,
  Loader2,
  UserX,
  Wrench,
  XCircle,
} from "lucide-react";
import type { Customer, Motorcycle, ServiceAppointment } from "@/lib/types";

/** Row shape returned by GET /api/appointments (customer/motorcycle are narrowed selects). */
type AppointmentRow = Omit<ServiceAppointment, "customer" | "motorcycle"> & {
  customer?: { id: string; name: string; phone: string } | null;
  motorcycle?: { id: string; brand: string; model: string; year: number; color: string; regNumber?: string | null; vin: string; engineNumber: string } | null;
};

export function AppointmentsView() {
  const navigate = useNav((s) => s.navigate);
  const qc = useQueryClient();
  const today = todayISO();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [showPast, setShowPast] = useState(false);
  const [cancelAppt, setCancelAppt] = useState<AppointmentRow | null>(null);
  const [rowBusy, setRowBusy] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["appointments", "all"],
    queryFn: () => api.get<{ items: AppointmentRow[] }>("/api/appointments"),
  });

  const items = useMemo(() => data?.items ?? [], [data]);
  const dayOf = (a: AppointmentRow) => (a.date ?? "").slice(0, 10);
  const todays = useMemo(() => items.filter((a) => dayOf(a) === today), [items, today]);
  const upcoming = useMemo(() => items.filter((a) => dayOf(a) > today), [items, today]);
  const past = useMemo(
    () => items.filter((a) => dayOf(a) < today).slice().reverse(),
    [items, today]
  );
  const scheduledCount = useMemo(() => items.filter((a) => a.status === "SCHEDULED").length, [items]);
  const confirmedCount = useMemo(() => items.filter((a) => a.status === "CONFIRMED").length, [items]);

  const patchStatus = async (appt: AppointmentRow, status: string, msg: string) => {
    setRowBusy(appt.id);
    try {
      await api.patch(`/api/appointments?id=${appt.id}`, { status });
      qc.invalidateQueries({ queryKey: ["appointments"] });
      qc.invalidateQueries({ queryKey: ["appointment"] });
      toast.success(msg);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update appointment");
    } finally {
      setRowBusy(null);
    }
  };

  return (
    <div>
      <PageHeader
        title="Service Appointments"
        description="Schedule workshop visits — today, upcoming and history"
        actions={
          <Button
            size="sm"
            className="h-8 text-xs bg-orange-600 hover:bg-orange-700 text-white"
            onClick={() => setDialogOpen(true)}
          >
            <CalendarPlus className="h-3.5 w-3.5 mr-1.5" /> New Appointment
          </Button>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 mb-4">
        <StatCard label="Today" value={todays.length} icon={CalendarClock} tone="brand" />
        <StatCard label="Pending (Scheduled)" value={scheduledCount} icon={Wrench} />
        <StatCard label="Confirmed" value={confirmedCount} icon={CircleCheck} tone="success" />
      </div>

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title="No appointments yet"
          description="Schedule service visits so the workshop can prepare and auto-generate job cards on time."
          action={
            <Button size="sm" className="h-8 text-xs bg-orange-600 hover:bg-orange-700 text-white" onClick={() => setDialogOpen(true)}>
              <CalendarPlus className="h-3.5 w-3.5 mr-1.5" /> New Appointment
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          <AppointmentSection
            title={`Today — ${formatDate(today)}`}
            rows={todays}
            emptyText="Nothing scheduled for today"
            rowBusy={rowBusy}
            onOpenJobCard={(a) => navigate("jobcard-details", { id: a.jobCardId as string })}
            onCreateJobCard={(a) => navigate("jobcard-details", { id: "new", appointmentId: a.id })}
            onConfirm={(a) => void patchStatus(a, "CONFIRMED", "Appointment confirmed")}
            onComplete={(a) => void patchStatus(a, "COMPLETED", "Appointment completed")}
            onNoShow={(a) => void patchStatus(a, "NO_SHOW", "Marked as no-show")}
            onCancel={(a) => setCancelAppt(a)}
          />

          <AppointmentSection
            title="Upcoming"
            rows={upcoming}
            emptyText="No upcoming appointments"
            rowBusy={rowBusy}
            onOpenJobCard={(a) => navigate("jobcard-details", { id: a.jobCardId as string })}
            onCreateJobCard={(a) => navigate("jobcard-details", { id: "new", appointmentId: a.id })}
            onConfirm={(a) => void patchStatus(a, "CONFIRMED", "Appointment confirmed")}
            onComplete={(a) => void patchStatus(a, "COMPLETED", "Appointment completed")}
            onNoShow={(a) => void patchStatus(a, "NO_SHOW", "Marked as no-show")}
            onCancel={(a) => setCancelAppt(a)}
          />

          {past.length > 0 && (
            <div>
              <Button
                variant="ghost"
                size="sm"
                className="h-8 text-xs text-muted-foreground"
                onClick={() => setShowPast((v) => !v)}
              >
                {showPast ? <ChevronUp className="h-3.5 w-3.5 mr-1" /> : <ChevronDown className="h-3.5 w-3.5 mr-1" />}
                {showPast ? "Hide past appointments" : `Show past appointments (${past.length})`}
              </Button>
              {showPast && (
                <div className="mt-2">
                  <AppointmentSection
                    title="Past"
                    rows={past}
                    emptyText="No past appointments"
                    rowBusy={rowBusy}
                    onOpenJobCard={(a) => navigate("jobcard-details", { id: a.jobCardId as string })}
                    onCreateJobCard={(a) => navigate("jobcard-details", { id: "new", appointmentId: a.id })}
                    onComplete={(a) => void patchStatus(a, "COMPLETED", "Appointment completed")}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Cancel confirmation */}
      <ConfirmDialog
        open={!!cancelAppt}
        onOpenChange={(o) => !o && setCancelAppt(null)}
        title="Cancel this appointment?"
        description={
          cancelAppt
            ? `Appointment ${cancelAppt.number} for ${cancelAppt.customer?.name ?? "customer"} on ${formatDate(cancelAppt.date)} will be cancelled.`
            : ""
        }
        confirmLabel="Cancel Appointment"
        destructive
        loading={rowBusy === cancelAppt?.id}
        onConfirm={() => {
          if (!cancelAppt) return;
          const target = cancelAppt;
          setCancelAppt(null);
          void patchStatus(target, "CANCELLED", "Appointment cancelled");
        }}
      />

      <NewAppointmentDialog open={dialogOpen} onOpenChange={setDialogOpen} />
    </div>
  );
}

// ---------------------------------------------------------------------------

function AppointmentSection({
  title,
  rows,
  emptyText,
  rowBusy,
  onOpenJobCard,
  onCreateJobCard,
  onConfirm,
  onComplete,
  onNoShow,
  onCancel,
}: {
  title: string;
  rows: AppointmentRow[];
  emptyText: string;
  rowBusy: string | null;
  onOpenJobCard: (a: AppointmentRow) => void;
  onCreateJobCard: (a: AppointmentRow) => void;
  onConfirm?: (a: AppointmentRow) => void;
  onComplete?: (a: AppointmentRow) => void;
  onNoShow?: (a: AppointmentRow) => void;
  onCancel?: (a: AppointmentRow) => void;
}) {
  return (
    <Card className="border shadow-none">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm flex items-center justify-between">
          <span>{title}</span>
          <span className="text-xs font-normal text-muted-foreground">{rows.length} appointment(s)</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0 pb-1">
        {rows.length === 0 ? (
          <p className="text-xs text-muted-foreground text-center py-8">{emptyText}</p>
        ) : (
          <div className="overflow-x-auto max-h-96 overflow-y-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50/80 hover:bg-slate-50">
                  <TableHead className="text-xs w-16">Time</TableHead>
                  <TableHead className="text-xs w-24">Number</TableHead>
                  <TableHead className="text-xs">Customer</TableHead>
                  <TableHead className="text-xs">Bike</TableHead>
                  <TableHead className="text-xs">Service Type</TableHead>
                  <TableHead className="text-xs">Complaints</TableHead>
                  <TableHead className="text-xs">Status</TableHead>
                  <TableHead className="text-xs text-right w-56">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((a) => {
                  const active = a.status === "SCHEDULED" || a.status === "CONFIRMED";
                  const busy = rowBusy === a.id;
                  return (
                    <TableRow key={a.id}>
                      <TableCell className="text-xs font-mono">{a.timeSlot ?? "—"}</TableCell>
                      <TableCell className="text-xs font-medium">{a.number}</TableCell>
                      <TableCell>
                        <p className="text-xs font-medium text-slate-800">{a.customer?.name ?? "—"}</p>
                        <p className="text-[11px] text-muted-foreground">{a.customer?.phone}</p>
                      </TableCell>
                      <TableCell className="text-xs">
                        {a.motorcycle
                          ? `${a.motorcycle.brand} ${a.motorcycle.model}${a.motorcycle.regNumber ? ` · ${a.motorcycle.regNumber}` : ""}`
                          : [a.bikeBrand, a.bikeModel].filter(Boolean).join(" ") || a.bikeRegNumber || "—"}
                      </TableCell>
                      <TableCell className="text-xs">{humanize(a.serviceType)}</TableCell>
                      <TableCell className="text-xs max-w-[180px]">
                        {a.complaints ? (
                          <span className="block truncate text-muted-foreground" title={a.complaints}>
                            {a.complaints}
                          </span>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell>
                        <StatusBadge value={a.status} />
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1 flex-wrap">
                          {busy && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground mr-1" />}
                          {a.jobCardId ? (
                            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => onOpenJobCard(a)}>
                              Open Job Card
                            </Button>
                          ) : (
                            active && (
                              <Button
                                size="sm"
                                className="h-7 text-xs bg-orange-600 hover:bg-orange-700 text-white"
                                onClick={() => onCreateJobCard(a)}
                              >
                                <FilePlus2 className="h-3 w-3 mr-1" /> Job Card
                              </Button>
                            )
                          )}
                          {a.status === "SCHEDULED" && onConfirm && (
                            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => onConfirm(a)}>
                              Confirm
                            </Button>
                          )}
                          {active && onComplete && (
                            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => onComplete(a)}>
                              Complete
                            </Button>
                          )}
                          {active && onNoShow && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 text-xs text-slate-500 hover:text-slate-700"
                              onClick={() => onNoShow(a)}
                            >
                              <UserX className="h-3 w-3 mr-1" /> No-Show
                            </Button>
                          )}
                          {active && onCancel && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 text-xs text-red-500 hover:text-red-700 hover:bg-red-50"
                              onClick={() => onCancel(a)}
                            >
                              <XCircle className="h-3 w-3 mr-1" /> Cancel
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------

function NewAppointmentDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const qc = useQueryClient();
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [motorcycle, setMotorcycle] = useState<Motorcycle | null>(null);
  const [date, setDate] = useState(todayISO());
  const [timeSlot, setTimeSlot] = useState("10:00");
  const [serviceType, setServiceType] = useState("GENERAL_SERVICE");
  const [complaints, setComplaints] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setCustomer(null);
      setMotorcycle(null);
      setDate(todayISO());
      setTimeSlot("10:00");
      setServiceType("GENERAL_SERVICE");
      setComplaints("");
      setNotes("");
    }
  }, [open]);

  const save = async () => {
    if (!customer) {
      toast.error("Select a customer");
      return;
    }
    if (!date) {
      toast.error("Pick a date");
      return;
    }
    setSaving(true);
    try {
      await api.post("/api/appointments", {
        customerId: customer.id,
        motorcycleId: motorcycle?.id,
        bikeRegNumber: motorcycle?.regNumber ?? undefined,
        bikeBrand: motorcycle?.brand ?? undefined,
        bikeModel: motorcycle?.model ?? undefined,
        date: new Date(`${date}T00:00:00.000Z`).toISOString(),
        timeSlot,
        serviceType,
        complaints: complaints.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      toast.success("Appointment scheduled");
      onOpenChange(false);
      qc.invalidateQueries({ queryKey: ["appointments"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to schedule appointment");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base">New Service Appointment</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label className="text-xs">Customer *</Label>
            <CustomerPicker value={customer} onChange={setCustomer} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Motorcycle (optional)</Label>
            <MotorcyclePicker value={motorcycle} onChange={setMotorcycle} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Date *</Label>
              <Input type="date" className="h-8 text-sm" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Time Slot</Label>
              <Select value={timeSlot} onValueChange={setTimeSlot}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TIME_SLOTS.map((t) => (
                    <SelectItem key={t} value={t} className="text-xs">
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Service Type</Label>
            <Select value={serviceType} onValueChange={setServiceType}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SERVICE_TYPES.map((s) => (
                  <SelectItem key={s} value={s} className="text-xs">
                    {humanize(s)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Reported Problems</Label>
            <Textarea
              className="text-sm min-h-16"
              value={complaints}
              onChange={(e) => setComplaints(e.target.value)}
              placeholder="e.g. Hard starting in the morning, chain noise"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Notes</Label>
            <Textarea
              className="text-sm min-h-14"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Internal notes (optional)"
            />
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button
            size="sm"
            className="h-8 text-xs bg-orange-600 hover:bg-orange-700 text-white"
            onClick={() => void save()}
            disabled={saving}
          >
            {saving && <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />} Schedule
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
