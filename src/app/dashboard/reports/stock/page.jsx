"use client";

import ReportTabs from "@/components/ReportTabs";
import StockMovement from "./StockMovement";
import BatchStock from "../batch-stock/page";

export default function StockReportPage() {
  return (
    <ReportTabs
      tabs={[
        { key: "stock", label: "Stock Report", content: <StockMovement /> },
        { key: "batch", label: "Batch Wise Stock", content: <BatchStock /> },
      ]}
    />
  );
}