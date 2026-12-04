"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth, useNav } from "@/lib/store";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { formatNPR, formatNepalDateTime, humanize } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import type { Payment, Sale } from "@/lib/types";
import { toast } from "sonner";
import {
  Printer,
  Wallet,
  Check,
  Ban,
  Receipt,
  ArrowLeft,
} from "lucide-react";
import { InvoiceDocument } from "./invoice-document";
import { RecordPaymentDialog } from "./record-payment-dialog";

export function InvoiceDetailsView({ params }: { params: Record<string, string> }) {
  const navigate = useNav((s) => s.navigate);
  const role = useAuth((s) => s.user?.role);
  const canManageStatuses = role === "ADMIN" || role === "SALES";
  const qc = useQueryClient();

  const [payOpen, setPayOpen] = useState(false);
  const [saleStatusTarget, setSaleStatusTarget] = useState<"INVOICED" | "CANCELLED" | null>(null);
  const [saleStatusReason, setSaleStatusReason] = useState("");
  const [paymentStatusTarget, setPaymentStatusTarget] = useState<{
    payment: Payment;
    status: "CLEARED" | "BOUNCED";
  } | null>(null);
  const [paymentStatusReason, setPaymentStatusReason] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["sale", params.id],
    queryFn: () => api.get<Sale>(`/api/sales/${params.id}`),
    enabled: !!params.id,
    retry: 1,
  });
  const sale = data ?? null;
  const balance = sale?.outstanding ?? 0;

  async function invalidateAll() {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["sale", params.id] }),
      qc.invalidateQueries({ queryKey: ["sales"] }),
      qc.invalidateQueries({ queryKey: ["sales", "statistics"] }),
      qc.invalidateQueries({ queryKey: ["payments"] }),
      qc.invalidateQueries({ queryKey: ["products"] }),
      qc.invalidateQueries({ queryKey: ["motorcycles"] }),
      qc.invalidateQueries({ queryKey: ["pos-products"] }),
    ]);
  }

  const saleStatusMutation = useMutation({
    mutationFn: ({ status, reason }: { status: "INVOICED" | "CANCELLED"; reason?: string }) =>
      api.patch<Sale>(`/api/sales/${params.id}/status`, { status, reason }),
    onSuccess: async (updated, variables) => {
      qc.setQueryData(["sale", params.id], updated);
      toast.success(variables.status === "INVOICED" ? "Invoice issued and stock deducted" : "Draft sale cancelled");
      await invalidateAll();
      setSaleStatusTarget(null);
      setSaleStatusReason("");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed to change sale status"),
  });

  const paymentStatusMutation = useMutation({
    mutationFn: ({ paymentId, status, reason }: {
      paymentId: string;
      status: "CLEARED" | "BOUNCED";
      reason?: string;
    }) => api.patch<Payment>(`/api/payments/${paymentId}/status`, { status, reason }),
    onSuccess: async (_updated, variables) => {
      toast.success(variables.status === "CLEARED" ? "Cheque cleared" : "Cheque marked as bounced");
      await invalidateAll();
      setPaymentStatusTarget(null);
      setPaymentStatusReason("");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed to change payment status"),
  });

  if (isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-96 w-full max-w-3xl mx-auto" />
      </div>
    );
  }

  if (!sale) {
    return (
      <EmptyState
        icon={Receipt}
        title="Invoice not found"
        description="The requested invoice does not exist or was removed."
        action={
          <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => navigate("sales")}>
            <ArrowLeft className="h-3.5 w-3.5 mr-1.5" /> Back to sales
          </Button>
        }
      />
    );
  }

  const showPayButton =
    ["INVOICED", "PARTIAL"].includes(sale.status) && balance > 0.001;

  return (
    <div>
      {/* ===== Toolbar (no print) ===== */}
      <div className="no-print">
        <PageHeader
          title={`Invoice ${sale.invoiceNo}`}
          description={`${formatNepalDateTime(sale.invoicedAt ?? sale.createdAt)} · ${humanize(sale.status)}`}
          onBack={() => navigate("sales")}
          actions={
            <>
              <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => window.print()}>
                <Printer className="h-3.5 w-3.5 mr-1.5" /> Print
              </Button>
              {showPayButton && canManageStatuses && (
                <Button size="sm" className="h-8 text-xs" onClick={() => setPayOpen(true)}>
                  <Wallet className="h-3.5 w-3.5 mr-1.5" /> Record Payment
                </Button>
              )}
              {canManageStatuses && sale.status === "DRAFT" && (
                <Button
                  size="sm"
                  className="h-8 text-xs"
                  onClick={() => setSaleStatusTarget("INVOICED")}
                  disabled={saleStatusMutation.isPending}
                >
                  <Check className="h-3.5 w-3.5 mr-1.5" /> Issue Invoice
                </Button>
              )}
              {canManageStatuses && sale.status === "DRAFT" && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs text-red-600 border-red-200 hover:bg-red-50"
                  onClick={() => {
                    setSaleStatusReason("");
                    setSaleStatusTarget("CANCELLED");
                  }}
                  disabled={saleStatusMutation.isPending}
                >
                  <Ban className="h-3.5 w-3.5 mr-1.5" /> Cancel Draft
                </Button>
              )}
            </>
          }
        />
      </div>

      {/* ===== Printable document ===== */}
      <div className="print-area">
        <InvoiceDocument sale={sale} />
      </div>

      {/* ===== Extra info (no print) ===== */}
      <Card className="no-print border shadow-none max-w-3xl mx-auto mt-4">
        <CardContent className="p-4 text-xs space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge value={sale.status} />
          </div>
          <Separator />
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div>
              <p className="text-[10px] uppercase text-muted-foreground tracking-wide">Subtotal</p>
              <p className="font-medium tabular-nums">{formatNPR(sale.subtotal)}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase text-muted-foreground tracking-wide">Discount</p>
              <p className="font-medium tabular-nums">{formatNPR(sale.discount)}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase text-muted-foreground tracking-wide">Taxable Amount</p>
              <p className="font-medium tabular-nums">{formatNPR(sale.taxableAmount)}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase text-muted-foreground tracking-wide">VAT (13%)</p>
              <p className="font-medium tabular-nums">{formatNPR(sale.vatAmount)}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase text-muted-foreground tracking-wide">Balance</p>
              <p className={`font-medium tabular-nums ${balance > 0 ? "text-red-600" : "text-emerald-700"}`}>
                {formatNPR(balance)}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="no-print border shadow-none max-w-3xl mx-auto mt-4">
        <CardContent className="p-4 space-y-3">
          <h2 className="text-sm font-semibold">Payments</h2>
          {sale.payments.length === 0 ? (
            <p className="text-xs text-muted-foreground">No payments recorded.</p>
          ) : sale.payments.map((payment) => (
            <div key={payment.id} className="flex flex-wrap items-center justify-between gap-3 border-t pt-3 text-xs">
              <div className="min-w-0">
                <p className="font-medium">
                  {humanize(payment.method)} · {formatNPR(payment.amount)}
                </p>
                <p className="text-muted-foreground">
                  {payment.reference ?? "No reference"} · {formatNepalDateTime(payment.clearedAt ?? payment.createdAt)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge value={payment.status} />
                {canManageStatuses && payment.status === "PENDING" && payment.method === "CHEQUE" && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs"
                      disabled={paymentStatusMutation.isPending}
                      onClick={() => setPaymentStatusTarget({ payment, status: "CLEARED" })}
                    >
                      <Check className="mr-1 h-3.5 w-3.5" /> Clear
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs text-red-600"
                      disabled={paymentStatusMutation.isPending}
                      onClick={() => {
                        setPaymentStatusReason("");
                        setPaymentStatusTarget({ payment, status: "BOUNCED" });
                      }}
                    >
                      <Ban className="mr-1 h-3.5 w-3.5" /> Bounce
                    </Button>
                  </>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* ===== Dialogs ===== */}
      <RecordPaymentDialog open={payOpen} onOpenChange={setPayOpen} sale={sale} onSaved={invalidateAll} />

      <ConfirmDialog
        open={saleStatusTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setSaleStatusTarget(null);
            setSaleStatusReason("");
          }
        }}
        title={saleStatusTarget === "CANCELLED" ? `Cancel draft ${sale.invoiceNo}?` : `Issue invoice ${sale.invoiceNo}?`}
        description={saleStatusTarget === "CANCELLED"
          ? "This permanently cancels the draft. No stock has been deducted."
          : "Issuing this invoice deducts stock and marks the sale as INVOICED."}
        confirmLabel={saleStatusTarget === "CANCELLED" ? "Cancel Draft" : "Issue Invoice"}
        destructive={saleStatusTarget === "CANCELLED"}
        loading={saleStatusMutation.isPending}
        reasonInput={saleStatusTarget === "CANCELLED" ? {
          value: saleStatusReason,
          onChange: setSaleStatusReason,
          label: "Cancellation reason",
          placeholder: "Enter why this draft is being cancelled",
          maxLength: 200,
          required: true,
        } : undefined}
        onConfirm={() => {
          if (saleStatusTarget) {
            saleStatusMutation.mutate({
              status: saleStatusTarget,
              reason: saleStatusReason,
            });
          }
        }}
      />

      <ConfirmDialog
        open={paymentStatusTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setPaymentStatusTarget(null);
            setPaymentStatusReason("");
          }
        }}
        title={paymentStatusTarget?.status === "BOUNCED" ? "Mark cheque as bounced?" : "Clear this cheque?"}
        description={paymentStatusTarget?.status === "BOUNCED"
          ? "The payment will no longer count toward the cleared balance."
          : "This confirms the cheque cleared into the showroom account."}
        confirmLabel={paymentStatusTarget?.status === "BOUNCED" ? "Bounce Cheque" : "Clear Cheque"}
        destructive={paymentStatusTarget?.status === "BOUNCED"}
        loading={paymentStatusMutation.isPending}
        reasonInput={paymentStatusTarget?.status === "BOUNCED" ? {
          value: paymentStatusReason,
          onChange: setPaymentStatusReason,
          label: "Reason for bounce",
          placeholder: "Enter the bank return reason",
          maxLength: 500,
          required: true,
        } : undefined}
        onConfirm={() => {
          if (paymentStatusTarget) {
            paymentStatusMutation.mutate({
              paymentId: paymentStatusTarget.payment.id,
              status: paymentStatusTarget.status,
              reason: paymentStatusReason,
            });
          }
        }}
      />
    </div>
  );
}
