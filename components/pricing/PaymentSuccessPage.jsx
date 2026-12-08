"use client";

import React, { useEffect } from "react";
import { CheckCircle } from "lucide-react";

export default function PaymentSuccessPage() {
  useEffect(() => {
    const t = setTimeout(
      () => window.location.replace("/dashboard/pricing"),
      2000,
    );
    return () => clearTimeout(t);
  }, []);

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center gap-4 bg-white">
      <CheckCircle className="w-14 h-14 text-emerald-600" />
      <h1 className="text-2xl font-bold text-slate-800">Payment Successful</h1>
      <p className="text-sm text-slate-400">Updating your plan...</p>
    </div>
  );
}
