"use client";

import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, qs } from "@/lib/api";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { ImagePlaceholder } from "@/components/shared/image-placeholder";
import { CustomerPicker } from "@/components/shared/customer-picker";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { formatNPR, productFinalPrice, stockStatus } from "@/lib/format";
import { PAYMENT_METHODS } from "@/lib/types";
import type { Product, Motorcycle, Customer, Sale, SaleItem, InventoryItemRecord } from "@/lib/types";
import { toProduct } from "@/lib/inventory";
import { pageItems, type PagedList } from "@/lib/pagination";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";
import {
  Search,
  Minus,
  Plus,
  X,
  ShoppingCart,
  Banknote,
  Loader2,
  Wrench,
  Shirt,
  Bike,
} from "lucide-react";
import { useDebouncedValue } from "./hooks";
import { InvoicePreviewDialog } from "./invoice-preview-dialog";
import type { SaleWithDetails } from "./invoice-document";

interface CartLine {
  key: string;
  productId?: string;
  motorcycleId?: string;
  name: string;
  sku?: string;
  unitPrice: number;
  qty: number;
  maxQty: number;
  discount: number;
  isMotorcycle: boolean;
}

interface CheckoutRequest {
  customerId: string;
  items: Array<{
    inventoryItemId?: string;
    motorcycleId?: string;
    description: string;
    itemSku?: string;
    qty: number;
    unitPrice: number;
    lineDiscount: number;
  }>;
  paymentMethod: string;
  amountPaid: number;
}

interface CheckoutApiSale {
  id: string;
  invoiceNo: string;
  customerId: string;
  customerName: string;
  subtotal: number;
  discount: number;
  vatAmount: number;
  grandTotal: number;
  paidAmount: number;
  status: string;
  createdAt: string;
  invoicedAt?: string | null;
}

interface CheckoutApiResponse {
  sale: CheckoutApiSale;
}

function backendPaymentMethod(method: string) {
  if (method === "CARD") return "BANK_TRANSFER";
  if (method === "QR_WALLET") return "FONEPAY";
  return method;
}

export function POSView() {
  const qc = useQueryClient();

  // ------- catalog state -------
  const [category, setCategory] = useState<"PART" | "ACCESSORY" | "MOTORCYCLE">("PART");
  const [searchTerm, setSearchTerm] = useState("");
  const search = useDebouncedValue(searchTerm.trim(), 300);

  // ------- cart state -------
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [taxOverride, setTaxOverride] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<string>("CASH");
  const [amountOverride, setAmountOverride] = useState<string | null>(null);
  const [partialConfirm, setPartialConfirm] = useState(false);
  const [previewSale, setPreviewSale] = useState<SaleWithDetails | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  // ------- queries -------
  const productsQuery = useQuery({
    queryKey: ["pos-products", category, search],
    queryFn: () =>
      api.get<PagedList<InventoryItemRecord>>(
        `/api/inventory${qs({
          itemType: category === "PART" ? "SPARE_PART" : "ACCESSORY",
          search,
          page: 0,
          size: 100,
        })}`
      ),
    enabled: category !== "MOTORCYCLE",
    retry: 1,
  });
  const bikesQuery = useQuery({
    queryKey: ["pos-motorcycles", search],
    queryFn: () =>
      api.get<{ items: Motorcycle[] }>(`/api/motorcycles${qs({ status: "IN_STOCK", search })}`),
    enabled: category === "MOTORCYCLE",
    retry: 1,
  });
  const settingsQuery = useQuery({
    queryKey: ["settings"],
    queryFn: () => api.get<{ settings: Record<string, string> }>("/api/settings"),
    staleTime: 60_000,
    retry: 1,
  });

  const products = pageItems(productsQuery.data).map(toProduct);
  const bikes = bikesQuery.data?.items ?? [];
  const loadingCatalog =
    category === "MOTORCYCLE" ? bikesQuery.isLoading : productsQuery.isLoading;

  // ------- totals -------
  const subtotal = useMemo(() => cart.reduce((s, l) => s + l.qty * l.unitPrice, 0), [cart]);
  const discountTotal = useMemo(() => cart.reduce((s, l) => s + l.discount, 0), [cart]);
  const taxPercent = taxOverride ?? settingsQuery.data?.settings?.default_tax_percent ?? "0";
  const taxPct = Number(taxPercent) || 0;
  const taxAmount = ((subtotal - discountTotal) * taxPct) / 100;
  const grandTotal = Math.max(0, subtotal - discountTotal + taxAmount);
  // amount received follows the grand total until the cashier edits it
  const amountPaidDisplay = amountOverride ?? (grandTotal > 0 ? round2(grandTotal).toFixed(2) : "");
  const paidNum = Number(amountPaidDisplay) || 0;
  const paidCapped = Math.min(paidNum, grandTotal);
  const balance = Math.max(0, grandTotal - paidCapped);
  const change = Math.max(0, paidNum - grandTotal);

  // ------- cart actions -------
  function addProduct(p: Product) {
    if (p.stock <= 0) {
      toast.error(`${p.name} is out of stock`);
      return;
    }
    const existing = cart.find((l) => l.productId === p.id);
    if (existing) {
      if (existing.qty >= p.stock) {
        toast.error(`Only ${p.stock} unit(s) of ${p.name} in stock`);
        return;
      }
      setCart((prev) =>
        prev.map((l) => (l.key === existing.key ? { ...l, qty: l.qty + 1 } : l))
      );
      return;
    }
    setCart((prev) => [
      ...prev,
      {
        key: `p-${p.id}`,
        productId: p.id,
        name: p.name,
        sku: p.sku,
        unitPrice: productFinalPrice(p),
        qty: 1,
        maxQty: p.stock,
        discount: 0,
        isMotorcycle: false,
      },
    ]);
  }

  function addMotorcycle(m: Motorcycle) {
    if (cart.some((l) => l.isMotorcycle)) {
      toast.error("Only one motorcycle can be sold per invoice");
      return;
    }
    if (cart.some((l) => l.motorcycleId === m.id)) return;
    setCart((prev) => [
      ...prev,
      {
        key: `m-${m.id}`,
        motorcycleId: m.id,
        name: `${m.brand} ${m.model} ${m.year}`,
        sku: m.vin,
        unitPrice: Math.max(0, m.sellingPrice - (m.discount || 0)),
        qty: 1,
        maxQty: 1,
        discount: 0,
        isMotorcycle: true,
      },
    ]);
  }

  function changeQty(key: string, delta: number) {
    setCart((prev) =>
      prev.map((l) => {
        if (l.key !== key) return l;
        const q = Math.min(l.maxQty, Math.max(1, l.qty + delta));
        return { ...l, qty: q };
      })
    );
  }

  function setLineDiscount(key: string, value: number) {
    setCart((prev) =>
      prev.map((l) => {
        if (l.key !== key) return l;
        const max = l.qty * l.unitPrice;
        const d = Math.min(max, Math.max(0, Number.isFinite(value) ? value : 0));
        return { ...l, discount: d };
      })
    );
  }

  function removeLine(key: string) {
    setCart((prev) => prev.filter((l) => l.key !== key));
  }

  function resetSale() {
    setCart([]);
    setCustomer(null);
    setPaymentMethod("CASH");
    setAmountOverride(null);
    setTaxOverride(null);
  }

  // ------- submit -------
  const submit = useMutation({
    mutationFn: async (payload: CheckoutRequest) => {
      const response = await api.post<CheckoutApiResponse>("/api/sales/checkout", payload);
      const sale = response.sale;
      const saleItems: SaleItem[] = cart.map((line) => ({
        id: line.key,
        saleId: sale.id,
        productId: line.productId ?? null,
        motorcycleId: line.motorcycleId ?? null,
        name: line.name,
        sku: line.sku ?? null,
        quantity: line.qty,
        unitPrice: line.unitPrice,
        discount: line.discount,
        total: line.qty * line.unitPrice - line.discount,
      }));
      const preview: SaleWithDetails = {
        id: sale.id,
        number: sale.invoiceNo,
        customerId: sale.customerId,
        customer,
        customerName: sale.customerName,
        type: "SALE",
        date: sale.invoicedAt ?? sale.createdAt,
        subtotal: sale.subtotal,
        discountTotal: sale.discount,
        taxPercent: 13,
        taxAmount: sale.vatAmount,
        total: sale.grandTotal,
        paidAmount: sale.paidAmount,
        paymentStatus: sale.status === "PAID" ? "PAID" : sale.paidAmount > 0 ? "PARTIAL" : "UNPAID",
        status: sale.status,
        items: saleItems,
        createdAt: sale.createdAt,
      };
      return { sale: preview, pendingApproval: false };
    },
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ["pos-products"] });
      qc.invalidateQueries({ queryKey: ["pos-motorcycles"] });
      qc.invalidateQueries({ queryKey: ["products"] });
      qc.invalidateQueries({ queryKey: ["motorcycles"] });
      qc.invalidateQueries({ queryKey: ["sales"] });
      qc.invalidateQueries({ queryKey: ["payments"] });
      if (res.pendingApproval) {
        toast.success(
          "Discount exceeds your limit — sent to Admin for approval. Stock was NOT deducted.",
          { duration: 7000 }
        );
        resetSale();
      } else {
        toast.success(`Invoice ${res.sale.number} completed`);
        setPreviewSale(res.sale);
        setPreviewOpen(true);
        resetSale();
      }
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed to complete sale"),
  });

  function doSubmit() {
    if (!customer) {
      toast.error("Select a customer before completing the sale");
      return;
    }
    submit.mutate({
      customerId: customer.id,
      items: cart.map((l) => ({
        inventoryItemId: l.productId,
        motorcycleId: l.motorcycleId,
        description: l.name,
        itemSku: l.sku,
        qty: l.qty,
        unitPrice: l.unitPrice,
        lineDiscount: l.discount,
      })),
      paymentMethod: backendPaymentMethod(paymentMethod),
      amountPaid: paidCapped,
    });
  }

  function attemptSubmit() {
    if (cart.length === 0 || submit.isPending) return;
    if (paymentMethod === "CASH" && paidCapped < grandTotal - 0.001 && paidNum > 0) {
      setPartialConfirm(true);
      return;
    }
    doSubmit();
  }

  // ------- render -------
  return (
    <div>
      <PageHeader
        title="New Sale (POS)"
        description="Scan or search items, add to cart and complete the sale"
      />

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_400px] gap-4 items-start">
        {/* ============ LEFT: CATALOG ============ */}
        <Card className="border shadow-none">
          <CardHeader className="pb-2 px-4 pt-4">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 justify-between">
              <CardTitle className="text-sm flex items-center gap-2">
                <Search className="h-4 w-4 text-muted-foreground" /> Catalog
              </CardTitle>
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={category === "MOTORCYCLE" ? "Search brand, model, VIN..." : "Search name or SKU..."}
                  className="pl-8 h-8 text-sm bg-white"
                />
              </div>
            </div>
          </CardHeader>
          <CardContent className="px-4 pb-4">
            <Tabs value={category} onValueChange={(v) => setCategory(v as typeof category)}>
              <TabsList className="h-8 w-full sm:w-auto">
                <TabsTrigger value="PART" className="text-xs h-7 flex-1 sm:flex-none gap-1.5">
                  <Wrench className="h-3.5 w-3.5" /> Spare Parts
                </TabsTrigger>
                <TabsTrigger value="ACCESSORY" className="text-xs h-7 flex-1 sm:flex-none gap-1.5">
                  <Shirt className="h-3.5 w-3.5" /> Accessories
                </TabsTrigger>
                <TabsTrigger value="MOTORCYCLE" className="text-xs h-7 flex-1 sm:flex-none gap-1.5">
                  <Bike className="h-3.5 w-3.5" /> Motorcycles
                </TabsTrigger>
              </TabsList>
            </Tabs>

            <div className="mt-3 max-h-[520px] overflow-y-auto">
              {loadingCatalog ? (
                <div className="flex items-center justify-center py-16 text-xs text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin mr-2" /> Loading catalog...
                </div>
              ) : category === "MOTORCYCLE" ? (
                bikes.length === 0 ? (
                  <EmptyState icon={Bike} title="No motorcycles in stock" description="Available bikes (IN_STOCK) appear here." />
                ) : (
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                    {bikes.map((m) => (
                      <button
                        key={m.id}
                        onClick={() => addMotorcycle(m)}
                        disabled={cart.some((l) => l.isMotorcycle)}
                        className="text-left border rounded-md p-2 bg-white hover:border-orange-400 hover:bg-orange-50/40 transition-colors disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:border-slate-200"
                      >
                        <ImagePlaceholder kind="motorcycle" className="h-14 w-full mb-1.5" />
                        <p className="text-xs font-medium text-slate-800 truncate">
                          {m.brand} {m.model} {m.year}
                        </p>
                        <p className="text-[10px] text-muted-foreground truncate">
                          {m.regNumber ? `Reg ${m.regNumber}` : `VIN ${m.vin}`}
                        </p>
                        <div className="mt-1 flex items-center justify-between gap-1">
                          <span className="text-xs font-semibold text-orange-600">{formatNPR(Math.max(0, m.sellingPrice - (m.discount || 0)))}</span>
                          <StatusBadge value={m.status} />
                        </div>
                      </button>
                    ))}
                  </div>
                )
              ) : products.length === 0 ? (
                <EmptyState
                  icon={category === "PART" ? Wrench : Shirt}
                  title="No items found"
                  description={search ? `Nothing matches "${search}".` : "No active items in this category."}
                />
              ) : (
                <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                  {products.map((p) => {
                    const ss = stockStatus(p);
                    return (
                      <button
                        key={p.id}
                        onClick={() => addProduct(p)}
                        disabled={p.stock <= 0}
                        className="text-left border rounded-md p-2 bg-white hover:border-orange-400 hover:bg-orange-50/40 transition-colors disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:border-slate-200"
                      >
                        <ImagePlaceholder kind={p.category === "ACCESSORY" ? "accessory" : "part"} className="h-14 w-full mb-1.5" />
                        <p className="text-xs font-medium text-slate-800 truncate" title={p.name}>{p.name}</p>
                        <p className="text-[10px] text-muted-foreground font-mono truncate">{p.sku}</p>
                        <div className="mt-1 flex items-center justify-between gap-1">
                          <span className="text-xs font-semibold text-orange-600">{formatNPR(productFinalPrice(p))}</span>
                          <span className="flex items-center gap-1">
                            <span className={`text-[10px] tabular-nums ${p.stock <= 0 ? "text-red-600 font-medium" : "text-muted-foreground"}`}>
                              {p.stock}
                            </span>
                            <StatusBadge value={ss} />
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* ============ RIGHT: CART ============ */}
        <Card className="border shadow-none lg:sticky lg:top-4">
          <CardHeader className="pb-2 px-4 pt-4">
            <CardTitle className="text-sm flex items-center justify-between">
              <span className="flex items-center gap-2">
                <ShoppingCart className="h-4 w-4 text-orange-600" /> Cart
              </span>
              {cart.length > 0 && (
                <Button variant="ghost" size="sm" className="h-7 text-xs text-red-600 hover:text-red-700" onClick={() => setCart([])}>
                  <X className="h-3.5 w-3.5 mr-1" /> Clear
                </Button>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-4 space-y-3">
            {/* Lines */}
            {cart.length === 0 ? (
              <EmptyState
                icon={ShoppingCart}
                title="Cart is empty"
                description="Tap catalog items to add them to the sale."
                className="py-8"
              />
            ) : (
              <div className="max-h-64 overflow-y-auto divide-y">
                {cart.map((l) => (
                  <div key={l.key} className="py-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-800 truncate">{l.name}</p>
                        <p className="text-[10px] text-muted-foreground font-mono truncate">
                          {l.isMotorcycle ? `VIN ${l.sku}` : l.sku}
                        </p>
                      </div>
                      <button
                        onClick={() => removeLine(l.key)}
                        className="text-slate-400 hover:text-red-600 shrink-0 mt-0.5"
                        aria-label={`Remove ${l.name}`}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      {l.isMotorcycle ? (
                        <span className="text-[11px] text-muted-foreground">Qty 1 (bike)</span>
                      ) : (
                        <div className="flex items-center border rounded h-7">
                          <button
                            className="h-7 w-6 flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                            onClick={() => changeQty(l.key, -1)}
                            disabled={l.qty <= 1}
                            aria-label="Decrease quantity"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="w-8 text-center text-xs font-medium tabular-nums">{l.qty}</span>
                          <button
                            className="h-7 w-6 flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                            onClick={() => changeQty(l.key, 1)}
                            disabled={l.qty >= l.maxQty}
                            aria-label="Increase quantity"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                      <span className="text-xs font-semibold text-slate-800 tabular-nums">
                        {formatNPR(l.qty * l.unitPrice - l.discount)}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <span className="text-[10px] text-muted-foreground">@ {formatNPR(l.unitPrice)}</span>
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] text-muted-foreground">Disc</span>
                        <Input
                          type="number"
                          min={0}
                          max={l.qty * l.unitPrice}
                          value={l.discount ? l.discount : ""}
                          onChange={(e) => setLineDiscount(l.key, Number(e.target.value))}
                          placeholder="0"
                          className="h-6 w-20 text-[11px] text-right bg-white"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <Separator />

            {/* Totals */}
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="font-medium tabular-nums">{formatNPR(subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Discount</span>
                <span className="font-medium tabular-nums text-red-600">
                  {discountTotal > 0 ? `- ${formatNPR(discountTotal)}` : formatNPR(0)}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Tax %</span>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={taxPercent}
                  onChange={(e) => setTaxOverride(e.target.value)}
                  className="h-6 w-16 text-[11px] text-right bg-white"
                />
              </div>
              <div className="flex justify-between items-center border-t pt-2">
                <span className="font-semibold">Grand Total</span>
                <span className="font-bold text-sm text-orange-600 tabular-nums">{formatNPR(grandTotal)}</span>
              </div>
            </div>

            <Separator />

            {/* Customer */}
            <div className="space-y-1">
              <p className="text-[10px] font-semibold uppercase text-muted-foreground tracking-wide">Customer</p>
              <CustomerPicker value={customer} onChange={setCustomer} allowCreate />
            </div>

            {/* Payment */}
            <div className="space-y-2">
              <p className="text-[10px] font-semibold uppercase text-muted-foreground tracking-wide">Payment</p>
              <div className="grid grid-cols-2 gap-2">
                <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {PAYMENT_METHODS.map((m) => (
                      <SelectItem key={m} value={m} className="text-xs">
                        {m === "CASH" ? "Cash" : m === "BANK_TRANSFER" ? "Bank Transfer" : m === "CARD" ? "Card" : "QR / Wallet"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="relative">
                  <Input
                    type="number"
                    min={0}
                    value={amountPaidDisplay}
                    onChange={(e) => setAmountOverride(e.target.value)}
                    placeholder="Amount received"
                    className="h-8 pr-12 text-xs bg-white"
                  />
                  <button
                    className="absolute right-1.5 top-1.5 text-[10px] font-medium text-orange-600 hover:underline"
                    onClick={() => setAmountOverride(null)}
                  >
                    Exact
                  </button>
                </div>
              </div>
              {grandTotal > 0 && (
                <div className="flex justify-between text-[11px]">
                  {paidNum >= grandTotal && paidNum > 0 ? (
                    <>
                      <span className="text-muted-foreground">Change to return</span>
                      <span className="font-medium text-emerald-700 tabular-nums">{formatNPR(change)}</span>
                    </>
                  ) : (
                    <>
                      <span className="text-muted-foreground">Balance after payment</span>
                      <span className={`font-medium tabular-nums ${balance > 0 ? "text-amber-600" : "text-emerald-700"}`}>
                        {formatNPR(balance)}
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>

            <Button
              className="w-full h-9 text-sm"
              disabled={cart.length === 0 || submit.isPending}
              onClick={attemptSubmit}
            >
              {submit.isPending ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Banknote className="h-4 w-4 mr-2" />
              )}
              {submit.isPending ? "Processing..." : `Complete Sale — ${formatNPR(grandTotal)}`}
            </Button>
            <p className="text-[10px] text-muted-foreground text-center">
              Discounts above the allowed limit go to Admin for approval. Stock deducts only when the sale completes.
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Partial cash payment confirm */}
      <ConfirmDialog
        open={partialConfirm}
        onOpenChange={setPartialConfirm}
        title="Record as partial payment?"
        description={`Cash received (${formatNPR(paidCapped)}) is less than the total. Balance ${formatNPR(balance)} remains due on the invoice.`}
        confirmLabel="Record Partial"
        onConfirm={() => {
          setPartialConfirm(false);
          doSubmit();
        }}
      />

      {/* Invoice preview */}
      <InvoicePreviewDialog
        sale={previewSale}
        open={previewOpen}
        onOpenChange={setPreviewOpen}
        onNewSale={() => {
          setPreviewSale(null);
          setCategory("PART");
          setSearchTerm("");
        }}
      />
    </div>
  );
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
