"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { formatNPR, formatDate, humanize } from "@/lib/format";
import type { Sale, SaleItem, Payment, Customer } from "@/lib/types";

export interface SaleWithDetails extends Sale {
  items: SaleItem[];
  payments?: Payment[];
  customer?: Customer | null;
}

/** Fetch shop settings (name / address / phone / invoice footer). */
export function useShopSettings(): Record<string, string> {
  const { data } = useQuery({
    queryKey: ["settings"],
    queryFn: () => api.get<{ settings: Record<string, string> }>("/api/settings"),
    staleTime: 60_000,
    retry: 1,
  });
  return data?.settings ?? {};
}

/**
 * Printable, business-style invoice document.
 * Used by the POS preview dialog and the invoice details page.
 */
export function InvoiceDocument({
  sale,
  settings,
}: {
  sale: SaleWithDetails;
  settings?: Record<string, string>;
}) {
  const fetched = useShopSettings();
  const cfg = settings ?? fetched;

  const shopName = cfg.shop_name || "Himalayan Auto Nexus";
  const shopAddress = cfg.shop_address || "Buddha Chowk, Pokhara, Nepal";
  const shopPhone = cfg.shop_phone || "061-560888";
  const footer = cfg.invoice_footer || "Thank you for your business!";

  const paid =
    sale.payments && sale.payments.length > 0
      ? sale.payments.reduce((s, p) => s + p.amount, 0)
      : sale.paidAmount;
  const balance = Math.max(0, sale.total - paid);

  let stampText = "DUE";
  let stampCls = "border-red-500 text-red-600";
  if (sale.status === "PENDING_APPROVAL") {
    stampText = "PENDING APPROVAL";
    stampCls = "border-amber-500 text-amber-600";
  } else if (sale.status === "CANCELLED") {
    stampText = "CANCELLED";
    stampCls = "border-red-500 text-red-600";
  } else if (sale.paymentStatus === "PAID") {
    stampText = "PAID";
    stampCls = "border-emerald-600 text-emerald-700";
  }

  return (
    <div className="mx-auto w-full max-w-3xl border border-slate-300 bg-white text-slate-900">
      <div className="p-4 sm:p-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 border-b-2 border-slate-800 pb-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight uppercase">{shopName}</h1>
            <p className="text-xs text-slate-600 mt-0.5">{shopAddress}</p>
            <p className="text-xs text-slate-600">Tel: {shopPhone}</p>
          </div>
          <div className="sm:text-right">
            <p className="text-base font-bold uppercase tracking-wide">Invoice</p>
            <p className="font-mono text-sm font-semibold">{sale.number}</p>
            <p className="text-xs text-slate-600 mt-1">Date: {formatDate(sale.date)}</p>
            <div className={`mt-2 inline-block border-2 px-2 py-0.5 text-[11px] font-bold uppercase tracking-widest ${stampCls}`}>
              {stampText}
            </div>
          </div>
        </div>

        {/* Billed to / meta */}
        <div className="flex flex-col sm:flex-row sm:justify-between gap-3 py-4">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase text-slate-500 tracking-wide">Billed To</p>
            <p className="text-sm font-semibold mt-0.5 truncate">
              {sale.customer?.name ?? sale.walkInName ?? "Walk-in Customer"}
            </p>
            {sale.customer?.phone && (
              <p className="text-xs text-slate-600">Phone: +977 {sale.customer.phone}</p>
            )}
            {sale.customer?.address && (
              <p className="text-xs text-slate-600">
                {sale.customer.address}
                {sale.customer.district ? `, ${sale.customer.district}` : ""}
              </p>
            )}
          </div>
          <div className="text-xs text-slate-600 sm:text-right space-y-0.5 shrink-0">
            <p>Type: {humanize(sale.type)}</p>
            <p>Served by: {sale.userName ?? "—"}</p>
            {sale.discountApprovedBy && (
              <p>Discount approved by: {sale.discountApprovedBy}</p>
            )}
          </div>
        </div>

        {/* Items */}
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-slate-300 px-2 py-1.5 text-center w-8">#</th>
              <th className="border border-slate-300 px-2 py-1.5 text-left">Description</th>
              <th className="border border-slate-300 px-2 py-1.5 text-center w-12">Qty</th>
              <th className="border border-slate-300 px-2 py-1.5 text-right w-24">Unit Price</th>
              <th className="border border-slate-300 px-2 py-1.5 text-right w-20">Discount</th>
              <th className="border border-slate-300 px-2 py-1.5 text-right w-28">Amount</th>
            </tr>
          </thead>
          <tbody>
            {sale.items.map((it, i) => (
              <tr key={it.id}>
                <td className="border border-slate-300 px-2 py-1.5 text-center text-slate-600">{i + 1}</td>
                <td className="border border-slate-300 px-2 py-1.5">
                  <p className="font-medium">{it.name}</p>
                  {it.sku && <p className="font-mono text-[10px] text-slate-500">{it.sku}</p>}
                </td>
                <td className="border border-slate-300 px-2 py-1.5 text-center">{it.quantity}</td>
                <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">{formatNPR(it.unitPrice)}</td>
                <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">
                  {it.discount > 0 ? formatNPR(it.discount) : "—"}
                </td>
                <td className="border border-slate-300 px-2 py-1.5 text-right font-medium tabular-nums">{formatNPR(it.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Totals */}
        <div className="mt-3 flex justify-end">
          <table className="text-xs min-w-[260px]">
            <tbody>
              <tr>
                <td className="py-0.5 pr-8 text-slate-600">Subtotal</td>
                <td className="py-0.5 text-right font-medium tabular-nums">{formatNPR(sale.subtotal)}</td>
              </tr>
              <tr>
                <td className="py-0.5 pr-8 text-slate-600">Discount</td>
                <td className="py-0.5 text-right font-medium tabular-nums">
                  {sale.discountTotal > 0 ? `- ${formatNPR(sale.discountTotal)}` : formatNPR(0)}
                </td>
              </tr>
              <tr>
                <td className="py-0.5 pr-8 text-slate-600">Tax ({sale.taxPercent}%)</td>
                <td className="py-0.5 text-right font-medium tabular-nums">{formatNPR(sale.taxAmount)}</td>
              </tr>
              <tr className="border-t-2 border-slate-800">
                <td className="pt-1.5 pr-8 font-bold uppercase">Grand Total</td>
                <td className="pt-1.5 text-right font-bold text-sm tabular-nums">{formatNPR(sale.total)}</td>
              </tr>
              <tr>
                <td className="py-0.5 pr-8 text-slate-600">Paid</td>
                <td className="py-0.5 text-right font-medium tabular-nums">{formatNPR(paid)}</td>
              </tr>
              <tr>
                <td className="py-0.5 pr-8 text-slate-600 font-semibold">Balance Due</td>
                <td className={`py-0.5 text-right font-bold tabular-nums ${balance > 0 ? "text-red-600" : "text-emerald-700"}`}>
                  {formatNPR(balance)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Payments */}
        {sale.payments && sale.payments.length > 0 && (
          <div className="mt-5">
            <p className="text-[10px] font-semibold uppercase text-slate-500 tracking-wide mb-1">Payments Received</p>
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50">
                  <th className="border border-slate-300 px-2 py-1 text-left">Receipt #</th>
                  <th className="border border-slate-300 px-2 py-1 text-left">Method</th>
                  <th className="border border-slate-300 px-2 py-1 text-left">Reference</th>
                  <th className="border border-slate-300 px-2 py-1 text-right">Amount</th>
                  <th className="border border-slate-300 px-2 py-1 text-right">Date</th>
                </tr>
              </thead>
              <tbody>
                {sale.payments.map((p) => (
                  <tr key={p.id}>
                    <td className="border border-slate-300 px-2 py-1 font-mono">{p.number}</td>
                    <td className="border border-slate-300 px-2 py-1">{humanize(p.method)}</td>
                    <td className="border border-slate-300 px-2 py-1">{p.reference ?? "—"}</td>
                    <td className="border border-slate-300 px-2 py-1 text-right font-medium tabular-nums">{formatNPR(p.amount)}</td>
                    <td className="border border-slate-300 px-2 py-1 text-right">{formatDate(p.date)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {sale.notes && (
          <div className="mt-4 text-xs text-slate-600">
            <span className="font-semibold">Notes: </span>
            {sale.notes}
          </div>
        )}

        {/* Footer */}
        <div className="mt-6 border-t border-slate-300 pt-3 text-center">
          <p className="text-[11px] text-slate-600">{footer}</p>
          <p className="text-[10px] text-slate-400 mt-1">
            {shopName} · {shopAddress} · {shopPhone}
          </p>
        </div>
      </div>
    </div>
  );
}
