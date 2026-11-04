"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { formatNPR, humanize } from "@/lib/format";
import { PAYMENT_METHODS } from "@/lib/types";
import type { Sale, JobCard } from "@/lib/types";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Search, Loader2, Check, FileText, Wrench } from "lucide-react";
import { toast } from "sonner";

interface OutstandingTarget {
  kind: "sale" | "jobcard";
  id: string;
  number: string;
  label: string;
  balance: number;
}

function methodLabel(m: string): string {
  if (m === "CASH") return "Cash";
  if (m === "BANK_TRANSFER") return "Bank Transfer";
  if (m === "CARD") return "Card";
  if (m === "QR_WALLET") return "QR / Wallet";
  return humanize(m);
}

/**
 * Record a payment.
 * - If `sale` is provided: records against that invoice (PATCH /api/sale-details).
 * - Otherwise: opens a searchable picker of outstanding invoices & job cards
 *   and records via POST /api/payments.
 *
 * The form state lives in an inner component that Radix unmounts when the
 * dialog closes, so every open starts from a clean state without effects.
 */
export function RecordPaymentDialog({
  open,
  onOpenChange,
  sale,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  sale?: (Sale & { customer?: { name?: string | null } | null }) | null;
  onSaved?: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base">Record Payment</DialogTitle>
        </DialogHeader>
        {open && (
          <PaymentForm
            key={sale?.id ?? "picker"}
            sale={sale ?? null}
            onClose={() => onOpenChange(false)}
            onSaved={onSaved}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function PaymentForm({
  sale,
  onClose,
  onSaved,
}: {
  sale: (Sale & { customer?: { name?: string | null } | null }) | null;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const qc = useQueryClient();
  const fixed = !!sale;

  const fixedBalance = fixed && sale ? Math.max(0, sale.total - sale.paidAmount) : 0;
  const [target, setTarget] = useState<OutstandingTarget | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState("");
  const [amountStr, setAmountStr] = useState(() => (fixed ? round2(fixedBalance).toFixed(2) : ""));
  const [method, setMethod] = useState("CASH");
  const [reference, setReference] = useState("");

  // Outstanding invoices + job cards for the picker
  const outstandingQuery = useQuery({
    queryKey: ["outstanding-targets"],
    queryFn: async (): Promise<OutstandingTarget[]> => {
      const out: OutstandingTarget[] = [];
      try {
        const [unpaid, partial] = await Promise.all([
          api.get<{ items: (Sale & { customer?: { name?: string | null } | null; walkInName?: string | null })[] }>(
            "/api/sales?status=COMPLETED&paymentStatus=UNPAID"
          ),
          api.get<{ items: (Sale & { customer?: { name?: string | null } | null; walkInName?: string | null })[] }>(
            "/api/sales?status=COMPLETED&paymentStatus=PARTIALLY_PAID"
          ),
        ]);
        for (const s of [...unpaid.items, ...partial.items]) {
          out.push({
            kind: "sale",
            id: s.id,
            number: s.number,
            label: s.customer?.name ?? s.walkInName ?? "Walk-in",
            balance: Math.max(0, s.total - s.paidAmount),
          });
        }
      } catch {
        // sales API unavailable — job cards may still work
      }
      try {
        const jobs = await api.get<{ items: JobCard[] }>("/api/jobcards");
        for (const j of jobs.items) {
          const bal = Math.max(0, j.total - j.paidAmount);
          if (j.status === "CANCELLED" || bal <= 0.001) continue;
          out.push({
            kind: "jobcard",
            id: j.id,
            number: j.number,
            label: j.customer?.name ?? j.bikeRegNumber ?? "Job card",
            balance: bal,
          });
        }
      } catch {
        // jobcards API unavailable
      }
      return out;
    },
    enabled: !fixed,
  });

  const balance = fixed ? fixedBalance : target?.balance ?? 0;

  function pickTarget(t: OutstandingTarget) {
    setTarget(t);
    setAmountStr(round2(t.balance).toFixed(2));
    setPickerOpen(false);
  }

  const submit = useMutation({
    mutationFn: async () => {
      const amount = Number(amountStr);
      if (fixed && sale) {
        return api.patch(`/api/sale-details?id=${sale.id}`, {
          action: "record-payment",
          amount,
          method,
          reference: reference || undefined,
        });
      }
      if (!target) throw new Error("Select an invoice or job card first");
      return api.post("/api/payments", {
        [target.kind === "sale" ? "saleId" : "jobCardId"]: target.id,
        amount,
        method,
        reference: reference || undefined,
      });
    },
    onSuccess: () => {
      toast.success("Payment recorded");
      qc.invalidateQueries({ queryKey: ["payments"] });
      qc.invalidateQueries({ queryKey: ["sales"] });
      qc.invalidateQueries({ queryKey: ["sale"] });
      qc.invalidateQueries({ queryKey: ["jobcards"] });
      qc.invalidateQueries({ queryKey: ["outstanding-targets"] });
      onClose();
      onSaved?.();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed to record payment"),
  });

  function submitAttempt() {
    const amount = Number(amountStr);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error("Enter a valid amount greater than 0");
      return;
    }
    if (amount > balance + 0.001) {
      toast.error("Payment exceeds balance due");
      return;
    }
    submit.mutate();
  }

  const q = pickerSearch.trim().toLowerCase();
  const filteredTargets = (outstandingQuery.data ?? []).filter(
    (t) => !q || t.number.toLowerCase().includes(q) || t.label.toLowerCase().includes(q)
  );
  const invoiceTargets = filteredTargets.filter((t) => t.kind === "sale");
  const jobTargets = filteredTargets.filter((t) => t.kind === "jobcard");

  return (
    <>
      <div className="space-y-3">
        {!fixed && (
          <div className="space-y-1">
            <Label className="text-xs">Against invoice / job card *</Label>
            <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
              <PopoverTrigger asChild>
                <Button variant="outline" role="combobox" className="w-full justify-between h-9 font-normal">
                  {target ? (
                    <span className="flex items-center gap-2 truncate">
                      {target.kind === "sale" ? (
                        <FileText className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      ) : (
                        <Wrench className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      )}
                      <span className="font-mono text-xs">{target.number}</span>
                      <span className="text-xs text-muted-foreground truncate">{target.label}</span>
                    </span>
                  ) : (
                    <span className="text-muted-foreground text-sm">Select outstanding document...</span>
                  )}
                  <Search className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-80 p-0" align="start">
                <div className="p-2 border-b">
                  <Input
                    autoFocus
                    value={pickerSearch}
                    onChange={(e) => setPickerSearch(e.target.value)}
                    placeholder="Search number or name..."
                    className="h-8 text-sm"
                  />
                </div>
                <div className="max-h-64 overflow-y-auto">
                  {outstandingQuery.isLoading ? (
                    <div className="flex items-center justify-center py-6 text-xs text-muted-foreground">
                      <Loader2 className="h-4 w-4 animate-spin mr-2" /> Loading...
                    </div>
                  ) : filteredTargets.length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-6">Nothing outstanding</p>
                  ) : (
                    <>
                      {invoiceTargets.length > 0 && (
                        <p className="px-3 pt-2 pb-1 text-[10px] font-semibold uppercase text-muted-foreground tracking-wide">
                          Invoices
                        </p>
                      )}
                      {invoiceTargets.map((t) => (
                        <button
                          key={t.id}
                          className="w-full text-left px-3 py-2 text-xs hover:bg-slate-50 flex items-center justify-between gap-2"
                          onClick={() => pickTarget(t)}
                        >
                          <span className="truncate">
                            <span className="font-mono font-medium">{t.number}</span> — {t.label}
                          </span>
                          <span className="flex items-center gap-1 shrink-0">
                            <span className="text-red-600 font-medium">Bal {formatNPR(t.balance)}</span>
                            {target?.id === t.id && <Check className="h-3.5 w-3.5 text-emerald-600" />}
                          </span>
                        </button>
                      ))}
                      {jobTargets.length > 0 && (
                        <p className="px-3 pt-2 pb-1 text-[10px] font-semibold uppercase text-muted-foreground tracking-wide border-t">
                          Job Cards
                        </p>
                      )}
                      {jobTargets.map((t) => (
                        <button
                          key={t.id}
                          className="w-full text-left px-3 py-2 text-xs hover:bg-slate-50 flex items-center justify-between gap-2"
                          onClick={() => pickTarget(t)}
                        >
                          <span className="truncate">
                            <span className="font-mono font-medium">{t.number}</span> — {t.label}
                          </span>
                          <span className="flex items-center gap-1 shrink-0">
                            <span className="text-red-600 font-medium">Bal {formatNPR(t.balance)}</span>
                            {target?.id === t.id && <Check className="h-3.5 w-3.5 text-emerald-600" />}
                          </span>
                        </button>
                      ))}
                    </>
                  )}
                </div>
              </PopoverContent>
            </Popover>
          </div>
        )}

        {fixed && sale && (
          <div className="rounded border bg-slate-50 px-3 py-2 text-xs flex items-center justify-between">
            <span>
              <span className="font-mono font-medium">{sale.number}</span>{" "}
              <span className="text-muted-foreground">
                — {sale.customer?.name ?? sale.walkInName ?? "Walk-in"}
              </span>
            </span>
            <span className="text-red-600 font-medium">Bal {formatNPR(balance)}</span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label className="text-xs">Amount (Rs) *</Label>
            <Input
              type="number"
              min={0}
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
              placeholder="0.00"
              className="h-8 text-sm bg-white"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Method *</Label>
            <Select value={method} onValueChange={setMethod}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {PAYMENT_METHODS.map((m) => (
                  <SelectItem key={m} value={m} className="text-xs">
                    {methodLabel(m)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-1">
          <Label className="text-xs">Reference</Label>
          <Input
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder="Transaction / cheque no. (optional)"
            className="h-8 text-sm"
          />
        </div>
      </div>

      <DialogFooter className="gap-2 sm:gap-2">
        <Button variant="outline" size="sm" className="h-8 text-xs" onClick={onClose} disabled={submit.isPending}>
          Cancel
        </Button>
        <Button size="sm" className="h-8 text-xs" onClick={submitAttempt} disabled={submit.isPending || (!fixed && !target)}>
          {submit.isPending && <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />}
          Record Payment
        </Button>
      </DialogFooter>
    </>
  );
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
