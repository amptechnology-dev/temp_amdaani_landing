"use client";

import React, { Suspense, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle, Clock } from "lucide-react";

function PaymentSuccessContent() {
  const searchParams = useSearchParams();
  const status = searchParams.get("status");
  const txnid = searchParams.get("txnid");
  const isPending = status === "pending";

  useEffect(() => {
    // full reload: pricing page fresh subscription data fetch korbe
    const t = setTimeout(
      () => window.location.replace("/dashboard/pricing"),
      isPending ? 4000 : 2000,
    );
    return () => clearTimeout(t);
  }, [isPending]);

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center gap-4 bg-white p-6 text-center">
      {isPending ? (
        <>
          <Clock className="w-14 h-14 text-amber-500" />
          <h1 className="text-2xl font-bold text-slate-800">Payment Processing</h1>
          <p className="text-sm text-slate-400">
            Your plan will be activated shortly. Please check again in a moment.
          </p>
        </>
      ) : (
        <>
          <CheckCircle className="w-14 h-14 text-emerald-600" />
          <h1 className="text-2xl font-bold text-slate-800">Payment Successful</h1>
          <p className="text-sm text-slate-400">Updating your plan...</p>
        </>
      )}
      {txnid && <p className="text-xs text-slate-400">Transaction ID: {txnid}</p>}
    </div>
  );
}

export default function PaymentSuccessPage() {
  return (
    <Suspense fallback={null}>
      <PaymentSuccessContent />
    </Suspense>
  );
}