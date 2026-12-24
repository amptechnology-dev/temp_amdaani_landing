"use client";

import ReportTabs from "@/components/ReportTabs";
import StockMovement from "./StockMovement";
import BatchStock from "../batch-stock/page";
import { useAuth } from "../../../../../context/AuthContext";

export default function StockReportPage() {
  const { storeSettings } = useAuth();
  const isBatchEnabled = Boolean(storeSettings?.batchTracking);

  console.log("batchTracking:", storeSettings?.batchTracking, storeSettings);

  const tabs = [
    { key: "stock", label: "Stock Report", content: <StockMovement /> },
  ];

  if (isBatchEnabled) {
    tabs.push({
      key: "batch",
      label: "Batch Wise Stock",
      content: <BatchStock />,
    });
  }

  return <ReportTabs tabs={tabs} />;
}