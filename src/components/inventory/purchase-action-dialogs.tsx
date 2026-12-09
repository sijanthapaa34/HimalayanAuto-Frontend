"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { todayISO } from "@/lib/format";
import type { PurchaseOrderRecord } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";

export function ReceiveDialog({
  open,
  purchaseId,
  poItemId,
  label,
  remaining,
  onOpenChange,
  onReceived,
}: {
  open: boolean;
  purchaseId: string;
  poItemId: string;
  label: string;
  remaining: number;
  onOpenChange: (open: boolean) => void;
  onReceived: () => void | Promise<void>;
}) {
  const [qty, setQty] = useState(String(remaining));
  const [saving, setSaving] = useState(false);

  async function submit() {
    const received = Number(qty);
    if (!Number.isInteger(received) || received < 1) return toast.error("Enter a valid whole-number quantity");
    if (received > remaining) return toast.error(`Only ${remaining} remaining to receive`);

    setSaving(true);
    try {
      await api.post<PurchaseOrderRecord>(`/api/purchase-orders/${purchaseId}/receive`, {
        poItemId,
        qtyReceived: received,
      });
      toast.success("Stock updated");
      await onReceived();
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to receive items");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader><DialogTitle className="text-base">Receive Stock</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="rounded-md border bg-slate-50 px-2.5 py-2 text-xs">
            <p className="font-medium text-slate-800">{label}</p>
            <p className="text-[11px] text-muted-foreground">{remaining} remaining</p>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Receive quantity *</Label>
            <Input type="number" min="1" max={remaining} className="h-8 text-sm" value={qty} onChange={(event) => setQty(event.target.value)} />
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => onOpenChange(false)} disabled={saving}>Cancel</Button>
          <Button size="sm" className="h-8 text-xs" onClick={submit} disabled={saving}>{saving ? "Receiving..." : "Receive"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function RegisterBikeDialog({
  open,
  purchaseId,
  poItemId,
  label,
  pending,
  onOpenChange,
  onRegistered,
}: {
  open: boolean;
  purchaseId: string;
  poItemId: string;
  label: string;
  pending: number;
  onOpenChange: (open: boolean) => void;
  onRegistered: () => void | Promise<void>;
}) {
  const [vin, setVin] = useState("");
  const [engineNo, setEngineNo] = useState("");
  const [modelYear, setModelYear] = useState(String(new Date().getFullYear()));
  const [receivedDate, setReceivedDate] = useState(todayISO());
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit() {
    if (!vin.trim()) return toast.error("VIN / chassis number is required");
    if (!engineNo.trim()) return toast.error("Engine number is required");
    const year = Number(modelYear);
    if (!Number.isInteger(year) || year < 2000 || year > 2100) return toast.error("Enter a valid model year");

    setSaving(true);
    try {
      await api.post<PurchaseOrderRecord>(
        `/api/purchase-orders/${purchaseId}/items/${poItemId}/register-bike`,
        {
          vin: vin.trim().toUpperCase(),
          engineNo: engineNo.trim().toUpperCase(),
          modelYear: year,
          receivedDate: receivedDate || null,
          notes: notes.trim() || null,
        },
      );
      toast.success("Bike registered");
      await onRegistered();
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to register bike");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle className="text-base">Register Bike</DialogTitle></DialogHeader>
        <div className="rounded-md border bg-slate-50 px-2.5 py-2 text-xs">
          <p className="font-medium text-slate-800">{label}</p>
          <p className="text-[11px] text-muted-foreground">{pending} pending registration</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label className="text-xs">VIN / Chassis *</Label>
            <Input className="h-8 text-sm font-mono" maxLength={40} value={vin} onChange={(event) => setVin(event.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Engine no. *</Label>
            <Input className="h-8 text-sm font-mono" maxLength={40} value={engineNo} onChange={(event) => setEngineNo(event.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Model year *</Label>
            <Input type="number" min="2000" max="2100" className="h-8 text-sm" value={modelYear} onChange={(event) => setModelYear(event.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Received date</Label>
            <Input type="date" className="h-8 text-sm" value={receivedDate} onChange={(event) => setReceivedDate(event.target.value)} />
          </div>
          <div className="col-span-2 space-y-1">
            <Label className="text-xs">Notes</Label>
            <Textarea className="min-h-14 text-sm" value={notes} onChange={(event) => setNotes(event.target.value)} />
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => onOpenChange(false)} disabled={saving}>Cancel</Button>
          <Button size="sm" className="h-8 text-xs" onClick={submit} disabled={saving}>{saving ? "Registering..." : "Register Bike"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
