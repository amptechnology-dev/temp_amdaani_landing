"use client";

import React, { useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";

export default function PaymentRedirectPage() {
  const searchParams = useSearchParams();
  const formRef = useRef(null);
  const submittedRef = useRef(false);

  const paymentUrl = searchParams.get("paymentUrl");
  const formDataRaw = searchParams.get("formData");
  const formData = formDataRaw ? JSON.parse(formDataRaw) : {};

  useEffect(() => {
    const goToPricing = () => window.location.replace("/dashboard/pricing");
    const onPageShow = (e) => e.persisted && goToPricing();
    window.addEventListener("pageshow", onPageShow);

    if (!submittedRef.current) {
      submittedRef.current = true;
      const key = `payu_${formData.txnid || formDataRaw}`;

      if (!paymentUrl || sessionStorage.getItem(key)) {
        goToPricing();
      } else {
        sessionStorage.setItem(key, "1");
        formRef.current?.submit();
      }
    }

    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center gap-4 bg-white">
      <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      <p className="text-sm text-slate-500">Redirecting to payment gateway...</p>

      <form ref={formRef} action={paymentUrl || ""} method="POST" style={{ display: "none" }}>
        {Object.keys(formData).map((key) => (
          <input key={key} type="hidden" name={key} value={formData[key]} />
        ))}
      </form>
    </div>
  );
}