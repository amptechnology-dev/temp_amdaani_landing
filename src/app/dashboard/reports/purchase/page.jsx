"use client";

import ReportTabs from "@/components/ReportTabs";
import PurchaseRegister from "./PurchaseRegister";
import CancelledReport from "../cancelled-sales/page";

export default function PurchaseReportPage() {
  return (
    <ReportTabs
      tabs={[
        { key: "purchase", label: "Purchase Report", content: <PurchaseRegister /> },
        { key: "cancelled", label: "Cancelled Purchase", content: <CancelledReport type="purchase" /> },
      ]}
    />
  );
}