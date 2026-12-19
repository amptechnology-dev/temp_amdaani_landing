"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

function PaymentFailureContent() {
  const searchParams = useSearchParams();
  const amount = searchParams.get("amount");
  const txnid = searchParams.get("txnid");

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center gap-4 bg-white p-6 text-center">
      <div className="w-20 h-20 rounded-full bg-red-50 flex items-center justify-center">
        <XCircle className="w-10 h-10 text-red-600" />
      </div>
      <h1 className="text-2xl font-bold text-slate-800">Payment Failed</h1>
      {amount && <p className="text-slate-500">Amount: ₹{amount}</p>}
      {txnid && <p className="text-xs text-slate-400">Transaction ID: {txnid}</p>}
      <p className="text-sm text-slate-400">Please try again or contact support.</p>
      <Button
        className="mt-4"
        onClick={() => window.location.replace("/dashboard/pricing")}
      >
        Try Again
      </Button>
    </div>
  );
}

export default function PaymentFailurePage() {
  return (
    <Suspense fallback={null}>
      <PaymentFailureContent />
    </Suspense>
  );
}