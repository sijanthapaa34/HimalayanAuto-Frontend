"use client";

// Job Card Details — create form (id === "new") or detail view with printable
// job sheet, status workflow, parts, payments and cancel actions.

import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, qs } from "@/lib/api";
import { useNav, useAuth } from "@/lib/store";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { CustomerPicker } from "@/components/shared/customer-picker";
import { MotorcyclePicker, bikeLine } from "./helpers";
import { JobSheetDocument, type JobCardDetail } from "./job-sheet";
import { canViewCost } from "@/lib/permissions";
import { formatNPR, humanize, todayISO } from "@/lib/format";
import { SERVICE_TYPES, PAYMENT_METHODS } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import {
  ArrowLeft,
  Banknote,
  CheckCircle2,
  CircleCheck,
  FilePlus2,
  Loader2,
  PauseCircle,
  Play,
  Printer,
  Truck,
  Wrench,
  XCircle,
} from "lucide-react";
import type { Customer, Motorcycle, ServiceAppointment } from "@/lib/types";

export function JobCardDetailsView({ params }: { params: Record<string, string> }) {
  if (params.id === "new") {
    return <JobCardCreateForm appointmentId={params.appointmentId} />;
  }
  return <JobCardDetailView id={params.id} />;
}

// ===========================================================================
// Create form
// ===========================================================================

function JobCardCreateForm({ appointmentId }: { appointmentId?: string }) {
  const navigate = useNav((s) => s.navigate);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [motorcycle, setMotorcycle] = useState<Motorcycle | null>(null);
  const [manual, setManual] = useState(false);
  const [bikeBrand, setBikeBrand] = useState("");
  const [bikeModel, setBikeModel] = useState("");
  const [bikeColor, setBikeColor] = useState("");
  const [bikeReg, setBikeReg] = useState("");
  const [bikeChassis, setBikeChassis] = useState("");
  const [bikeEngine, setBikeEngine] = useState("");
  const [odometer, setOdometer] = useState("");
  const [serviceType, setServiceType] = useState("GENERAL_SERVICE");
  const [date, setDate] = useState(todayISO());
  const [technicianId, setTechnicianId] = useState("");
  const [complaints, setComplaints] = useState<string[]>([""]);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const prefilled = useRef(false);

  // Prefill from a linked appointment
  const { data: apptData } = useQuery({
    queryKey: ["appointment", appointmentId],
    queryFn: () => api.get<{ appointment: ServiceAppointment }>(`/api/appointments${qs({ id: appointmentId })}`),
    enabled: !!appointmentId,
  });
  const appt = apptData?.appointment;
  useEffect(() => {
    if (!appt || prefilled.current) return;
    prefilled.current = true;
    if (appt.customer) setCustomer(appt.customer as Customer);
    if (appt.motorcycle) setMotorcycle(appt.motorcycle as Motorcycle);
    else {
      setManual(true);
      setBikeBrand(appt.bikeBrand ?? "");
      setBikeModel(appt.bikeModel ?? "");
      setBikeReg(appt.bikeRegNumber ?? "");
    }
    if (appt.complaints) setComplaints([appt.complaints]);
    setServiceType(appt.serviceType || "GENERAL_SERVICE");
  }, [appt]);

  const { data: techData } = useQuery({
    queryKey: ["technicians"],
    queryFn: () => api.get<{ items: { id: string; name: string; role: string }[] }>("/api/technicians"),
    retry: false,
  });

  const save = async () => {
    if (!customer) {
      toast.error("Select a customer");
      return;
    }
    const hasManualBike = bikeBrand.trim() || bikeReg.trim();
    if (!manual && !motorcycle && !hasManualBike) {
      toast.error("Pick a motorcycle from records or enable manual bike entry");
      return;
    }
    setSaving(true);
    try {
      const res = await api.post<{ jobCard: { id: string; number: string } }>("/api/jobcards", {
        customerId: customer.id,
        motorcycleId: manual ? undefined : motorcycle?.id,
        bike: manual
          ? {
              brand: bikeBrand,
              model: bikeModel,
              color: bikeColor,
              regNumber: bikeReg,
              chassis: bikeChassis,
              engine: bikeEngine,
            }
          : undefined,
        odometer: odometer === "" ? undefined : Number(odometer),
        serviceType,
        notes: notes.trim() || undefined,
        complaints: complaints.map((c) => c.trim()).filter(Boolean),
        technicianId: technicianId && technicianId !== "unassigned" ? technicianId : undefined,
        date: date ? new Date(`${date}T00:00:00.000Z`).toISOString() : undefined,
        appointmentId: appointmentId || undefined,
      });
      toast.success(`Job card ${res.jobCard.number} created`);
      navigate("jobcard-details", { id: res.jobCard.id });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to create job card");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="New Job Card"
        description={appointmentId ? "Creating from a scheduled appointment" : "Open a service job for a customer's bike"}
        onBack={() => navigate(appointmentId ? "appointments" : "jobcards")}
        actions={
          <>
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => historyBack(navigate, appointmentId)} disabled={saving}>
              Cancel
            </Button>
            <Button
              size="sm"
              className="h-8 text-xs bg-orange-600 hover:bg-orange-700 text-white"
              onClick={() => void save()}
              disabled={saving}
            >
              {saving && <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />}
              <FilePlus2 className="h-3.5 w-3.5 mr-1.5" /> Create Job Card
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="border shadow-none">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Customer &amp; Motorcycle</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs">Customer *</Label>
              <CustomerPicker value={customer} onChange={setCustomer} />
            </div>

            {!manual && (
              <div className="space-y-1">
                <Label className="text-xs">Motorcycle (from records)</Label>
                <MotorcyclePicker value={motorcycle} onChange={setMotorcycle} />
              </div>
            )}

            <div className="flex items-center gap-2">
              <Checkbox
                id="manual-bike"
                checked={manual}
                onCheckedChange={(v) => {
                  setManual(Boolean(v));
                  if (v) setMotorcycle(null);
                }}
              />
              <Label htmlFor="manual-bike" className="text-xs text-muted-foreground cursor-pointer">
                Bike not in records? Enter manually
              </Label>
            </div>

            {manual && (
              <div className="grid grid-cols-2 gap-3 rounded-md border bg-slate-50/60 p-3">
                <div className="space-y-1">
                  <Label className="text-xs">Brand</Label>
                  <Input className="h-8 text-sm" value={bikeBrand} onChange={(e) => setBikeBrand(e.target.value)} placeholder="e.g. Honda" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Model</Label>
                  <Input className="h-8 text-sm" value={bikeModel} onChange={(e) => setBikeModel(e.target.value)} placeholder="e.g. Shine 125" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Color</Label>
                  <Input className="h-8 text-sm" value={bikeColor} onChange={(e) => setBikeColor(e.target.value)} placeholder="e.g. Black" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Reg Number</Label>
                  <Input className="h-8 text-sm" value={bikeReg} onChange={(e) => setBikeReg(e.target.value)} placeholder="e.g. GA 02 PA 1234" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Chassis No</Label>
                  <Input className="h-8 text-sm" value={bikeChassis} onChange={(e) => setBikeChassis(e.target.value)} placeholder="optional" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Engine No</Label>
                  <Input className="h-8 text-sm" value={bikeEngine} onChange={(e) => setBikeEngine(e.target.value)} placeholder="optional" />
                </div>
              </div>
            )}

            {motorcycle && !manual && (
              <p className="text-[11px] text-muted-foreground">
                {bikeLine({ motorcycle })} · {motorcycle.color} · VIN {motorcycle.vin}
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="border shadow-none">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Service Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Odometer (km)</Label>
                <Input type="number" min={0} className="h-8 text-sm" value={odometer} onChange={(e) => setOdometer(e.target.value)} placeholder="e.g. 12450" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Date</Label>
                <Input type="date" className="h-8 text-sm" value={date} onChange={(e) => setDate(e.target.value)} />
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
              <Label className="text-xs">Assign Technician</Label>
              <Select value={technicianId} onValueChange={setTechnicianId}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue placeholder="Unassigned" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="unassigned" className="text-xs">
                    Unassigned
                  </SelectItem>
                  {(techData?.items ?? []).map((t) => (
                    <SelectItem key={t.id} value={t.id} className="text-xs">
                      {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Customer Reported Problems</Label>
              <div className="space-y-1.5">
                {complaints.map((line, idx) => (
                  <div key={idx} className="flex items-center gap-1.5">
                    <Input
                      className="h-8 text-sm"
                      value={line}
                      onChange={(e) => setComplaints((prev) => prev.map((l, i) => (i === idx ? e.target.value : l)))}
                      placeholder="e.g. Chain noise while accelerating"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 shrink-0 text-red-500 hover:text-red-700 hover:bg-red-50"
                      aria-label="Remove problem line"
                      onClick={() => setComplaints((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      ×
                    </Button>
                  </div>
                ))}
                <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => setComplaints((prev) => [...prev, ""])}>
                  + Add another problem
                </Button>
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Notes (internal)</Label>
              <Textarea className="text-sm min-h-16" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional remarks for the workshop team" />
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function historyBack(navigate: (v: "jobcards" | "appointments") => void, appointmentId?: string) {
  navigate(appointmentId ? "appointments" : "jobcards");
}

// ===========================================================================
// Detail view
// ===========================================================================

function JobCardDetailView({ id }: { id: string }) {
  const navigate = useNav((s) => s.navigate);
  const user = useAuth((s) => s.user);
  const qc = useQueryClient();
  const canManage = user?.role === "ADMIN" || user?.role === "SERVICE";
  const seeCost = canViewCost(user);

  const [completeOpen, setCompleteOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);

  const { data, isLoading, error } = useQuery({
    queryKey: ["jobcard", id],
    queryFn: () => api.get<{ jobCard: JobCardDetail }>(`/api/jobcard-details${qs({ id })}`),
    enabled: !!id,
  });
  const job = data?.jobCard;

  const { data: techData } = useQuery({
    queryKey: ["technicians"],
    queryFn: () => api.get<{ items: { id: string; name: string; role: string }[] }>("/api/technicians"),
    enabled: canManage,
    retry: false,
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["jobcard", id] });
    qc.invalidateQueries({ queryKey: ["jobcards"] });
  };

  const doPatch = async (payload: Record<string, unknown>, successMsg?: string) => {
    try {
      await api.patch(`/api/jobcard-details${qs({ id })}`, payload);
      invalidate();
      if (successMsg) toast.success(successMsg);
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save job card");
      return false;
    }
  };

  const doPost = async (payload: Record<string, unknown>, successMsg?: string) => {
    try {
      await api.post(`/api/jobcard-details${qs({ id })}`, payload);
      invalidate();
      if (successMsg) toast.success(successMsg);
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Action failed");
      return false;
    }
  };

  const addPart = async (productId: string, quantity: number) => {
    try {
      await api.post(`/api/jobcard-details${qs({ id })}`, { action: "add-part", productId, quantity });
      invalidate();
      toast.success("Part added to job card");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to add part");
    }
  };

  const removePart = async (partId: string) => {
    try {
      await api.post(`/api/jobcard-details${qs({ id })}`, { action: "remove-part", partId });
      invalidate();
      toast.success("Part removed");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to remove part");
    }
  };

  if (isLoading) {
    return <div className="p-6 text-sm text-muted-foreground">Loading job card...</div>;
  }
  if (error || !job) {
    return (
      <EmptyState
        icon={Wrench}
        title="Job card not found"
        description="The requested job card does not exist."
        action={
          <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => navigate("jobcards")}>
            <ArrowLeft className="h-3.5 w-3.5 mr-1.5" /> Back to job cards
          </Button>
        }
      />
    );
  }

  const balance = job.total - job.paidAmount;
  const status = job.status;

  return (
    <div>
      {/* Chrome — hidden when printing */}
      <div className="no-print">
        <PageHeader
          title={`Job Card ${job.number}`}
          description={`${job.customer?.name ?? "—"} · ${bikeLine(job)} · ${humanize(job.serviceType)}`}
          onBack={() => navigate("jobcards")}
          actions={
            <>
              <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => window.print()}>
                <Printer className="h-3.5 w-3.5 mr-1.5" /> Print
              </Button>

              {canManage && status === "OPEN" && (
                <Button size="sm" className="h-8 text-xs bg-orange-600 hover:bg-orange-700 text-white" onClick={() => void doPatch({ status: "IN_PROGRESS" }, "Work started")}>
                  <Play className="h-3.5 w-3.5 mr-1.5" /> Start Work
                </Button>
              )}
              {canManage && status === "IN_PROGRESS" && (
                <>
                  <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => void doPatch({ status: "WAITING_PARTS" }, "Marked as waiting for parts")}>
                    <PauseCircle className="h-3.5 w-3.5 mr-1.5" /> Waiting Parts
                  </Button>
                  <Button size="sm" className="h-8 text-xs bg-orange-600 hover:bg-orange-700 text-white" onClick={() => void doPatch({ status: "READY" }, "Marked ready")}>
                    <CircleCheck className="h-3.5 w-3.5 mr-1.5" /> Mark Ready
                  </Button>
                </>
              )}
              {canManage && status === "WAITING_PARTS" && (
                <>
                  <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => void doPatch({ status: "IN_PROGRESS" }, "Work resumed")}>
                    <Play className="h-3.5 w-3.5 mr-1.5" /> Resume Work
                  </Button>
                  <Button size="sm" className="h-8 text-xs bg-orange-600 hover:bg-orange-700 text-white" onClick={() => void doPatch({ status: "READY" }, "Marked ready")}>
                    <CircleCheck className="h-3.5 w-3.5 mr-1.5" /> Mark Ready
                  </Button>
                </>
              )}
              {canManage && status === "READY" && (
                <Button size="sm" className="h-8 text-xs bg-orange-600 hover:bg-orange-700 text-white" onClick={() => setCompleteOpen(true)}>
                  <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" /> Complete Job
                </Button>
              )}
              {canManage && (status === "COMPLETED" || status === "DELIVERED") && (
                <>
                  {balance > 0.001 && (
                    <Button size="sm" className="h-8 text-xs bg-orange-600 hover:bg-orange-700 text-white" onClick={() => setPayOpen(true)}>
                      <Banknote className="h-3.5 w-3.5 mr-1.5" /> Record Payment
                    </Button>
                  )}
                  {status === "COMPLETED" && (
                    <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => void doPatch({ status: "DELIVERED" }, "Bike delivered to customer")}>
                      <Truck className="h-3.5 w-3.5 mr-1.5" /> Mark Delivered
                    </Button>
                  )}
                </>
              )}
              {canManage && status !== "DELIVERED" && status !== "CANCELLED" && (
                <Button variant="outline" size="sm" className="h-8 text-xs text-red-600 hover:text-red-700 hover:bg-red-50" onClick={() => setCancelOpen(true)}>
                  <XCircle className="h-3.5 w-3.5 mr-1.5" /> Cancel Job
                </Button>
              )}
            </>
          }
        />

        {canManage && (
          <div className="flex items-center gap-2 flex-wrap mb-4 -mt-2">
            <span className="text-xs text-muted-foreground">Technician:</span>
            <Select
              value={job.technicianId ?? "unassigned"}
              onValueChange={(v) => {
                if (v !== "unassigned") void doPatch({ technicianId: v }, "Technician assigned");
              }}
            >
              <SelectTrigger className="h-8 w-52 text-xs">
                <SelectValue placeholder="Unassigned" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="unassigned" className="text-xs">
                  Unassigned
                </SelectItem>
                {(techData?.items ?? []).map((t) => (
                  <SelectItem key={t.id} value={t.id} className="text-xs">
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span className="text-[11px] text-muted-foreground hidden sm:inline">
              Workflow: Open → In Progress → Waiting Parts / Ready → Completed → Delivered
            </span>
          </div>
        )}
      </div>

      {/* Printable job sheet */}
      <JobSheetDocument job={job} canSeeCost={seeCost} onPatch={(p) => doPatch(p)} onAddPart={addPart} onRemovePart={removePart} />

      {/* Complete confirmation */}
      <ConfirmDialog
        open={completeOpen}
        onOpenChange={setCompleteOpen}
        title="Complete this job?"
        description={`Completing ${job.number} will deduct all reserved spare parts from stock (${job.parts.filter((p) => !p.deducted).length} line(s) pending). Make sure all work is finished and parts are fitted. The linked appointment will also be marked completed.`}
        confirmLabel="Complete Job"
        loading={false}
        onConfirm={async () => {
          setCompleteOpen(false);
          await doPatch({ status: "COMPLETED" }, "Job completed — parts deducted from stock");
        }}
      />

      {/* Cancel confirmation */}
      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title="Cancel this job?"
        description={`This will cancel job card ${job.number}. If the job was created from an appointment, the appointment will move back to Scheduled.`}
        confirmLabel="Cancel Job"
        destructive
        onConfirm={async () => {
          setCancelOpen(false);
          await doPost({ action: "cancel" }, "Job card cancelled");
        }}
      />

      {/* Record payment */}
      <PaymentDialog
        open={payOpen}
        onOpenChange={setPayOpen}
        balance={balance}
        onSubmit={async (amount, method, reference) => {
          const ok = await doPost({ action: "record-payment", amount, method, reference }, "Payment recorded");
          if (ok) setPayOpen(false);
        }}
      />
    </div>
  );
}

function PaymentDialog({
  open,
  onOpenChange,
  balance,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  balance: number;
  onSubmit: (amount: number, method: string, reference: string) => Promise<void>;
}) {
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<string>("CASH");
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setAmount(balance > 0 ? String(Math.round(balance * 100) / 100) : "");
      setMethod("CASH");
      setReference("");
    }
  }, [open, balance]);

  const submit = async () => {
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.error("Enter a valid payment amount");
      return;
    }
    if (amt > balance + 0.001) {
      toast.error(`Amount exceeds balance due (${formatNPR(balance)})`);
      return;
    }
    setBusy(true);
    try {
      await onSubmit(amt, method, reference.trim());
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="text-base">Record Payment</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs rounded-md border bg-slate-50 px-3 py-2">
            <span className="text-muted-foreground">Balance due</span>
            <span className="font-semibold tabular-nums">{formatNPR(balance)}</span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Amount (Rs.) *</Label>
              <Input type="number" min={0} className="h-8 text-sm" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Method</Label>
              <Select value={method} onValueChange={setMethod}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAYMENT_METHODS.map((m) => (
                    <SelectItem key={m} value={m} className="text-xs">
                      {humanize(m)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Reference</Label>
            <Input className="h-8 text-sm" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="e.g. Receipt / txn no." />
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancel
          </Button>
          <Button size="sm" className="h-8 text-xs bg-orange-600 hover:bg-orange-700 text-white" onClick={() => void submit()} disabled={busy}>
            {busy && <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />} Record Payment
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
