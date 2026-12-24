"use client";

import { Layers, PackageX } from "lucide-react";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";

export default function BatchRequiredDialog({ items = [], onClose }) {
  return (
    <AlertDialog open={items.length > 0} onOpenChange={(v) => !v && onClose()}>
      <AlertDialogContent className="z-[200] max-w-md rounded-2xl">
        <AlertDialogHeader className="items-center text-center sm:text-center">
          <div className="mb-2 flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 ring-8 ring-amber-50">
            <Layers className="h-7 w-7 text-amber-600" />
          </div>
          <AlertDialogTitle>Batch Required</AlertDialogTitle>
          <AlertDialogDescription>
            Please add a batch. No batch with available stock is maintained for
            the item(s) below.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="max-h-48 space-y-2 overflow-y-auto">
          {items.map((name, i) => (
            <div
              key={i}
              className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm font-semibold text-slate-800"
            >
              <PackageX className="h-4 w-4 shrink-0 text-rose-500" />
              {name}
            </div>
          ))}
        </div>

        <AlertDialogFooter>
          <AlertDialogAction
            onClick={onClose}
            className="w-full rounded-lg bg-blue-600 hover:bg-blue-700"
          >
            Okay, Got it
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}