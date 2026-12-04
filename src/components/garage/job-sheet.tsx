
"use client";

// Printable workshop job sheet — clean bordered document layout.
// API fields are aligned with JobCardController's JobCardDetail response.

import { useState } from "react";
import { ProductPicker, type PickerProduct } from "./helpers";
import { StatusBadge } from "@/components/shared/status-badge";
import {
  formatNPR,
  formatDate,
  formatDateTime,
  humanize,
} from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Loader2, X } from "lucide-react";
type JobCardPayment = {
  id: string;
  number?: string | null;
  method: string;
  amount: number;
  reference?: string | null;
  date?: string | null;
};

type JobCardMotorcycle = {
  id?: string;
  brandName?: string | null;
  modelName?: string | null;
  year?: number | string | null;
  color?: string | null;
  regNo?: string | null;
  vin?: string | null;
  engineNo?: string | null;
};

/**
 * Matches the JobCardPart object returned by the backend.
 * Legacy optional fields are retained as fallbacks for older responses.
 */
type JobSheetPart = {
  id: string;
  inventoryItemId: string | null;
  partNo: string | null;
  description: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
  // stockDeducted: boolean;
  isWarrantyPart: boolean;
  addedBy: string | null;

  // Optional legacy fields
  name?: string;
  sku?: string | null;
  quantity?: number;
  total?: number;
  deducted?: boolean;
  product?: {
    costPrice?: number | null;
  } | null;
};

export interface JobCardDetail {
  id: string;
  jobCardNo: string;
  status: string;
  serviceType: string;

  customerId: string;
  customerName: string | null;
  customerPhone: string | null;

  motorcycleId: string | null;
  motorcycle?: JobCardMotorcycle | null;

  bikeBrand: string | null;
  bikeModel: string | null;
  bikeRegNo: string | null;
  bikeEngineNo: string | null;
  bikeColor: string | null;

  serviceAdvisorId: string | null;
  serviceAdvisorName: string | null;
  technicianId: string | null;
  technicianName: string | null;

  odometerKm: number | null;
  complaints: string[] | string | null;
  diagnosis: string | null;

  warrantyClaim: boolean;
  internalNotes: string | null;

  laborCharge: number;
  partsTotal: number;
  total: number;
  paidAmount: number;

  saleId: string | null;
  parts: JobSheetPart[];
  payments?: JobCardPayment[];

  assignedAt: string | null;
  completedAt: string | null;
  deliveredAt: string | null;
  createdAt: string;
}

const FROZEN_STATUSES = [
  "DELIVERED",
  "CANCELLED_BY_CUSTOMER",
  "CANCELLED_BY_SHOWROOM",
];

function toStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter(
      (item): item is string => typeof item === "string",
    );
  }

  if (typeof value !== "string" || !value.trim()) {
    return [];
  }

  try {
    const parsed: unknown = JSON.parse(value);

    if (Array.isArray(parsed)) {
      return parsed.filter(
        (item): item is string => typeof item === "string",
      );
    }
  } catch {
    // Treat ordinary text as a single entry.
  }

  return [value];
}

function SectionTitle({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <h3 className="text-[10px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 pb-1 mb-2">
      {children}
    </h3>
  );
}

function InfoField({
  label,
  value,
  sub,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">
        {label}
      </p>
      <p className="text-xs text-slate-800 truncate">
        {value || "—"}
      </p>
      {sub && (
        <p className="text-[10px] text-slate-500 truncate">
          {sub}
        </p>
      )}
    </div>
  );
}

export function JobSheetDocument({
  job,
  onPatch,
  onAddPart,
  onRemovePart,
}: {
  job: JobCardDetail;
  onPatch: (data: Record<string, unknown>) => Promise<boolean>;
  onAddPart: (productId: string, quantity: number) => Promise<void>;
  onRemovePart: (partId: string) => Promise<void>;
}) {
  const frozen = FROZEN_STATUSES.includes(job.status);
  const complaints = toStringArray(job.complaints);

  const motorcycleName = job.motorcycle
    ? [
        job.motorcycle.brandName,
        job.motorcycle.modelName,
        job.motorcycle.year,
      ]
        .filter(Boolean)
        .join(" ")
    : [job.bikeBrand, job.bikeModel]
        .filter(Boolean)
        .join(" ");

  const motorcycleColor =
    job.motorcycle?.color ?? job.bikeColor;

  const registrationNumber =
    job.motorcycle?.regNo ?? job.bikeRegNo;

  const engineNumber =
    job.motorcycle?.engineNo ?? job.bikeEngineNo;

  return (
    <div className="print-area py-2">
      <div className="mx-auto max-w-[820px] border border-slate-300 bg-white text-slate-900 shadow-none">
        <div className="p-5 sm:p-7">
          {/* Document header */}
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 pb-4 border-b-2 border-slate-800">
            <div>
              <h1 className="text-lg font-bold tracking-wide">
                Himalayan Auto Nexus — SERVICE CENTRE
              </h1>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Buddha Chowk, Pokhara · Tel: 061-560789
              </p>
              <p className="text-[11px] text-slate-500">
                Two-wheeler sales, service &amp; genuine spare parts
              </p>
            </div>

            <div className="sm:text-right">
              <p className="text-[10px] font-semibold tracking-[0.25em] text-slate-500">
                JOB CARD
              </p>
              <p className="text-xl font-bold font-mono">
                {job.jobCardNo}
              </p>
              <p className="text-[11px] text-slate-500">
                {formatDateTime(job.createdAt)}
              </p>
            </div>
          </div>

          {/* Customer and motorcycle information */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-5 gap-y-3 py-4 border-b border-slate-200">
            <InfoField
              label="Customer"
              value={job.customerName}
              sub={
                job.customerPhone
                  ? `+977 ${job.customerPhone}`
                  : undefined
              }
            />

            <InfoField
              label="Motorcycle"
              value={motorcycleName}
              sub={motorcycleColor}
            />

            <InfoField
              label="Reg No"
              value={registrationNumber}
            />

            <InfoField
              label="Chassis No"
              value={job.motorcycle?.vin}
            />

            <InfoField
              label="Engine No"
              value={engineNumber}
            />

            <InfoField
              label="Odometer"
              value={
                job.odometerKm != null
                  ? `${job.odometerKm.toLocaleString()} km`
                  : "—"
              }
            />

            <InfoField
              label="Service Type"
              value={humanize(job.serviceType)}
            />

            <div className="min-w-0">
              <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">
                Status / Technician
              </p>

              <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                <StatusBadge value={job.status} />

                {job.warrantyClaim && (
                  <span className="text-[9px] uppercase tracking-wide border border-amber-300 bg-amber-50 text-amber-700 rounded px-1 py-0">
                    Warranty
                  </span>
                )}
              </div>

              <p className="text-[10px] text-slate-500 mt-0.5 truncate">
                {job.technicianName ?? "Unassigned"}
              </p>

              {job.serviceAdvisorName && (
                <p className="text-[10px] text-slate-500 truncate">
                  Advisor: {job.serviceAdvisorName}
                </p>
              )}
            </div>
          </div>

          {/* Customer complaints */}
          <section className="pt-4">
            <SectionTitle>
              Customer Reported Problems
            </SectionTitle>

            {complaints.length > 0 ? (
              <ul className="list-disc list-inside text-xs space-y-0.5">
                {complaints.map((complaint, index) => (
                  <li key={index}>{complaint}</li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-slate-400">
                None reported
              </p>
            )}
          </section>

          {/* Diagnosis */}
          <DiagnosisSection
            key={job.diagnosis ?? ""}
            job={job}
            frozen={frozen}
            onPatch={onPatch}
          />

          {/* Spare parts */}
          <PartsSection
            job={job}
            frozen={frozen}
            onAddPart={onAddPart}
            onRemovePart={onRemovePart}
          />

          {/* Labor */}
          <LaborSection
            key={job.laborCharge}
            job={job}
            frozen={frozen}
            onPatch={onPatch}
          />

          {/* Totals */}
          <section className="pt-4 mt-1 border-t border-slate-200 flex justify-end">
            <div className="w-full sm:w-72 text-xs">
              <div className="flex justify-between py-0.5 text-slate-600">
                <span>Parts Total</span>
                <span className="tabular-nums">
                  {formatNPR(job.partsTotal)}
                </span>
              </div>

              <div className="flex justify-between py-0.5 text-slate-600">
                <span>Labor</span>
                <span className="tabular-nums">
                  {formatNPR(job.laborCharge)}
                </span>
              </div>

              <div className="flex justify-between py-1 border-t-2 border-slate-800 font-bold text-slate-900">
                <span>Grand Total</span>
                <span className="tabular-nums">
                  {formatNPR(job.total)}
                </span>
              </div>

              <div className="flex justify-between py-0.5 text-slate-600">
                <span>Paid</span>
                <span className="tabular-nums">
                  {formatNPR(job.paidAmount)}
                </span>
              </div>

              <div className="flex justify-between pt-1 font-semibold">
                <span>Balance Due</span>
                <span
                  className={`tabular-nums ${
                    job.total - job.paidAmount > 0.001
                      ? "text-red-600"
                      : "text-emerald-600"
                  }`}
                >
                  {formatNPR(job.total - job.paidAmount)}
                </span>
              </div>
            </div>
          </section>

          {/* Payments */}
          {(job.payments?.length ?? 0) > 0 && (
            <section className="pt-4">
              <SectionTitle>Payments Received</SectionTitle>

              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="text-left font-semibold py-1">
                      Receipt
                    </th>
                    <th className="text-left font-semibold py-1">
                      Method
                    </th>
                    <th className="text-right font-semibold py-1">
                      Amount
                    </th>
                    <th className="text-right font-semibold py-1">
                      Date
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {(job.payments ?? []).map((payment) => (
                    <tr
                      key={payment.id}
                      className="border-b border-slate-100"
                    >
                      <td className="py-1 font-mono text-[11px]">
                        {payment.number}
                      </td>

                      <td className="py-1">
                        {humanize(payment.method)}
                        {payment.reference ? (
                          <span className="text-slate-400">
                            {" "}· {payment.reference}
                          </span>
                        ) : null}
                      </td>

                      <td className="py-1 text-right tabular-nums">
                        {formatNPR(payment.amount)}
                      </td>

                      <td className="py-1 text-right text-slate-500">
                        {formatDate(payment.date)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {/* Notes */}
          {/* <NotesSection
            key={`${job.notes ?? ""}|${job.internalNotes ?? ""}`}
            job={job}
            frozen={frozen}
            onPatch={onPatch}
          /> */}

          {/* Signatures */}
          {/* <div className="mt-12 grid grid-cols-2 gap-10 text-center">
            <div className="border-t border-slate-400 pt-1 text-[10px] text-slate-500">
              Technician Signature
            </div>
            <div className="border-t border-slate-400 pt-1 text-[10px] text-slate-500">
              Customer Signature
            </div>
          </div> */}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Diagnosis
// ---------------------------------------------------------------------------

function DiagnosisSection({
  job,
  frozen,
  onPatch,
}: {
  job: JobCardDetail;
  frozen: boolean;
  onPatch: (data: Record<string, unknown>) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState(job.diagnosis ?? "");

  return (
    <section className="pt-4">
      <SectionTitle>Technician Diagnosis</SectionTitle>

      <p className="min-h-[16px] whitespace-pre-wrap text-xs">
        {job.diagnosis || "—"}
      </p>

      {!frozen && (
        <div className="no-print mt-1.5">
          <Textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => {
              if (draft !== (job.diagnosis ?? "")) {
                void onPatch({ diagnosis: draft });
              }
            }}
            rows={2}
            className="min-h-14 text-xs"
            placeholder="Findings after inspection (saved on blur)..."
          />
        </div>
      )}
    </section>
  );
}


// ---------------------------------------------------------------------------
// Spare parts
// ---------------------------------------------------------------------------

function PartsSection({
  job,
  frozen,
  onAddPart,
  onRemovePart,
}: {
  job: JobCardDetail;
  frozen: boolean;
  onAddPart: (productId: string, quantity: number) => Promise<void>;
  onRemovePart: (partId: string) => Promise<void>;
}) {
  const [newPart, setNewPart] = useState<PickerProduct | null>(null);
  const [qty, setQty] = useState("1");
  const [adding, setAdding] = useState(false);

  const add = async () => {
    const product = newPart;

    if (!product) {
      toast.error("Select a spare part first");
      return;
    }

    const quantity = Number(qty);

    if (!Number.isInteger(quantity) || quantity < 1) {
      toast.error(
        "Quantity must be a whole number of at least 1",
      );
      return;
    }

    setAdding(true);

    try {
      await onAddPart(product.id, quantity);
      setNewPart(null);
      setQty("1");
    } finally {
      setAdding(false);
    }
  };

  const editable = !frozen;
  const cols = 6 + (editable ? 1 : 0);

  return (
    <section className="pt-4">
      <SectionTitle>Spare Parts</SectionTitle>

      <div className="border border-slate-200 rounded-sm overflow-hidden">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
              <th className="text-left font-semibold px-2 py-1.5">
                Part
              </th>
              <th className="text-left font-semibold px-2 py-1.5">
                SKU
              </th>
              <th className="text-center font-semibold px-2 py-1.5 w-12">
                Qty
              </th>
              <th className="text-right font-semibold px-2 py-1.5">
                Unit Price
              </th>
              <th className="text-right font-semibold px-2 py-1.5">
                Cost
              </th>
              <th className="text-right font-semibold px-2 py-1.5">
                Line Total
              </th>
              {editable && <th className="w-8 no-print" />}
            </tr>
          </thead>

          <tbody>
            {job.parts.length === 0 && (
              <tr>
                <td
                  colSpan={cols}
                  className="px-2 py-3 text-center text-slate-400"
                >
                  No parts added to this job
                </td>
              </tr>
            )}

            {job.parts.map((part) => {
              const partName =
                part.description || part.name || "—";

              const partSku =
                part.partNo ?? part.sku ?? null;

              const partQuantity =
                part.qty ?? part.quantity ?? 0;

              const lineTotal =
                part.lineTotal ?? part.total ?? 0;

              // const stockDeducted =
              //   part.stockDeducted ?? part.deducted ?? false;

              const costPrice = part.product?.costPrice;

              return (
                <tr
                  key={part.id}
                  className="border-b border-slate-100 last:border-b-0"
                >
                  <td className="px-2 py-1.5">
                    <span className="inline-flex items-center gap-1.5">
                      {partName}

                      {/* {stockDeducted && (
                        <span className="text-[8px] uppercase tracking-wide border border-emerald-200 bg-emerald-50 text-emerald-700 rounded px-1">
                          Deducted
                        </span>
                      )} */}
                    </span>
                  </td>

                  <td className="px-2 py-1.5 font-mono text-[11px] text-slate-500">
                    {partSku || "—"}
                  </td>

                  <td className="px-2 py-1.5 text-center tabular-nums">
                    {partQuantity}
                  </td>

                  <td className="px-2 py-1.5 text-right tabular-nums">
                    {formatNPR(part.unitPrice)}
                  </td>

                  <td className="px-2 py-1.5 text-right tabular-nums text-slate-500">
                    {costPrice != null
                      ? formatNPR(costPrice)
                      : "—"}
                  </td>

                  <td className="px-2 py-1.5 text-right tabular-nums font-medium">
                    {formatNPR(lineTotal)}
                  </td>

                  {editable && (
                    <td className="px-1 py-1.5 no-print">
                      <button
                        type="button"
                        aria-label={`Remove ${partName}`}
                        className="p-1 text-red-500 hover:text-red-700"
                        onClick={() =>
                          void onRemovePart(part.id)
                        }
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>

          <tfoot>
            <tr className="bg-slate-50 border-t border-slate-200">
              <td
                colSpan={cols - 1}
                className="px-2 py-1.5 text-right font-semibold text-slate-600"
              >
                Parts Total
              </td>

              <td className="px-2 py-1.5 text-right tabular-nums font-semibold">
                {formatNPR(job.partsTotal)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {job.status !== "COMPLETED" &&
        job.status !== "DELIVERED" && (
          <p className="text-[10px] italic text-slate-400 mt-1">
            Stock deduction status is shown for each part above.
          </p>
        )}

      {editable && (
        <div className="no-print mt-2 flex items-end gap-2 flex-wrap">
          <div className="min-w-[220px] flex-1">
            <ProductPicker
              value={newPart}
              onChange={(product) => setNewPart(product)}
            />
          </div>

          <Input
            type="number"
            min={1}
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            className="h-8 w-20 text-xs"
            aria-label="Quantity"
          />

          <Button
            type="button"
            size="sm"
            className="h-8 text-xs bg-orange-600 hover:bg-orange-700 text-white"
            onClick={() => void add()}
            disabled={adding}
          >
            {adding && (
              <Loader2 className="h-3 w-3 mr-1 animate-spin" />
            )}
            Add Part
          </Button>
        </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Labor
// ---------------------------------------------------------------------------


function LaborSection({
  job,
  frozen,
  onPatch,
}: {
  job: JobCardDetail;
  frozen: boolean;
  onPatch: (data: Record<string, unknown>) => Promise<boolean>;
}) {
  const [charge, setCharge] = useState(
    String(job.laborCharge ?? 0),
  );

  return (
    <section className="pt-4">
      <SectionTitle>Labor Charge</SectionTitle>

      <div className="text-xs font-medium">
        {formatNPR(job.laborCharge)}
      </div>

      {!frozen && (
        <div className="no-print mt-2 flex items-center gap-2">
          <Input
            type="number"
            min={0}
            value={charge}
            onChange={(e) => setCharge(e.target.value)}
            className="h-8 w-40 text-xs"
            placeholder="Labor charge (Rs.)"
          />

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 text-xs"
            onClick={() =>
              void onPatch({
                laborCharge: charge === "" ? 0 : Number(charge),
              })
            }
          >
            Save Labor Charge
          </Button>
        </div>
      )}
    </section>
  );
}
