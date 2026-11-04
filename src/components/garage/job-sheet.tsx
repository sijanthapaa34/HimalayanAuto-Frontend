"use client";

// Printable workshop job sheet — clean bordered document layout, print-friendly.
// All interactive controls live inside .no-print wrappers; the document itself
// always renders plain text so the printed sheet is clean.

import { useState } from "react";
import { ProductPicker } from "./helpers";
import { StatusBadge } from "@/components/shared/status-badge";
import { formatNPR, formatDate, formatDateTime, humanize } from "@/lib/format";
import { parseJsonArray } from "./helpers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Loader2, X } from "lucide-react";
import type { Customer, JobCard, JobCardPart, Payment, Product } from "@/lib/types";

export interface JobCardDetail extends Omit<JobCard, "customer"> {
  customer?: Customer | null;
  parts: JobCardPart[];
  payments?: Payment[];
}

const FROZEN_STATUSES = ["COMPLETED", "DELIVERED", "CANCELLED"];

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="text-[10px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 pb-1 mb-2">
      {children}
    </h3>
  );
}

function InfoField({ label, value, sub }: { label: string; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <p className="text-xs text-slate-800 truncate">{value || "—"}</p>
      {sub && <p className="text-[10px] text-slate-500 truncate">{sub}</p>}
    </div>
  );
}

export function JobSheetDocument({
  job,
  canSeeCost,
  onPatch,
  onAddPart,
  onRemovePart,
}: {
  job: JobCardDetail;
  canSeeCost: boolean;
  onPatch: (data: Record<string, unknown>) => Promise<boolean>;
  onAddPart: (productId: string, quantity: number) => Promise<void>;
  onRemovePart: (partId: string) => Promise<void>;
}) {
  const frozen = FROZEN_STATUSES.includes(job.status);
  const complaints = parseJsonArray(job.complaints);

  return (
    <div className="print-area py-2">
      <div className="mx-auto max-w-[820px] border border-slate-300 bg-white text-slate-900 shadow-none">
        <div className="p-5 sm:p-7">
          {/* Document header */}
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 pb-4 border-b-2 border-slate-800">
            <div>
              <h1 className="text-lg font-bold tracking-wide">CF MOTOR — SERVICE CENTRE</h1>
              <p className="text-[11px] text-slate-500 mt-0.5">Buddha Chowk, Pokhara · Tel: 061-560789</p>
              <p className="text-[11px] text-slate-500">Two-wheeler sales, service &amp; genuine spare parts</p>
            </div>
            <div className="sm:text-right">
              <p className="text-[10px] font-semibold tracking-[0.25em] text-slate-500">JOB CARD</p>
              <p className="text-xl font-bold font-mono">{job.number}</p>
              <p className="text-[11px] text-slate-500">{formatDateTime(job.date)}</p>
              {job.generated && (
                <span className="inline-block mt-1 text-[9px] uppercase tracking-wider border border-slate-400 text-slate-500 rounded px-1.5 py-0.5">
                  Auto-generated from appointment
                </span>
              )}
            </div>
          </div>

          {/* Info grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-5 gap-y-3 py-4 border-b border-slate-200">
            <InfoField label="Customer" value={job.customer?.name} sub={job.customer?.phone ? `+977 ${job.customer.phone}` : undefined} />
            <InfoField
              label="Motorcycle"
              value={
                job.motorcycle
                  ? `${job.motorcycle.brand} ${job.motorcycle.model}`
                  : [job.bikeBrand, job.bikeModel].filter(Boolean).join(" ")
              }
              sub={job.motorcycle ? job.motorcycle.color : job.bikeColor}
            />
            <InfoField label="Reg No" value={job.motorcycle?.regNumber ?? job.bikeRegNumber} />
            <InfoField label="Chassis No" value={job.motorcycle?.vin ?? job.bikeChassis} />
            <InfoField label="Engine No" value={job.motorcycle?.engineNumber ?? job.bikeEngine} />
            <InfoField label="Odometer" value={job.odometer != null ? `${job.odometer} km` : "—"} />
            <InfoField label="Service Type" value={humanize(job.serviceType)} />
            <div className="min-w-0">
              <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">Status / Technician</p>
              <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                <StatusBadge value={job.status} />
                {job.warrantyClaim && (
                  <span className="text-[9px] uppercase tracking-wide border border-amber-300 bg-amber-50 text-amber-700 rounded px-1 py-0">
                    Warranty
                  </span>
                )}
              </div>
              <p className="text-[10px] text-slate-500 mt-0.5 truncate">{job.technicianName ?? "Unassigned"}</p>
            </div>
          </div>

          {/* Complaints */}
          <section className="pt-4">
            <SectionTitle>Customer Reported Problems</SectionTitle>
            {complaints.length > 0 ? (
              <ul className="list-disc list-inside text-xs space-y-0.5">
                {complaints.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-slate-400">None reported</p>
            )}
          </section>

          {/* Diagnosis */}
          <DiagnosisSection key={job.diagnosis ?? ""} job={job} frozen={frozen} onPatch={onPatch} />

          {/* Work performed */}
          <WorkPerformedSection key={job.workPerformed} job={job} frozen={frozen} onPatch={onPatch} />

          {/* Spare parts */}
          <PartsSection job={job} canSeeCost={canSeeCost} frozen={frozen} onAddPart={onAddPart} onRemovePart={onRemovePart} />

          {/* Labor */}
          <LaborSection
            key={`${job.laborDesc ?? ""}|${job.laborCharge}|${job.timeSpent ?? ""}`}
            job={job}
            frozen={frozen}
            onPatch={onPatch}
          />

          {/* Totals */}
          <section className="pt-4 mt-1 border-t border-slate-200 flex justify-end">
            <div className="w-full sm:w-72 text-xs">
              <div className="flex justify-between py-0.5 text-slate-600">
                <span>Parts Total</span>
                <span className="tabular-nums">{formatNPR(job.partsTotal)}</span>
              </div>
              <div className="flex justify-between py-0.5 text-slate-600">
                <span>Labor</span>
                <span className="tabular-nums">{formatNPR(job.laborCharge)}</span>
              </div>
              <div className="flex justify-between py-1 border-t-2 border-slate-800 font-bold text-slate-900">
                <span>Grand Total</span>
                <span className="tabular-nums">{formatNPR(job.total)}</span>
              </div>
              <div className="flex justify-between py-0.5 text-slate-600">
                <span>Paid</span>
                <span className="tabular-nums">{formatNPR(job.paidAmount)}</span>
              </div>
              <div className="flex justify-between pt-1 font-semibold">
                <span>Balance Due</span>
                <span className={`tabular-nums ${job.total - job.paidAmount > 0.001 ? "text-red-600" : "text-emerald-600"}`}>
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
                    <th className="text-left font-semibold py-1">Receipt</th>
                    <th className="text-left font-semibold py-1">Method</th>
                    <th className="text-right font-semibold py-1">Amount</th>
                    <th className="text-right font-semibold py-1">Date</th>
                  </tr>
                </thead>
                <tbody>
                  {(job.payments ?? []).map((p) => (
                    <tr key={p.id} className="border-b border-slate-100">
                      <td className="py-1 font-mono text-[11px]">{p.number}</td>
                      <td className="py-1">
                        {humanize(p.method)}
                        {p.reference ? <span className="text-slate-400"> · {p.reference}</span> : null}
                      </td>
                      <td className="py-1 text-right tabular-nums">{formatNPR(p.amount)}</td>
                      <td className="py-1 text-right text-slate-500">{formatDate(p.date)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {/* Notes */}
          <NotesSection key={`${job.notes ?? ""}|${job.internalNotes ?? ""}`} job={job} frozen={frozen} onPatch={onPatch} />

          {/* Signatures */}
          <div className="mt-12 grid grid-cols-2 gap-10 text-center">
            <div className="border-t border-slate-400 pt-1 text-[10px] text-slate-500">Technician Signature</div>
            <div className="border-t border-slate-400 pt-1 text-[10px] text-slate-500">Customer Signature</div>
          </div>
        </div>
      </div>
    </div>
  );
}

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
  // Draft is initialized from the server value; the parent remounts this
  // section (via key) whenever the server value changes.
  const [draft, setDraft] = useState(job.diagnosis ?? "");

  return (
    <section className="pt-4">
      <SectionTitle>Technician Diagnosis</SectionTitle>
      <p className="min-h-[16px] whitespace-pre-wrap text-xs">{job.diagnosis || "—"}</p>
      {!frozen && (
        <div className="no-print mt-1.5">
          <Textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => {
              if (draft !== (job.diagnosis ?? "")) void onPatch({ diagnosis: draft });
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

function WorkPerformedSection({
  job,
  frozen,
  onPatch,
}: {
  job: JobCardDetail;
  frozen: boolean;
  onPatch: (data: Record<string, unknown>) => Promise<boolean>;
}) {
  const work = parseJsonArray(job.workPerformed);
  // Draft lines are initialized from the server value; the parent remounts
  // this section (via key) whenever the server value changes.
  const [lines, setLines] = useState<string[]>(() => (work.length ? work : [""]));

  const save = (next: string[]) => {
    const cleaned = next.map((s) => s.trim()).filter(Boolean);
    if (JSON.stringify(cleaned) !== JSON.stringify(work)) void onPatch({ workPerformed: cleaned });
  };

  return (
    <section className="pt-4">
      <SectionTitle>Work Performed</SectionTitle>
      {work.length > 0 ? (
        <ol className="list-decimal list-inside text-xs space-y-0.5">
          {work.map((w, i) => (
            <li key={i}>{w}</li>
          ))}
        </ol>
      ) : (
        <p className="text-xs text-slate-400">Nothing recorded yet</p>
      )}
      {!frozen && (
        <div className="no-print mt-2 space-y-1.5">
          {lines.map((line, idx) => (
            <div key={idx} className="flex items-center gap-1.5">
              <span className="text-[10px] text-slate-400 w-4 text-right">{idx + 1}.</span>
              <Input
                value={line}
                onChange={(e) => setLines((prev) => prev.map((l, i) => (i === idx ? e.target.value : l)))}
                onBlur={() => save(lines)}
                className="h-7 text-xs"
                placeholder="e.g. Engine oil & filter changed"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7 shrink-0 text-red-500 hover:text-red-700 hover:bg-red-50"
                aria-label="Remove work line"
                onClick={() => {
                  const next = lines.filter((_, i) => i !== idx);
                  setLines(next);
                  save(next);
                }}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 text-xs"
            onClick={() => setLines((prev) => [...prev, ""])}
          >
            + Add work line
          </Button>
        </div>
      )}
    </section>
  );
}

function PartsSection({
  job,
  canSeeCost,
  frozen,
  onAddPart,
  onRemovePart,
}: {
  job: JobCardDetail;
  canSeeCost: boolean;
  frozen: boolean;
  onAddPart: (productId: string, quantity: number) => Promise<void>;
  onRemovePart: (partId: string) => Promise<void>;
}) {
  const [newPart, setNewPart] = useState<Product | null>(null);
  const [qty, setQty] = useState("1");
  const [adding, setAdding] = useState(false);

  const add = async () => {
    const product = newPart;
    if (!product) {
      toast.error("Select a spare part first");
      return;
    }
    const q = Number(qty);
    if (!Number.isInteger(q) || q < 1) {
      toast.error("Quantity must be a whole number of at least 1");
      return;
    }
    setAdding(true);
    try {
      await onAddPart(product.id, q);
      setNewPart(null);
      setQty("1");
    } finally {
      setAdding(false);
    }
  };

  const editable = !frozen;
  const cols = 5 + (canSeeCost ? 1 : 0) + (editable ? 1 : 0);

  return (
    <section className="pt-4">
      <SectionTitle>Spare Parts</SectionTitle>
      <div className="border border-slate-200 rounded-sm overflow-hidden">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
              <th className="text-left font-semibold px-2 py-1.5">Part</th>
              <th className="text-left font-semibold px-2 py-1.5">SKU</th>
              <th className="text-center font-semibold px-2 py-1.5 w-12">Qty</th>
              <th className="text-right font-semibold px-2 py-1.5">Unit Price</th>
              {canSeeCost && <th className="text-right font-semibold px-2 py-1.5">Cost</th>}
              <th className="text-right font-semibold px-2 py-1.5">Line Total</th>
              {editable && <th className="w-8 no-print" />}
            </tr>
          </thead>
          <tbody>
            {job.parts.length === 0 && (
              <tr>
                <td colSpan={cols} className="px-2 py-3 text-center text-slate-400">
                  No parts added to this job
                </td>
              </tr>
            )}
            {job.parts.map((p) => (
              <tr key={p.id} className="border-b border-slate-100 last:border-b-0">
                <td className="px-2 py-1.5">
                  <span className="inline-flex items-center gap-1.5">
                    {p.name}
                    {p.deducted && (
                      <span className="text-[8px] uppercase tracking-wide border border-emerald-200 bg-emerald-50 text-emerald-700 rounded px-1">
                        Deducted
                      </span>
                    )}
                  </span>
                </td>
                <td className="px-2 py-1.5 font-mono text-[11px] text-slate-500">{p.sku ?? "—"}</td>
                <td className="px-2 py-1.5 text-center tabular-nums">{p.quantity}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">{formatNPR(p.unitPrice)}</td>
                {canSeeCost && (
                  <td className="px-2 py-1.5 text-right tabular-nums text-slate-500">
                    {formatNPR(p.product?.costPrice ?? 0)}
                  </td>
                )}
                <td className="px-2 py-1.5 text-right tabular-nums font-medium">{formatNPR(p.total)}</td>
                {editable && (
                  <td className="px-1 py-1.5 no-print">
                    <button
                      type="button"
                      aria-label={`Remove ${p.name}`}
                      className="p-1 text-red-500 hover:text-red-700"
                      onClick={() => void onRemovePart(p.id)}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-slate-50 border-t border-slate-200">
              <td colSpan={cols - 1} className="px-2 py-1.5 text-right font-semibold text-slate-600">
                Parts Total
              </td>
              <td className="px-2 py-1.5 text-right tabular-nums font-semibold">{formatNPR(job.partsTotal)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      {job.status !== "COMPLETED" && job.status !== "DELIVERED" && (
        <p className="text-[10px] italic text-slate-400 mt-1">
          Parts are reserved on this job card and deducted from stock when the job is completed.
        </p>
      )}
      {editable && (
        <div className="no-print mt-2 flex items-end gap-2 flex-wrap">
          <div className="min-w-[220px] flex-1">
            <ProductPicker value={newPart} onChange={(p) => setNewPart(p)} />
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
            {adding && <Loader2 className="h-3 w-3 mr-1 animate-spin" />} Add Part
          </Button>
        </div>
      )}
    </section>
  );
}

function LaborSection({
  job,
  frozen,
  onPatch,
}: {
  job: JobCardDetail;
  frozen: boolean;
  onPatch: (data: Record<string, unknown>) => Promise<boolean>;
}) {
  // Drafts are initialized from the server value; the parent remounts this
  // section (via key) whenever the server values change.
  const [desc, setDesc] = useState(job.laborDesc ?? "");
  const [charge, setCharge] = useState(job.laborCharge ? String(job.laborCharge) : "");
  const [hours, setHours] = useState(job.timeSpent != null ? String(job.timeSpent) : "");

  const save = () => {
    void onPatch({
      laborDesc: desc,
      laborCharge: charge === "" ? 0 : Number(charge),
      timeSpent: hours === "" ? null : Number(hours),
    });
  };

  return (
    <section className="pt-4">
      <SectionTitle>Labor</SectionTitle>
      <div className="text-xs">
        <p>{job.laborDesc || "—"}</p>
        <p className="text-[11px] text-slate-500 mt-0.5">
          {job.laborCharge > 0 ? formatNPR(job.laborCharge) : "No labor charge"}
          {job.timeSpent != null ? ` · ${job.timeSpent} hr spent` : ""}
        </p>
      </div>
      {!frozen && (
        <div className="no-print mt-2 grid grid-cols-1 sm:grid-cols-4 gap-2">
          <Input
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            className="h-8 text-xs"
            placeholder="Labor description"
          />
          <Input
            type="number"
            min={0}
            value={charge}
            onChange={(e) => setCharge(e.target.value)}
            className="h-8 text-xs"
            placeholder="Labor charge (Rs.)"
          />
          <Input
            type="number"
            min={0}
            step="0.5"
            value={hours}
            onChange={(e) => setHours(e.target.value)}
            className="h-8 text-xs"
            placeholder="Hours spent"
          />
          <Button type="button" variant="outline" size="sm" className="h-8 text-xs" onClick={save}>
            Save Labor
          </Button>
        </div>
      )}
    </section>
  );
}

function NotesSection({
  job,
  frozen,
  onPatch,
}: {
  job: JobCardDetail;
  frozen: boolean;
  onPatch: (data: Record<string, unknown>) => Promise<boolean>;
}) {
  // Drafts are initialized from the server value; the parent remounts this
  // section (via key) whenever the server values change.
  const [notes, setNotes] = useState(job.notes ?? "");
  const [internal, setInternal] = useState(job.internalNotes ?? "");

  return (
    <>
      <section className="pt-4">
        <SectionTitle>Notes</SectionTitle>
        <p className="min-h-[16px] whitespace-pre-wrap text-xs">{job.notes || "—"}</p>
        {!frozen && (
          <div className="no-print mt-1.5">
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onBlur={() => {
                if (notes !== (job.notes ?? "")) void onPatch({ notes });
              }}
              rows={2}
              className="min-h-14 text-xs"
              placeholder="Notes printed on the job sheet (saved on blur)..."
            />
          </div>
        )}
      </section>
      <section className="pt-4 no-print">
        <SectionTitle>Internal Notes — Not Printed</SectionTitle>
        <p className="min-h-[16px] whitespace-pre-wrap text-xs text-slate-500">{job.internalNotes || "—"}</p>
        {!frozen && (
          <div className="mt-1.5">
            <Textarea
              value={internal}
              onChange={(e) => setInternal(e.target.value)}
              onBlur={() => {
                if (internal !== (job.internalNotes ?? "")) void onPatch({ internalNotes: internal });
              }}
              rows={2}
              className="min-h-14 text-xs"
              placeholder="Staff-only remarks (saved on blur)..."
            />
          </div>
        )}
      </section>
    </>
  );
}
