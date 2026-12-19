"use client";

import React, { Suspense, useEffect, useMemo, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";

const ALLOWED_PAYU_URLS = [
  "https://secure.payu.in/_payment",
  "https://test.payu.in/_payment",
];

function PaymentRedirectContent() {
  const searchParams = useSearchParams();
  const formRef = useRef(null);
  const submittedRef = useRef(false);

  const paymentUrl = searchParams.get("paymentUrl");
  const formDataRaw = searchParams.get("formData");

  const formData = useMemo(() => {
    try {
      return formDataRaw ? JSON.parse(formDataRaw) : {};
    } catch {
      return {};
    }
  }, [formDataRaw]);

  useEffect(() => {
    const goToPricing = () => window.location.replace("/dashboard/pricing");
    const onPageShow = (e) => e.persisted && goToPricing();
    window.addEventListener("pageshow", onPageShow);

    if (!submittedRef.current) {
      submittedRef.current = true;

      const isValidUrl = ALLOWED_PAYU_URLS.includes(paymentUrl);
      const key = `payu_${formData.txnid || formDataRaw}`;

      if (!isValidUrl || !formData.txnid || sessionStorage.getItem(key)) {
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
          <input key={key} type="hidden" name={key} value={formData[key] ?? ""} />
        ))}
      </form>
    </div>
  );
}

export default function PaymentRedirectPage() {
  return (
    <Suspense fallback={null}>
      <PaymentRedirectContent />
    </Suspense>
  );
}