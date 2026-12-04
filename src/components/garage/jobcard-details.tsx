"use client";

// Job Card Details — create form or detail view.
// API routes are aligned with JobCardController.

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth, useNav } from "@/lib/store";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { CustomerPicker } from "@/components/shared/customer-picker";
import { MotorcyclePicker, bikeLine } from "./helpers";
import { JobSheetDocument, type JobCardDetail } from "./job-sheet";
import { humanize } from "@/lib/format";
import { SERVICE_TYPES } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle, } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  ArrowLeft,
  CheckCircle2,
  CircleCheck,
  FilePlus2,
  Loader2,
  Play,
  Printer,
  Wrench,
} from "lucide-react";
import type {
  Customer,
  Motorcycle,
} from "@/lib/types";

type Technician = {
  id: string;
  fullName: string;
  phone: string;
  createdAt: string;
};

type TechnicianResponse = {
  content: Technician[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
};

type JobCardCreatedResponse = {
  id: string;
  jobCardNo: string;
  status: string;
};

export function JobCardDetailsView({
  params,
}: {
  params: Record<string, string>;
}) {
  if (params.id === "new") {
    return <JobCardCreateForm />;
  }

  return <JobCardDetailView id={params.id} />;
}

// ===========================================================================
// Create form
// ===========================================================================

function JobCardCreateForm() {
  const navigate = useNav((s) => s.navigate);
  const user = useAuth((s) => s.user);
  const canManage = user?.role === "ADMIN" || user?.role === "SERVICE";

  const [customer, setCustomer] = useState<Customer | null>(null);
  const [motorcycle, setMotorcycle] = useState<Motorcycle | null>(null);

  const [manual, setManual] = useState(false);
  const [bikeBrand, setBikeBrand] = useState("");
  const [bikeModel, setBikeModel] = useState("");
  const [bikeColor, setBikeColor] = useState("");
  const [bikeReg, setBikeReg] = useState("");
  const [bikeEngine, setBikeEngine] = useState("");

  const [odometer, setOdometer] = useState("");
  const [serviceType, setServiceType] = useState("REGULAR_SERVICE");
  const [technicianId, setTechnicianId] = useState("");
  const [complaints, setComplaints] = useState<string[]>([""]);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

const { data: techData } = useQuery({
  queryKey: ["technicians"],
  queryFn: () =>
    api.get<TechnicianResponse>("/api/technicians"),
  retry: false,
});

  const save = async () => {
  if (!canManage) {
    toast.error("You do not have permission to create job cards");
    return;
  }

  if (!customer) {
    toast.error("Select a customer");
    return;
  }

  // Existing motorcycle: must have a selected inventory record.
  if (!manual && !motorcycle) {
    toast.error("Select an existing motorcycle or enable manual bike entry");
    return;
  }

  // Manually entered motorcycle: validate required backend fields.
  if (manual) {
    if (!bikeBrand.trim()) {
      toast.error("Enter the motorcycle brand");
      return;
    }

    if (!bikeModel.trim()) {
      toast.error("Enter the motorcycle model");
      return;
    }

    if (!bikeReg.trim() && !bikeEngine.trim()) {
      toast.error("Enter either the registration number or engine number");
      return;
    }
  }

  setSaving(true);

  try {
    const payload = {
      customerId: customer.id,

      // Send exactly one motorcycle representation.
      ...(manual
        ? {
            bikeDetails: {
              brand: bikeBrand.trim(),
              model: bikeModel.trim(),
              regNo: bikeReg.trim() || null,
              engineNo: bikeEngine.trim() || null,
              color: bikeColor.trim() || null,
            },
          }
        : {
            motorcycleId: motorcycle!.id,
          }),

      technicianId:
        technicianId && technicianId !== "unassigned"
          ? technicianId
          : undefined,

      odometerKm:
        odometer.trim() === ""
          ? undefined
          : Number(odometer),

      serviceType,

      complaints: complaints
        .map((c) => c.trim())
        .filter(Boolean),

      warrantyClaim: false,

      laborDescription: undefined,
      laborCharge: undefined,

      internalNotes: notes.trim() || undefined,
    };

    const res = await api.post<JobCardCreatedResponse>(
      "/api/job-cards",
      payload,
    );

    toast.success(`Job card ${res.jobCardNo} created`);

navigate("jobcard-details", {
  id: res.id,
});
  } catch (e) {
    toast.error(
      e instanceof Error
        ? e.message
        : "Failed to create job card",
    );
  } finally {
    setSaving(false);
  }
};

  if (!canManage) {
    return (
      <div role="alert" className="p-6 text-sm text-red-600">
        You do not have permission to create job cards.
      </div>
    );
  }


  return (
    <div>
      <PageHeader
        title="New Job Card"
        description="Open a service job for a customer's bike"
        onBack={() => navigate("jobcards")}
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              onClick={() => navigate("jobcards")}
              disabled={saving}
            >
              Cancel
            </Button>

            <Button
              size="sm"
              className="h-8 text-xs bg-orange-600 hover:bg-orange-700 text-white"
              onClick={() => void save()}
              disabled={saving}
            >
              {saving && (
                <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
              )}
              <FilePlus2 className="h-3.5 w-3.5 mr-1.5" />
              Create Job Card
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="border shadow-none">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">
              Customer &amp; Motorcycle
            </CardTitle>
          </CardHeader>

          <CardContent className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs">Customer *</Label>
              <CustomerPicker
                value={customer}
                onChange={setCustomer}
              />
            </div>

            {!manual && (
              <div className="space-y-1">
                <Label className="text-xs">
                  Motorcycle (from records)
                </Label>
                <MotorcyclePicker
                  value={motorcycle}
                  onChange={setMotorcycle}
                />
              </div>
            )}

            <div className="flex items-center gap-2">
              <Checkbox
                id="manual-bike"
                checked={manual}
                onCheckedChange={(v) => {
                  setManual(Boolean(v));

                  if (v) {
                    setMotorcycle(null);
                  }
                }}
              />

              <Label
                htmlFor="manual-bike"
                className="text-xs text-muted-foreground cursor-pointer"
              >
                Bike not in records? Enter manually
              </Label>
            </div>

            {manual && (
              <div className="grid grid-cols-2 gap-3 rounded-md border bg-slate-50/60 p-3">
                <div className="space-y-1">
                  <Label className="text-xs">Brand *</Label>
                  <Input
                    className="h-8 text-sm"
                    value={bikeBrand}
                    onChange={(e) => setBikeBrand(e.target.value)}
                    placeholder="e.g. Honda"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Model</Label>
                  <Input
                    className="h-8 text-sm"
                    value={bikeModel}
                    onChange={(e) => setBikeModel(e.target.value)}
                    placeholder="e.g. Shine 125"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Color</Label>
                  <Input
                    className="h-8 text-sm"
                    value={bikeColor}
                    onChange={(e) => setBikeColor(e.target.value)}
                    placeholder="e.g. Black"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Reg Number</Label>
                  <Input
                    className="h-8 text-sm"
                    value={bikeReg}
                    onChange={(e) => setBikeReg(e.target.value)}
                    placeholder="e.g. GA 02 PA 1234"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Engine No</Label>
                  <Input
                    className="h-8 text-sm"
                    value={bikeEngine}
                    onChange={(e) => setBikeEngine(e.target.value)}
                    placeholder="Optional"
                  />
                </div>
              </div>
            )}

            {motorcycle && !manual && (
              <p className="text-[11px] text-muted-foreground">
                {bikeLine({ motorcycle })} · {motorcycle.color} · VIN{" "}
                {motorcycle.vin}
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="border shadow-none">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">
              Service Details
            </CardTitle>
          </CardHeader>

          <CardContent className="space-y-3">
            <div className="space-y-1">
              <div className="space-y-1">
                <Label className="text-xs">Odometer (km)</Label>
                <Input
                  type="number"
                  min={0}
                  className="h-8 text-sm"
                  value={odometer}
                  onChange={(e) => setOdometer(e.target.value)}
                  placeholder="e.g. 12450"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Service Type</Label>
              <Select
                value={serviceType}
                onValueChange={setServiceType}
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>

                <SelectContent>
                  {SERVICE_TYPES.map((s) => (
                    <SelectItem
                      key={s}
                      value={s}
                      className="text-xs"
                    >
                      {humanize(s)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Assign Technician</Label>
              <Select
                value={technicianId}
                onValueChange={setTechnicianId}
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue placeholder="Unassigned" />
                </SelectTrigger>

                <SelectContent>
                <SelectItem value="unassigned" className="text-xs">
                  Unassigned
                </SelectItem>

                {(techData?.content ?? []).map((t) => (
                  <SelectItem
                    key={t.id}
                    value={t.id}
                    className="text-xs"
                  >
                    {t.fullName}
                  </SelectItem>
                ))}
              </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">
                Customer Reported Problems
              </Label>

              <div className="space-y-1.5">
                {complaints.map((line, idx) => (
                  <div
                    key={idx}
                    className="flex items-center gap-1.5"
                  >
                    <Input
                      className="h-8 text-sm"
                      value={line}
                      onChange={(e) =>
                        setComplaints((prev) =>
                          prev.map((l, i) =>
                            i === idx ? e.target.value : l,
                          ),
                        )
                      }
                      placeholder="e.g. Chain noise while accelerating"
                    />

                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 shrink-0 text-red-500"
                      aria-label="Remove problem line"
                      onClick={() =>
                        setComplaints((prev) =>
                          prev.filter((_, i) => i !== idx),
                        )
                      }
                    >
                      ×
                    </Button>
                  </div>
                ))}

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() =>
                    setComplaints((prev) => [...prev, ""])
                  }
                >
                  + Add another problem
                </Button>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Notes (internal)</Label>
              <Textarea
                className="text-sm min-h-16"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional remarks for the workshop team"
              />
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

// ===========================================================================
// Detail view
// ===========================================================================

function JobCardDetailView({ id }: { id: string }) {
  const navigate = useNav((s) => s.navigate);
  const user = useAuth((s) => s.user);
  const qc = useQueryClient();

  const [finalizeLoading, setFinalizeLoading] = useState(false);
  const [statusLoading, setStatusLoading] = useState(false);
  const [deliverDialogOpen, setDeliverDialogOpen] = useState(false);
  const [collectedAmount, setCollectedAmount] = useState("");

  const {
    data: job,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["jobcard", id],
    queryFn: () =>
      api.get<JobCardDetail>(`/api/job-cards/${id}`),
    enabled: !!id,
  });

  const { data: techData } = useQuery({
  queryKey: ["technicians"],
  queryFn: () =>
    api.get<TechnicianResponse>("/api/technicians"),
  retry: false,
});

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["jobcard", id] });
    qc.invalidateQueries({ queryKey: ["job-cards"] });
  };

  // PUT /api/job-cards/{id}
  const doUpdate = async (
    payload: Record<string, unknown>,
    successMsg?: string,
  ) => {
    try {
      await api.put(`/api/job-cards/${id}`, payload);
      invalidate();

      if (successMsg) {
        toast.success(successMsg);
      }

      return true;
    } catch (e) {
      toast.error(
        e instanceof Error
          ? e.message
          : "Failed to update job card",
      );
      return false;
    }
  };

  // PATCH /api/job-cards/{id}/status
  const doStatus = async (
    status: string,
    successMsg?: string,
    amount?: number,
  ) => {
    setStatusLoading(true);
    try {
      const updated = await api.patch<JobCardDetail>(
        `/api/job-cards/${id}/status`,
        { newStatus: status, collectedAmount: amount },
      );

      qc.setQueryData(["jobcard", id], updated);
      invalidate();

      if (successMsg) {
        toast.success(successMsg);
      }
      if (status === "DELIVERED") setDeliverDialogOpen(false);

      return true;
    } catch (e) {
      toast.error(
        e instanceof Error
          ? e.message
          : "Failed to change job status",
      );
      return false;
    } finally {
      setStatusLoading(false);
    }
  };

  // POST /api/job-cards/{id}/parts
const addPart = async (
  productId: string,
  quantity: number,
) => {
  try {
    await api.post(
      `/api/job-cards/${id}/parts`,
      {
        inventoryItemId: productId,
        qty: quantity,
      },
    );

    invalidate();
    toast.success("Part added to job card");
  } catch (e) {
    toast.error(
      e instanceof Error
        ? e.message
        : "Failed to add part",
    );
  }
};

  // The supplied controller has no remove-part endpoint.
  const removePart = async (_partId: string) => {
    toast.error(
      "Part removal is not available through the current JobCardController",
    );
  };

  // POST /api/job-cards/{id}/finalize
  const finalizeJob = async () => {
    setFinalizeLoading(true);

    try {
      await api.post(
        `/api/job-cards/${id}/finalize`,
        {},
      );

      invalidate();
      toast.success("Job card finalized");
    } catch (e) {
      toast.error(
        e instanceof Error
          ? e.message
          : "Failed to finalize job card",
      );
    } finally {
      setFinalizeLoading(false);
    }
  };

  if (isLoading) {
    return (
      <div className="p-6 text-sm text-muted-foreground">
        Loading job card...
      </div>
    );
  }

  if (error || !job) {
    return (
      <EmptyState
        icon={Wrench}
        title="Job card not found"
        description="The requested job card does not exist."
        action={
          <Button
            size="sm"
            variant="outline"
            className="h-8 text-xs"
            onClick={() => navigate("jobcards")}
          >
            <ArrowLeft className="h-3.5 w-3.5 mr-1.5" />
            Back to job cards
          </Button>
        }
      />
    );
  }

  const status = job.status;

  const statusActions: Record<
    string,
    { label: string; next: string; message: string }[]
  > = {
    CREATED: [
      {
        label: "Start Diagnosis",
        next: "DIAGNOSING",
        message: "Diagnosis started",
      },
      {
        label: "Cancel Job",
        next: "CANCELLED_BY_SHOWROOM",
        message: "Job card cancelled",
      },
    ],
    DIAGNOSING: [
      {
        label: "Await Approval",
        next: "AWAITING_APPROVAL",
        message: "Waiting for customer approval",
      },
      {
        label: "Cancel Job",
        next: "CANCELLED_BY_SHOWROOM",
        message: "Job card cancelled",
      },
      {
        label: "Customer Declined",
        next: "CANCELLED_BY_CUSTOMER",
        message: "Job card cancelled by customer",
      },
    ],
    AWAITING_APPROVAL: [
      {
        label: "Approve Job",
        next: "APPROVED",
        message: "Job approved",
      },
      {
        label: "Cancel Job",
        next: "CANCELLED_BY_SHOWROOM",
        message: "Job card cancelled",
      },
      {
        label: "Customer Declined",
        next: "CANCELLED_BY_CUSTOMER",
        message: "Job card cancelled by customer",
      },
    ],
    APPROVED: [
      {
        label: "Start Work",
        next: "IN_PROGRESS",
        message: "Work started",
      },
      {
        label: "Cancel Job",
        next: "CANCELLED_BY_SHOWROOM",
        message: "Job card cancelled",
      },
    ],
    IN_PROGRESS: [
      {
        label: "Quality Check",
        next: "QUALITY_CHECK",
        message: "Sent for quality check",
      },
    ],
    QUALITY_CHECK: [
      {
        label: "Return to Work",
        next: "IN_PROGRESS",
        message: "Returned for rework",
      },
    ],
  };

  const actions = statusActions[status] ?? [];
  const canManage = user?.role === "ADMIN" || user?.role === "SERVICE";

  return (
    <div>
      <div className="no-print">
        <PageHeader
          title={`Job Card ${job.jobCardNo}`}
          description={`${job.customerName ?? "—"} · ${bikeLine({
          bikeBrand: job.bikeBrand,
          bikeModel: job.bikeModel,
          motorcycle: job.motorcycle,
        })} · ${humanize(job.serviceType)}`}onBack={() => navigate("jobcards")}
          actions={
            <>
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                onClick={() => window.print()}
              >
                <Printer className="h-3.5 w-3.5 mr-1.5" />
                Print
              </Button>

              {actions.map((action) => (
                <Button
                  key={action.next}
                  size="sm"
                  className="h-8 text-xs bg-orange-600 hover:bg-orange-700 text-white"
                  onClick={() =>
                    void doStatus(action.next, action.message)
                  }
                  disabled={!canManage || statusLoading}
                >
                  <Play className="h-3.5 w-3.5 mr-1.5" />
                  {action.label}
                </Button>
              ))}

              {canManage && status === "QUALITY_CHECK" && (
                <Button
                  size="sm"
                  className="h-8 text-xs bg-orange-600 hover:bg-orange-700 text-white"
                  onClick={() => void finalizeJob()}
                  disabled={finalizeLoading}
                >
                  {finalizeLoading ? (
                    <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
                  )}
                  Finalize Job
                </Button>
              )}

              {canManage && status === "READY_FOR_DELIVERY" && (
                <Button
                  size="sm"
                  className="h-8 text-xs bg-orange-600 hover:bg-orange-700 text-white"
                  onClick={() => {
                    setCollectedAmount(
                      String(Math.max(0, job.total - job.paidAmount))
                    );
                    setDeliverDialogOpen(true);
                  }}
                >
                  <CircleCheck className="h-3.5 w-3.5 mr-1.5" />
                  Mark Delivered
                </Button>
              )}
            </>
          }
        />

        <div className="flex items-center gap-2 flex-wrap mb-4 -mt-2">
          <span className="text-xs text-muted-foreground">
            Technician:
          </span>

          {canManage && <Select
            value={job.technicianId ?? "unassigned"}
            onValueChange={(v) => {
              if (v !== "unassigned") {
                void doUpdate(
                  { technicianId: v },
                  "Technician assigned",
                );
              }
            }}
          >
            <SelectTrigger className="h-8 w-52 text-xs">
              <SelectValue placeholder="Unassigned" />
            </SelectTrigger>

            <SelectContent>
  <SelectItem value="unassigned" className="text-xs">
    Unassigned
  </SelectItem>

  {(techData?.content ?? []).map((t) => (
    <SelectItem
      key={t.id}
      value={t.id}
      className="text-xs"
    >
      {t.fullName}
    </SelectItem>
  ))}
</SelectContent>
          </Select>}

          <span className="text-[11px] text-muted-foreground hidden sm:inline">
            Workflow: Created → Diagnosing → Awaiting Approval →
            Approved → In Progress → Quality Check →
            Ready for Delivery → Delivered
          </span>
        </div>
      </div>

      <JobSheetDocument
        job={job}
        onPatch={(payload) => doUpdate(payload)}
        onAddPart={addPart}
        onRemovePart={removePart}
      />

      <Dialog open={deliverDialogOpen} onOpenChange={setDeliverDialogOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-base">Record delivery payment</DialogTitle>
          </DialogHeader>
          <p className="text-xs text-muted-foreground">
            Remaining balance: {job.total > job.paidAmount
              ? `NPR ${(job.total - job.paidAmount).toLocaleString()}`
              : "NPR 0"}
          </p>
          <div className="space-y-1">
            <Label className="text-xs">Amount collected (NPR)</Label>
            <Input
              type="number"
              min={0}
              step="0.01"
              className="h-8 text-sm"
              value={collectedAmount}
              onChange={(event) => setCollectedAmount(event.target.value)}
            />
          </div>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              onClick={() => setDeliverDialogOpen(false)}
              disabled={statusLoading}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              className="h-8 text-xs"
              disabled={statusLoading}
              onClick={() => {
                const amount = collectedAmount.trim() === ""
                  ? undefined
                  : Number(collectedAmount);
                if (amount !== undefined && (!Number.isFinite(amount) || amount < 0)) {
                  toast.error("Enter a valid collected amount");
                  return;
                }
                void doStatus("DELIVERED", "Bike delivered to customer", amount);
              }}
            >
              {statusLoading ? "Saving..." : "Confirm delivery"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
