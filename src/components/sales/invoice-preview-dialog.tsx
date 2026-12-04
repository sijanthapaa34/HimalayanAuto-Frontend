"use client";

import { createPortal } from "react-dom";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Printer, PlusCircle } from "lucide-react";
import type { Sale } from "@/lib/types";
import { InvoiceDocument } from "./invoice-document";

/**
 * Dialog shown right after a completed sale. The on-screen invoice lives in the
 * dialog; a hidden portal copy marked .print-area is what actually prints.
 */
export function InvoicePreviewDialog({
  sale,
  open,
  onOpenChange,
  onNewSale,
}: {
  sale: Sale | null;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onNewSale?: () => void;
}) {
  return (
    <>
      <Dialog open={open && !!sale} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-2xl max-h-[92vh] overflow-y-auto">
          <DialogHeader className="no-print">
            <DialogTitle className="text-base">
              Invoice {sale?.invoiceNo} {sale?.status === "PAID" ? "— Paid" : ""}
            </DialogTitle>
          </DialogHeader>
          {sale && <InvoiceDocument sale={sale} />}
          <DialogFooter className="no-print gap-2 sm:gap-2">
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5 mr-1.5" /> Print
            </Button>
            <Button
              size="sm"
              className="h-8 text-xs"
              onClick={() => {
                onOpenChange(false);
                onNewSale?.();
              }}
            >
              <PlusCircle className="h-3.5 w-3.5 mr-1.5" /> Start New Sale
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Print-only copy (outside the dialog so print CSS positions it correctly) */}
      {open && sale && typeof document !== "undefined"
        ? createPortal(
            <div className="hidden print:block" aria-hidden="true">
              <div className="print-area">
                <InvoiceDocument sale={sale} />
              </div>
            </div>,
            document.body
          )
        : null}
    </>
  );
}
