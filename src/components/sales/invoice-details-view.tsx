"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth, useNav } from "@/lib/store";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { formatNPR, formatDateTime, humanize } from "@/lib/format";
import { can } from "@/lib/permissions";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import {
  Printer,
  Wallet,
  Check,
  X,
  Ban,
  Receipt,
  ArrowLeft,
} from "lucide-react";
import { InvoiceDocument, type SaleWithDetails } from "./invoice-document";
import { RecordPaymentDialog } from "./record-payment-dialog";

export function InvoiceDetailsView({ params }: { params: Record<string, string> }) {
  const navigate = useNav((s) => s.navigate);
  const user = useAuth((s) => s.user);
  const qc = useQueryClient();
  const isAdmin = user?.role === "ADMIN";
  const canRecord = can(user, "record_payments");

  const [payOpen, setPayOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [approveOpen, setApproveOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["sale", params.id],
    queryFn: () => api.get<{ sale: SaleWithDetails }>(`/api/sale-details?id=${params.id}`),
    enabled: !!params.id,
    retry: 1,
  });
  const sale = data?.sale ?? null;
  const balance = sale ? Math.max(0, sale.total - sale.paidAmount) : 0;

  function invalidateAll() {
    qc.invalidateQueries({ queryKey: ["sale", params.id] });
    qc.invalidateQueries({ queryKey: ["sales"] });
    qc.invalidateQueries({ queryKey: ["payments"] });
    qc.invalidateQueries({ queryKey: ["products"] });
    qc.invalidateQueries({ queryKey: ["motorcycles"] });
    qc.invalidateQueries({ queryKey: ["pos-products"] });
  }

  const actionMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      api.patch<{ sale: SaleWithDetails }>(`/api/sale-details?id=${params.id}`, payload),
    onSuccess: (_res, payload) => {
      const action = String(payload.action ?? "");
      if (action === "approve") toast.success("Sale approved — stock deducted and invoice completed");
      if (action === "reject") toast.success("Discount request rejected — invoice cancelled");
      if (action === "cancel") toast.success("Invoice cancelled — stock restored");
      invalidateAll();
      setApproveOpen(false);
      setRejectOpen(false);
      setCancelOpen(false);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Action failed"),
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

  const showPayButton = sale.status === "COMPLETED" && balance > 0.001 && canRecord;

  return (
    <div>
      {/* ===== Toolbar (no print) ===== */}
      <div className="no-print">
        <PageHeader
          title={`Invoice ${sale.number}`}
          description={`${formatDateTime(sale.date)} · ${humanize(sale.type)} sale`}
          onBack={() => navigate("sales")}
          actions={
            <>
              <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => window.print()}>
                <Printer className="h-3.5 w-3.5 mr-1.5" /> Print
              </Button>
              {showPayButton && (
                <Button size="sm" className="h-8 text-xs" onClick={() => setPayOpen(true)}>
                  <Wallet className="h-3.5 w-3.5 mr-1.5" /> Record Payment
                </Button>
              )}
              {sale.status === "PENDING_APPROVAL" && isAdmin && (
                <>
                  <Button size="sm" className="h-8 text-xs" onClick={() => setApproveOpen(true)}>
                    <Check className="h-3.5 w-3.5 mr-1.5" /> Approve
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 text-xs text-red-600 border-red-200 hover:bg-red-50"
                    onClick={() => setRejectOpen(true)}
                  >
                    <X className="h-3.5 w-3.5 mr-1.5" /> Reject
                  </Button>
                </>
              )}
              {sale.status === "COMPLETED" && isAdmin && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs text-red-600 border-red-200 hover:bg-red-50"
                  onClick={() => setCancelOpen(true)}
                >
                  <Ban className="h-3.5 w-3.5 mr-1.5" /> Cancel Invoice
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
            <StatusBadge value={sale.paymentStatus} />
            {sale.discountApprovedBy && (
              <span className="text-muted-foreground">Discount approved by {sale.discountApprovedBy}</span>
            )}
          </div>
          <Separator />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <p className="text-[10px] uppercase text-muted-foreground tracking-wide">Subtotal</p>
              <p className="font-medium tabular-nums">{formatNPR(sale.subtotal)}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase text-muted-foreground tracking-wide">Discount</p>
              <p className="font-medium tabular-nums">{formatNPR(sale.discountTotal)}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase text-muted-foreground tracking-wide">Tax ({sale.taxPercent}%)</p>
              <p className="font-medium tabular-nums">{formatNPR(sale.taxAmount)}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase text-muted-foreground tracking-wide">Balance</p>
              <p className={`font-medium tabular-nums ${balance > 0 ? "text-red-600" : "text-emerald-700"}`}>
                {formatNPR(balance)}
              </p>
            </div>
          </div>
          {sale.notes && (
            <p className="text-muted-foreground pt-1">
              <span className="font-medium text-slate-700">Notes: </span>
              {sale.notes}
            </p>
          )}
        </CardContent>
      </Card>

      {/* ===== Dialogs ===== */}
      <RecordPaymentDialog open={payOpen} onOpenChange={setPayOpen} sale={sale} onSaved={invalidateAll} />

      <ConfirmDialog
        open={approveOpen}
        onOpenChange={setApproveOpen}
        title={`Approve sale ${sale.number}?`}
        description={`Requested discount ${formatNPR(sale.discountTotal)}. Approving will deduct stock, mark the invoice COMPLETED and record any payment you enter next.`}
        confirmLabel="Approve & Deduct Stock"
        loading={actionMutation.isPending}
        onConfirm={() => actionMutation.mutate({ action: "approve" })}
      />

      <ConfirmDialog
        open={rejectOpen}
        onOpenChange={setRejectOpen}
        title={`Reject discount request ${sale.number}?`}
        description="The draft invoice will be cancelled. No stock was ever deducted for it."
        confirmLabel="Reject"
        destructive
        loading={actionMutation.isPending}
        onConfirm={() => actionMutation.mutate({ action: "reject" })}
      />

      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title={`Cancel invoice ${sale.number}?`}
        description="All product items will be returned to stock (RETURN_IN) and any sold motorcycle will be marked back to IN_STOCK. Payments already recorded stay on the invoice record. This cannot be undone."
        confirmLabel="Cancel Invoice & Restore Stock"
        destructive
        loading={actionMutation.isPending}
        onConfirm={() => actionMutation.mutate({ action: "cancel" })}
      />
    </div>
  );
}
