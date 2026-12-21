"use client";

import React, { useState, useMemo, useCallback, useEffect } from "react";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import {
  Calendar,
  CalendarX2,
  FileText,
  FileSpreadsheet,
  FileJson,
  RefreshCw,
  ChevronLeft,
} from "lucide-react";
import api from "../../utils/api";
import {
  isValidGstin,
  buildModel,
  mainSheet,
  buildSalesWorkbook,
  buildPurchaseWorkbook,
  buildGstr1Json,
} from "./gstr1Export";

// NOTE: multi-item invoice ekadhik row hoye ase, same _id ar same invoiceAmount soho.

const num = (v) => Number(v || 0);
const currency = (v) =>
  `₹${num(v).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
const safe = (v) =>
  v === undefined || v === null || v === "" || v === "-" ? "-" : String(v);
const qtyFmt = (v) => String(Number(num(v).toFixed(3)));

const escapeHtml = (v) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const formatDDMMYY = (dateStr) => {
  if (!dateStr) return "-";
  const d = new Date(dateStr);
  if (isNaN(d)) return "-";
  return d.toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata" });
};

const formatShort = (date) =>
  date ? new Date(date).toLocaleDateString("en-GB") : "All";

const toInputDate = (date) => {
  if (!date) return "";
  const d = new Date(date);
  if (isNaN(d)) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const parseInputDate = (str) => {
  if (!str) return null;
  const [y, m, d] = str.split("-").map(Number);
  return new Date(y, m - 1, d);
};

const downloadBlob = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

const ENDPOINTS = {
  sales: "/invoice/gst-sales-report",
  purchase: "/invoice/gst-purchase",
};

const getRow = (item, gstType) => {
  const isSales = gstType === "sales";
  const cgst = num(item.cgstAmount);
  const sgst = num(item.sgstAmount);
  const igst = num(item.igstAmount);

  return {
    id: item._id,
    invoiceNo: item.invoiceNumber ?? item.billNumber,
    date: item.invoiceDate ?? item.purchaseDate,
    partyName: isSales
      ? (item.customerName ?? item.partyName)
      : (item.supplierName ?? item.vendorName),
    partyGst: isSales
      ? (item.customerGst ?? item.partyGst)
      : (item.supplierGst ?? item.vendorGst),
    pos: item.customerStateCode || "",
    invoiceAmount: num(item.invoiceAmount ?? item.billAmount),
    item: item.item,
    unit: item.unit,
    hsn: item.hsn,
    quantity: num(item.quantity),
    taxableValue: num(item.taxableValue),
    gstRate: num(item.gstRate),
    isIgst: !!item.isIgst,
    cgst,
    sgst,
    igst,
    cgstPct: num(item.cgstPercent),
    sgstPct: num(item.sgstPercent),
    igstPct: num(item.igstPercent),
    totalGst: cgst + sgst + igst,
  };
};

const itemLabel = (r) => `${safe(r.item)}${r.unit ? ` (${r.unit})` : ""}`;

export default function GstReportPage() {
  const [gstType, setGstType] = useState("sales");
  const [gstData, setGstData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [startDate, setStartDate] = useState(null);
  const [endDate, setEndDate] = useState(null);
  const [hasFetched, setHasFetched] = useState(false);
  const [storedata, setStoredata] = useState({});

  useEffect(() => {
    (async () => {
      try {
        const res = await api.get("/store");
        setStoredata(res?.data?.data || res?.data || {});
      } catch {
        /* silent */
      }
    })();
  }, []);

  const storeName = storedata?.name || storedata?.storeName || "Store";
  const gstin = (storedata?.gstNumber || storedata?.gstin || "").trim().toUpperCase();
  const isSales = gstType === "sales";

  const formattedRange = `${formatShort(startDate)} – ${formatShort(endDate)}`;

  const fetchReport = useCallback(async (start, end, type) => {
    if (!start || !end) {
      toast.error("Please select both start and end dates.");
      return;
    }
    try {
      setLoading(true);
      const res = await api.get(ENDPOINTS[type], {
        params: { startDate: toInputDate(start), endDate: toInputDate(end) },
      });
      let rows = [];
      if (Array.isArray(res?.data)) rows = res.data;
      else if (Array.isArray(res?.data?.data)) rows = res.data.data;
      setGstData(rows);
      setHasFetched(true);
      if (!rows.length) toast.error("No records found for the selected period.");
    } catch (err) {
      console.error("GST fetch error:", err?.message);
      toast.error("Failed to fetch GST report.");
      setGstData([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const handleTypeChange = (value) => {
    setGstType(value);
    setGstData([]);
    setHasFetched(false);
    if (startDate && endDate) fetchReport(startDate, endDate, value);
  };

  const changeDate = (setter) => (e) => {
    setter(parseInputDate(e.target.value));
    // purono data notun date-er naam-e export jate na hoy
    setGstData([]);
    setHasFetched(false);
  };

  const applyRange = (start, end) => {
    setStartDate(start);
    setEndDate(end);
    fetchReport(start, end, gstType);
  };

  const applyThisYear = () => {
    const t = new Date();
    const year = t.getMonth() >= 3 ? t.getFullYear() : t.getFullYear() - 1;
    applyRange(new Date(year, 3, 1), t);
  };
  const applyThisMonth = () => {
    const t = new Date();
    applyRange(new Date(t.getFullYear(), t.getMonth(), 1), t);
  };
  const applyPreviousMonth = () => {
    const t = new Date();
    applyRange(
      new Date(t.getFullYear(), t.getMonth() - 1, 1),
      new Date(t.getFullYear(), t.getMonth(), 0),
    );
  };

  const clearDates = () => {
    setStartDate(null);
    setEndDate(null);
    setGstData([]);
    setHasFetched(false);
  };

  const normalizedRows = useMemo(() => {
    const groups = new Map();
    gstData.forEach((raw) => {
      const key = raw._id ?? `${raw.invoiceNumber}-${raw.invoiceDate}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(raw);
    });
    return [...groups.values()].flatMap((rows) =>
      rows.map((raw, idx) => ({ ...getRow(raw, gstType), isFirst: idx === 0 })),
    );
  }, [gstData, gstType]);

  const totals = useMemo(() => {
    const t = { count: 0, taxableValue: 0, cgst: 0, sgst: 0, igst: 0, totalAmount: 0 };
    normalizedRows.forEach((r) => {
      t.taxableValue += r.taxableValue;
      t.cgst += r.cgst;
      t.sgst += r.sgst;
      t.igst += r.igst;
      if (r.isFirst) {
        t.count += 1;
        t.totalAmount += r.invoiceAmount;
      }
    });
    t.totalGst = t.cgst + t.sgst + t.igst;
    return t;
  }, [normalizedRows]);

  const hasData = normalizedRows.length > 0;
  const partyLabel = isSales ? "Customer" : "Vendor";
  const invoiceLabel = isSales ? "Invoice No" : "Bill No";

  const getModel = () => buildModel(normalizedRows, gstin, gstType);
  const meta = { start: startDate, end: endDate, storeName };
  const fileTag = () =>
    `${String(endDate.getMonth() + 1).padStart(2, "0")}${endDate.getFullYear()}`;

  const exportPDF = () => {
    const aoa = mainSheet(getModel(), meta);
    const rows = aoa
      .slice(9)
      .filter((r) => r.length)
      .map((r, i) => {
        // prothom 2 ta row header
        const tag = i < 2 ? "th" : "td";
        const cells = i === 0 ? aoa[10] : r;
        return i === 0
          ? ""
          : `<tr>${cells.map((c) => `<${tag}>${escapeHtml(c)}</${tag}>`).join("")}</tr>`;
      })
      .join("");
    const w = window.open("", "_blank");
    if (!w) {
      toast.error("Popup blocked — please allow popups to export PDF.");
      return;
    }
    w.document.write(`<html><head><meta charset="utf-8"/><style>
      @page{size:A4 landscape;margin:12mm}
      body{font-family:Arial;font-size:9px}
      table{width:100%;border-collapse:collapse}
      th,td{border:1px solid #999;padding:3px}
      th{background:#eef2ff}
      </style></head><body>
      <h2>${escapeHtml(storeName)}</h2>
      <p>GSTIN: ${escapeHtml(gstin)} | GST ${isSales ? "Sales" : "Purchase"} Report | ${formattedRange}</p>
      <table>${rows}</table></body></html>`);
    w.document.close();
    setTimeout(() => w.print(), 400);
  };

  const exportExcel = () => {
    try {
      const model = getModel();
      const wb = isSales
        ? buildSalesWorkbook(model, meta)
        : buildPurchaseWorkbook(model, meta);
      // .xls (apnar sample-er moto)
      const out = XLSX.write(wb, { type: "array", bookType: "biff8" });
      downloadBlob(
        new Blob([out], { type: "application/vnd.ms-excel" }),
        `${isSales ? "GSTR1" : "Purchase"}_Report_${fileTag()}.xls`,
      );
      if (model.issues.length)
        toast.warning(`Check korun: ${model.issues.slice(0, 3).join(" | ")}`);
      else toast.success("Excel file downloaded.");
    } catch (e) {
      console.error("Excel export error:", e);
      toast.error("Could not generate Excel file.");
    }
  };

  const exportJSON = () => {
    if (!isValidGstin(gstin)) {
      toast.error("Store GSTIN missing or invalid — update store profile first.");
      return;
    }
    const model = getModel();
    if (model.issues.length) {
      toast.error(
        `${model.issues.length} ta somossa: ${model.issues.slice(0, 3).join(" | ")}`,
      );
      return;
    }
    if (
      startDate.getMonth() !== endDate.getMonth() ||
      startDate.getFullYear() !== endDate.getFullYear()
    ) {
      toast.warning("Ekadhik maas select kora ache. Return period end date theke neoa holo.");
    }
    try {
      const payload = buildGstr1Json(model, fileTag());
      downloadBlob(
        new Blob([JSON.stringify(payload)], { type: "application/json" }),
        `GSTR1_${gstin}_${payload.fp}.json`,
      );
      toast.success("GSTR-1 JSON downloaded.");
    } catch (e) {
      console.error("JSON export error:", e);
      toast.error("Could not generate GST JSON.");
    }
  };

  const emptyMessage =
    !startDate || !endDate
      ? "Select a date range and tap Generate."
      : hasFetched
        ? "No records found for the selected period."
        : "Tap Generate to load the report.";

  const exportBtn =
    "h-9 px-3 shrink-0 whitespace-nowrap rounded-lg border border-slate-200 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 text-sm font-medium";
  const dateInput =
    "h-9 w-[150px] pl-8 pr-2 rounded-lg border border-slate-200 text-[13px] text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500";

  return (
    <div className="h-full min-h-0 w-full max-w-full min-w-0 [contain:inline-size] flex flex-col overflow-hidden bg-slate-50/40">
      <div className="px-4 md:px-6 pt-3 pb-2 shrink-0 min-w-0">
        <div className="flex items-center justify-between gap-2 flex-wrap mb-2 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              onClick={() => window.history.back()}
              className="w-8 h-8 shrink-0 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <h1 className="text-lg font-bold text-slate-900 whitespace-nowrap">GST Report</h1>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button onClick={exportPDF} disabled={!hasData || loading} className={`${exportBtn} text-red-600 hover:bg-red-50`}>
              <FileText className="w-4 h-4" />
              PDF
            </button>
            <button onClick={exportExcel} disabled={!hasData || loading} className={`${exportBtn} text-emerald-600 hover:bg-emerald-50`}>
              <FileSpreadsheet className="w-4 h-4" />
              Excel
            </button>
            <button
              onClick={exportJSON}
              disabled={!hasData || loading || !isSales}
              title={isSales ? "Download GSTR-1 JSON" : "GSTR-1 JSON shudhu Sales-er jonno"}
              className={`${exportBtn} text-amber-600 hover:bg-amber-50`}
            >
              <FileJson className="w-4 h-4" />
              JSON
            </button>
          </div>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-2xl p-2.5 flex items-center gap-2 flex-wrap min-w-0">
          <div className="flex p-1 bg-slate-100 rounded-lg shrink-0">
            {[
              { value: "sales", label: "Sales GST" },
              { value: "purchase", label: "Purchase GST" },
            ].map((opt) => (
              <button
                key={opt.value}
                onClick={() => handleTypeChange(opt.value)}
                disabled={loading}
                className={`h-7 px-3 rounded-md text-[12.5px] font-semibold whitespace-nowrap transition-colors ${
                  gstType === opt.value
                    ? "bg-white text-blue-600 shadow-sm"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="h-6 w-px bg-slate-200 shrink-0 hidden md:block" />

          <div className="flex items-center gap-1.5 shrink-0">
            {[
              [startDate, setStartDate],
              [endDate, setEndDate],
            ].map(([value, setter], i) => (
              <div key={i} className="relative">
                <Calendar className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
                <input
                  type="date"
                  value={toInputDate(value)}
                  max={toInputDate(new Date())}
                  onChange={changeDate(setter)}
                  className={dateInput}
                />
              </div>
            ))}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {[
              { label: "This Year", fn: applyThisYear },
              { label: "This Month", fn: applyThisMonth },
              { label: "Prev Month", fn: applyPreviousMonth },
            ].map(({ label, fn }) => (
              <button
                key={label}
                onClick={fn}
                disabled={loading}
                className="h-9 px-3 shrink-0 whitespace-nowrap rounded-lg border border-slate-200 text-[12.5px] font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              >
                {label}
              </button>
            ))}
          </div>

          <button
            onClick={clearDates}
            disabled={loading || (!startDate && !endDate)}
            title="Clear dates"
            className="h-9 w-9 shrink-0 rounded-lg border border-slate-200 flex items-center justify-center text-slate-500 hover:bg-slate-50 disabled:opacity-40"
          >
            <CalendarX2 className="w-4 h-4" />
          </button>

          <button
            onClick={() => fetchReport(startDate, endDate, gstType)}
            disabled={!startDate || !endDate || loading}
            className="h-9 px-4 ml-auto shrink-0 whitespace-nowrap rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white text-[13px] font-semibold flex items-center gap-2 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            {loading ? "Loading..." : "Generate"}
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 min-w-0 flex flex-col gap-3 px-4 md:px-6 pb-4">
        {loading ? (
          <div className="flex-1 flex flex-col items-center justify-center text-slate-400">
            <RefreshCw className="w-6 h-6 animate-spin mb-2" />
            <span className="text-sm">Loading...</span>
          </div>
        ) : !hasData ? (
          <div className="flex-1 flex items-center justify-center text-slate-400 text-sm text-center">
            {emptyMessage}
          </div>
        ) : (
          <>
            <div className="shrink-0 min-w-0 bg-white border border-slate-200/80 rounded-2xl px-4 py-2.5">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] text-slate-400">Range</span>
                <span className="text-[11px] text-slate-400">{formattedRange}</span>
              </div>
              <div className="grid grid-cols-3 lg:grid-cols-6 gap-x-4 gap-y-2">
                <SummaryStat label="Total Amount" value={currency(totals.totalAmount)} bold />
                <SummaryStat label="Taxable" value={currency(totals.taxableValue)} />
                <SummaryStat label="Count" value={String(totals.count)} />
                <SummaryStat label="CGST" value={currency(totals.cgst)} accent="text-orange-600" />
                <SummaryStat label="SGST" value={currency(totals.sgst)} accent="text-orange-600" />
                <SummaryStat label="Total GST" value={currency(totals.totalGst)} accent="text-blue-600" bold />
              </div>
            </div>

            <div className="flex-1 min-h-0 min-w-0 max-w-full flex flex-col bg-white border border-slate-200/80 rounded-2xl overflow-hidden">
              <div className="shrink-0 px-4 py-2.5 border-b border-slate-100 flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-800">
                  {isSales ? "Sales" : "Purchase"} GST Entries
                </h2>
                <span className="text-xs text-slate-400">{totals.count} records</span>
              </div>

              <div className="flex-1 min-h-0 min-w-0 w-full overflow-auto">
                <table className="w-full text-sm min-w-[1100px] border-separate border-spacing-0">
                  <thead>
                    <tr className="text-slate-500 text-xs uppercase tracking-wide">
                      {[
                        ["Date", "left"], [invoiceLabel, "left"], [partyLabel, "left"],
                        ["GSTIN", "left"], ["Item", "left"], ["HSN", "left"],
                        ["Qty", "right"], ["Taxable", "right"], ["CGST", "right"],
                        ["SGST", "right"], ["Total GST", "right"], ["Amount", "right"],
                      ].map(([label, align]) => (
                        <th
                          key={label}
                          className={`sticky top-0 z-10 bg-slate-50 border-b border-slate-200 font-semibold px-4 py-2.5 whitespace-nowrap ${
                            align === "right" ? "text-right" : "text-left"
                          }`}
                        >
                          {label}
                        </th>
                      ))}
                    </tr>
                  </thead>

                  <tbody>
                    {normalizedRows.map((r, i) => {
                      const cell = `px-4 py-2 border-t ${
                        r.isFirst && i !== 0 ? "border-slate-200" : "border-slate-50"
                      }`;
                      return (
                        <tr key={`${r.id || "row"}-${i}`} className="hover:bg-slate-50 transition-colors">
                          <td className={`${cell} text-slate-600 whitespace-nowrap`}>
                            {r.isFirst ? formatDDMMYY(r.date) : ""}
                          </td>
                          <td className={`${cell} font-medium text-slate-800 whitespace-nowrap`}>
                            {r.isFirst ? safe(r.invoiceNo) : <span className="text-slate-300">↳</span>}
                          </td>
                          <td className={`${cell} text-slate-700 whitespace-nowrap`}>
                            {r.isFirst ? safe(r.partyName) : ""}
                          </td>
                          <td className={`${cell} text-slate-500 whitespace-nowrap font-mono text-xs`}>
                            {r.isFirst ? safe(r.partyGst) : ""}
                          </td>
                          <td className={`${cell} text-slate-700`}>{itemLabel(r)}</td>
                          <td className={`${cell} text-slate-500`}>{safe(r.hsn)}</td>
                          <td className={`${cell} text-right text-slate-600 whitespace-nowrap`}>
                            {qtyFmt(r.quantity)}
                          </td>
                          <td className={`${cell} text-right text-slate-600 tabular-nums`}>
                            {currency(r.taxableValue)}
                          </td>
                          <td className={`${cell} text-right text-orange-600 tabular-nums`}>
                            {currency(r.cgst)}
                            <div className="text-[10px] text-slate-400">{r.cgstPct}%</div>
                          </td>
                          <td className={`${cell} text-right text-orange-600 tabular-nums`}>
                            {currency(r.sgst)}
                            <div className="text-[10px] text-slate-400">{r.sgstPct}%</div>
                          </td>
                          <td className={`${cell} text-right font-semibold text-blue-600 tabular-nums`}>
                            {currency(r.totalGst)}
                          </td>
                          <td className={`${cell} text-right font-semibold text-slate-800 tabular-nums`}>
                            {r.isFirst ? currency(r.invoiceAmount) : ""}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>

                  <tfoot>
                    <tr className="font-semibold text-slate-800">
                      <td colSpan={7} className="sticky bottom-0 z-10 bg-slate-50 border-t-2 border-slate-300 px-4 py-2.5 text-right">
                        Total:
                      </td>
                      {[totals.taxableValue, totals.cgst, totals.sgst, totals.totalGst, totals.totalAmount].map((v, i) => (
                        <td key={i} className="sticky bottom-0 z-10 bg-slate-50 border-t-2 border-slate-300 px-4 py-2.5 text-right tabular-nums whitespace-nowrap">
                          {currency(v)}
                        </td>
                      ))}
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function SummaryStat({ label, value, accent, bold }) {
  return (
    <div className="min-w-0">
      <div className="text-[10.5px] font-semibold text-slate-400 uppercase tracking-wide truncate">
        {label}
      </div>
      <div className={`${bold ? "text-base" : "text-sm"} font-bold ${accent || "text-slate-800"} truncate`}>
        {value}
      </div>
    </div>
  );
}