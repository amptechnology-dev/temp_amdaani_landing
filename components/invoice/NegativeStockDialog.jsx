"use client";

import { AlertTriangle, PackageX, Info } from "lucide-react";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

// "Insufficient stock for X. Available: 0, Required: 200"
const parseMessage = (message) => {
  const m = message.match(
    /^Insufficient stock for (.+)\. Available: ([\d.]+), Required: ([\d.]+)$/,
  );
  return m ? { name: m[1], available: m[2], required: m[3] } : { raw: message };
};

export default function NegativeStockDialog({
  open,
  messages = [],
  onConfirm,
  onCancel,
}) {
  return (
    <AlertDialog open={open} onOpenChange={(v) => !v && onCancel()}>
      <AlertDialogContent className="z-[200] max-w-md gap-0 overflow-hidden rounded-2xl p-0">
        <div className="h-1.5 w-full bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500" />

        <AlertDialogHeader className="items-center px-6 pt-6 text-center sm:text-center">
          <div className="mb-2 flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 ring-8 ring-amber-50">
            <AlertTriangle className="h-7 w-7 text-amber-600" />
          </div>
          <AlertDialogTitle className="text-lg font-bold text-slate-900">
            Insufficient Stock
          </AlertDialogTitle>
          <AlertDialogDescription className="text-sm text-slate-500">
            The quantity you entered is more than the available stock.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="max-h-56 space-y-2 overflow-y-auto px-6 py-4">
          {messages.map((message, i) => {
            const item = parseMessage(message);
            return (
              <div
                key={i}
                className="rounded-xl border border-slate-200 bg-slate-50 p-3"
              >
                <div className="flex items-start gap-2">
                  <PackageX className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                  <p className="text-sm font-semibold text-slate-800">
                    {item.name || item.raw}
                  </p>
                </div>

                {item.name && (
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <div className="rounded-lg border border-slate-200 bg-white px-3 py-1.5">
                      <p className="text-[11px] font-medium uppercase text-slate-400">
                        Available
                      </p>
                      <p className="text-base font-bold text-slate-700">
                        {item.available}
                      </p>
                    </div>
                    <div className="rounded-lg border border-rose-100 bg-rose-50 px-3 py-1.5">
                      <p className="text-[11px] font-medium uppercase text-rose-400">
                        Required
                      </p>
                      <p className="text-base font-bold text-rose-600">
                        {item.required}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="mx-6 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <p className="text-xs leading-relaxed text-amber-800">
            Batch/barcode is not enabled. If you continue, the stock of these
            items will go negative.
          </p>
        </div>

        <AlertDialogFooter className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 bg-slate-50 px-6 py-4 sm:grid">
          <AlertDialogCancel className="mt-0 h-10 rounded-lg">
            Cancel
          </AlertDialogCancel>
          <Button
            type="button"
            onClick={onConfirm}
            className="h-10 rounded-lg bg-blue-600 text-white hover:bg-blue-700"
          >
            Continue Billing
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}