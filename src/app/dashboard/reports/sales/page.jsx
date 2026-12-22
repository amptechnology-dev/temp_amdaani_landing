"use client";

import ReportTabs from "@/components/ReportTabs";
import SalesRegister from "./SalesRegister";
import CancelledReport from "../cancelled-sales/page";

export default function SalesReportPage() {
  return (
    <ReportTabs
      tabs={[
        { key: "sales", label: "Sales Report", content: <SalesRegister /> },
        { key: "cancelled", label: "Cancelled Sales", content: <CancelledReport type="sales" /> },
      ]}
    />
  );
}