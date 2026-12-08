"use client";

import React, { useState, useMemo, useCallback, useEffect } from "react";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import {
  Calendar,
  CalendarX2,
  CalendarClock,
  FileText,
  FileSpreadsheet,
  RefreshCw,
  ChevronLeft,
  Search,
} from "lucide-react";
import api from "../../utils/api";
import { formatDate } from "../../utils/batch";

const currency = (v) => `₹${Number(v || 0).toFixed(2)}`;
const safe = (v) => (v === undefined || v === null || v === "" ? "-" : String(v));

const toInputDate = (date) => {
  if (!date) return "";
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const fromInputDate = (str) => {
  if (!str) return null;
  const [y, m, d] = str.split("-").map(Number);
  return new Date(y, m - 1, d);
};

const PRESETS = [
  { key: "expired", label: "Expired", params: { status: "expired" } },
  { key: "7", label: "Next 7 days", params: { status: "expiring", days: 7 } },
  { key: "30", label: "Next 30 days", params: { status: "expiring", days: 30 } },
  { key: "60", label: "Next 60 days", params: { status: "expiring", days: 60 } },
  { key: "90", label: "Next 90 days", params: { status: "expiring", days: 90 } },
  { key: "all", label: "All batches", params: { status: "all" } },
];

const SEVERITY = {
  expired: { label: "Expired", cls: "bg-red-50 text-red-600 border-red-200" },
  critical: { label: "≤ 7 days", cls: "bg-orange-50 text-orange-600 border-orange-200" },
  warning: { label: "Expiring", cls: "bg-amber-50 text-amber-700 border-amber-200" },
  ok: { label: "OK", cls: "bg-emerald-50 text-emerald-600 border-emerald-200" },
};

const daysText = (d) =>
  d < 0 ? `${Math.abs(d)} days ago` : d === 0 ? "Today" : `${d} days`;

export default function ExpiryReportPage() {
  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(false);
  const [presetKey, setPresetKey] = useState("30");
  const [search, setSearch] = useState("");
  const [startDate, setStartDate] = useState(null);
  const [endDate, setEndDate] = useState(null);
  const [storedata, setStoredata] = useState({});

  useEffect(() => {
    (async () => {
      try {
        const res = await api.get("/store");
        setStoredata(res?.data || {});
      } catch {
        /* silent */
      }
    })();
  }, []);

  const storeName = storedata?.name || "Store";

  const fetchReport = useCallback(async () => {
    try {
      setLoading(true);
      const preset = PRESETS.find((p) => p.key === presetKey);
      const params = { ...(preset?.params || { status: "all" }) };
      if (search.trim()) params.search = search.trim();
      if (startDate && endDate) {
        const s = new Date(startDate);
        s.setHours(0, 0, 0, 0);
        const e = new Date(endDate);
        e.setHours(23, 59, 59, 999);
        params.startDate = s.getTime();
        params.endDate = e.getTime();
      }
      const res = await api.get("/batch/expiry-report", { params });
      const d = res?.data ?? {};
      setRows(Array.isArray(d.rows) ? d.rows : []);
      setSummary(d.summary || null);
    } catch (e) {
      console.error("Expiry report error:", e?.message);
      toast.error("Failed to fetch expiry report.");
      setRows([]);
      setSummary(null);
    } finally {
      setLoading(false);
    }
  }, [presetKey, search, startDate, endDate]);

  // filters change → auto fetch (search is debounced)
  useEffect(() => {
    const t = setTimeout(fetchReport, 300);
    return () => clearTimeout(t);
  }, [fetchReport]);

  const pickPreset = (key) => {
    setPresetKey(key);
    setStartDate(null);
    setEndDate(null);
  };

  const clearAll = () => {
    setPresetKey("30");
    setSearch("");
    setStartDate(null);
    setEndDate(null);
  };

  const periodLabel = useMemo(() => {
    if (startDate && endDate) return `Expiry between ${formatDate(startDate)} – ${formatDate(endDate)}`;
    return PRESETS.find((p) => p.key === presetKey)?.label || "All batches";
  }, [presetKey, startDate, endDate]);

  const hasData = rows.length > 0;

  // ── PDF ──
  const exportPDF = () => {
    if (!hasData) return toast.error("No data to export.");
    const body = rows
      .map(
        (r, i) => `<tr>
          <td>${i + 1}</td><td>${safe(r.productName)}</td><td>${safe(r.batchNo)}</td>
          <td>${formatDate(r.mfgDate)}</td><td>${formatDate(r.expiryDate)}</td>
          <td>${daysText(r.daysLeft)}</td><td style="text-align:right">${r.quantity}</td>
          <td style="text-align:right">${currency(r.purchaseRate)}</td>
          <td style="text-align:right">${currency(r.stockValue)}</td></tr>`,
      )
      .join("");
    const html = `<html><head><meta charset="utf-8"/><style>
      @page{size:A4 landscape;margin:16px} body{font-family:Arial;font-size:11px;padding:12px}
      table{width:100%;border-collapse:collapse} th,td{border-bottom:1px solid #e5e5e5;padding:6px 8px;text-align:left}
      th{background:#f5f5f5;font-size:10px;text-transform:uppercase}</style></head><body>
      <h2 style="text-align:center;margin:0">${storeName}</h2>
      <h3>Expiry Report — ${periodLabel}</h3>
      <p>Batches: ${summary?.totalBatches || 0} | Expired value: ${currency(summary?.expired?.value)} | Expiring value: ${currency(summary?.expiring?.value)}</p>
      <table><thead><tr><th>#</th><th>Product</th><th>Batch No</th><th>Mfg</th><th>Expiry</th><th>Days Left</th><th>Qty</th><th>Cost/Unit</th><th>Stock Value</th></tr></thead>
      <tbody>${body}</tbody></table>
      <p style="color:#888;font-size:9px">AMDAANI — Generated ${new Date().toLocaleString("en-IN")}</p>
      </body></html>`;
    const w = window.open("", "_blank");
    if (!w) return toast.error("Popup blocked — please allow popups to export PDF.");
    w.document.open();
    w.document.write(html);
    w.document.close();
    setTimeout(() => w.print(), 400);
  };

  // ── Excel ──
  const exportExcel = () => {
    if (!hasData) return toast.error("No data to export.");
    try {
      const data = rows.map((r) => ({
        Product: r.productName,
        "Batch No": r.batchNo || "-",
        Barcode: r.barcode || "-",
        "Mfg Date": formatDate(r.mfgDate),
        "Expiry Date": formatDate(r.expiryDate),
        "Days Left": r.daysLeft,
        Status: SEVERITY[r.severity]?.label,
        Qty: r.quantity,
        Unit: r.unit || "-",
        "Cost / Unit": r.purchaseRate,
        "Stock Value": r.stockValue,
      }));
      const ws = XLSX.utils.json_to_sheet(data);
      ws["!cols"] = Object.keys(data[0]).map((k) => ({ wch: Math.max(14, k.length + 2) }));
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Expiry Report");
      const out = XLSX.write(wb, { type: "array", bookType: "xlsx" });
      const url = URL.createObjectURL(new Blob([out], { type: "application/octet-stream" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `Expiry_Report_${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success("Excel file downloaded.");
    } catch {
      toast.error("Could not generate Excel file.");
    }
  };

  return (
    <div className="h-full flex flex-col overflow-hidden bg-slate-50">
      <div className="px-4 md:px-6 pt-4 pb-3 shrink-0">
        {/* TOP BAR */}
        <div className="flex items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => window.history.back()}
              className="h-9 w-9 shrink-0 rounded-full border border-slate-200 bg-white flex items-center justify-center text-slate-600 hover:bg-slate-50"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h1 className="text-xl lg:text-2xl font-bold leading-tight text-slate-900">Expiry Report</h1>
              <p className="text-sm text-slate-500 hidden sm:block">
                Batch-wise stock that is expired or about to expire
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={exportPDF}
              disabled={!hasData || loading}
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-red-600 hover:bg-red-50 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 text-sm font-medium"
            >
              <FileText className="w-4 h-4" />PDF
            </button>
            <button
              onClick={exportExcel}
              disabled={!hasData || loading}
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-emerald-600 hover:bg-emerald-50 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 text-sm font-medium"
            >
              <FileSpreadsheet className="w-4 h-4" />Excel
            </button>
          </div>
        </div>

        {/* Filter toolbar */}
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-3 flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 flex-wrap">
            {PRESETS.map((p) => {
              const active = !startDate && presetKey === p.key;
              return (
                <button
                  key={p.key}
                  onClick={() => pickPreset(p.key)}
                  className={`h-9 px-3 rounded-lg text-[12.5px] font-semibold transition-colors ${
                    active
                      ? p.key === "expired"
                        ? "bg-red-50 text-red-600 border border-red-200"
                        : "bg-blue-50 text-blue-600 border border-blue-200"
                      : "text-slate-500 border border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          <div className="h-6 w-px bg-slate-200 shrink-0" />

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="relative">
              <Calendar className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
              <input
                type="date"
                value={toInputDate(startDate)}
                onChange={(e) => setStartDate(fromInputDate(e.target.value))}
                className="h-9 w-[150px] pl-8 pr-2 rounded-lg border border-slate-200 text-[13px] text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              />
            </div>
            <span className="text-slate-300 text-xs">–</span>
            <div className="relative">
              <Calendar className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
              <input
                type="date"
                value={toInputDate(endDate)}
                onChange={(e) => setEndDate(fromInputDate(e.target.value))}
                className="h-9 w-[150px] pl-8 pr-2 rounded-lg border border-slate-200 text-[13px] text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              />
            </div>
          </div>

          <div className="relative min-w-[200px] flex-1 max-w-xs">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Product, batch no or barcode…"
              className="w-full h-9 pl-8 pr-2 rounded-lg border border-slate-200 text-[13px] focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
            />
          </div>

          <button
            onClick={clearAll}
            disabled={loading}
            title="Reset filters"
            className="h-9 w-9 shrink-0 rounded-lg border border-slate-200 flex items-center justify-center text-slate-500 hover:bg-slate-50 disabled:opacity-40"
          >
            <CalendarX2 className="w-4 h-4" />
          </button>

          <button
            onClick={fetchReport}
            disabled={loading}
            className="h-9 px-4 ml-auto shrink-0 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-[13px] font-semibold flex items-center gap-2"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            {loading ? "Loading..." : "Refresh"}
          </button>
        </div>
      </div>

      {/* CONTENT */}
      <div className="flex-1 overflow-y-auto px-4 md:px-6 pb-6">
        {loading && !hasData ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-400">
            <RefreshCw className="w-6 h-6 animate-spin mb-2" />
            <span className="text-sm">Loading...</span>
          </div>
        ) : !hasData ? (
          <div className="flex flex-col items-center justify-center py-20 text-center px-6 bg-white rounded-2xl border border-slate-200 shadow-sm">
            <CalendarClock className="w-12 h-12 text-slate-200 mb-3" />
            <p className="text-sm font-semibold text-slate-600">No Data</p>
            <p className="text-xs text-slate-400 mt-1">No batches found for the selected filters.</p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 lg:p-5">
              <div className="flex items-center gap-1.5 text-xs text-slate-400 mb-3">
                <Calendar className="w-3.5 h-3.5" />
                {periodLabel}
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <StatCard label="Batches" value={String(summary?.totalBatches || 0)} />
                <StatCard
                  label={`Expired · ${summary?.expired?.batches || 0} batches`}
                  value={currency(summary?.expired?.value)}
                  tone="red"
                />
                <StatCard
                  label={`Expiring soon · ${summary?.expiring?.batches || 0} batches`}
                  value={currency(summary?.expiring?.value)}
                  tone="amber"
                />
                <StatCard label="Total Stock Value" value={currency(summary?.totalValue)} tone="blue" />
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 bg-slate-50">
                <h2 className="text-base font-semibold text-slate-700">Batch-wise Expiry</h2>
                <span className="text-xs font-medium text-slate-500 bg-white border border-slate-200 rounded-full px-2.5 py-1">
                  {rows.length} batches
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide border-b border-slate-200">
                      <th className="text-left font-semibold px-4 py-2.5 w-10">#</th>
                      <th className="text-left font-semibold px-4 py-2.5">Product</th>
                      <th className="text-left font-semibold px-4 py-2.5">Batch No</th>
                      <th className="text-left font-semibold px-4 py-2.5">Mfg</th>
                      <th className="text-left font-semibold px-4 py-2.5">Expiry</th>
                      <th className="text-center font-semibold px-4 py-2.5">Status</th>
                      <th className="text-right font-semibold px-4 py-2.5">Qty</th>
                      <th className="text-right font-semibold px-4 py-2.5">Cost / Unit</th>
                      <th className="text-right font-semibold px-4 py-2.5">Stock Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, idx) => {
                      const sev = SEVERITY[r.severity] || SEVERITY.ok;
                      return (
                        <tr
                          key={r._id}
                          className={`border-b border-slate-100 hover:bg-blue-50/50 transition-colors ${
                            idx % 2 === 1 ? "bg-slate-50/40" : "bg-white"
                          }`}
                        >
                          <td className="px-4 py-2.5 text-slate-400">{idx + 1}</td>
                          <td className="px-4 py-2.5">
                            <p className="font-semibold text-slate-800 capitalize">{safe(r.productName)}</p>
                            {r.barcode && <p className="text-xs text-slate-400">{r.barcode}</p>}
                          </td>
                          <td className="px-4 py-2.5 text-slate-700 font-medium">{safe(r.batchNo)}</td>
                          <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">{formatDate(r.mfgDate)}</td>
                          <td className="px-4 py-2.5 text-slate-700 whitespace-nowrap">
                            {formatDate(r.expiryDate)}
                            <span className="block text-xs text-slate-400">{daysText(r.daysLeft)}</span>
                          </td>
                          <td className="px-4 py-2.5 text-center">
                            <span className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded-full border ${sev.cls}`}>
                              {sev.label}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right font-semibold text-slate-800">
                            {r.quantity} <span className="text-xs text-slate-400">{r.unit}</span>
                          </td>
                          <td className="px-4 py-2.5 text-right text-slate-600 whitespace-nowrap">
                            {currency(r.purchaseRate)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-bold text-slate-800 whitespace-nowrap">
                            {currency(r.stockValue)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-100 border-t-2 border-slate-200 text-sm font-bold text-slate-800">
                      <td className="px-4 py-3" colSpan={6}>Total</td>
                      <td className="px-4 py-3 text-right">
                        {rows.reduce((s, r) => s + Number(r.quantity || 0), 0)}
                      </td>
                      <td />
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {currency(rows.reduce((s, r) => s + Number(r.stockValue || 0), 0))}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const TONES = {
  neutral: { box: "bg-slate-50 border-slate-100", label: "text-slate-400", value: "text-slate-800" },
  red: { box: "bg-red-50 border-red-100", label: "text-red-400", value: "text-red-600" },
  amber: { box: "bg-amber-50 border-amber-100", label: "text-amber-500", value: "text-amber-600" },
  blue: { box: "bg-blue-50 border-blue-100", label: "text-blue-400", value: "text-blue-600" },
};

function StatCard({ label, value, tone = "neutral" }) {
  const t = TONES[tone] || TONES.neutral;
  return (
    <div className={`rounded-xl border px-4 py-2.5 ${t.box}`}>
      <p className={`text-[11px] font-semibold uppercase tracking-wide ${t.label}`}>{label}</p>
      <p className={`text-lg lg:text-xl font-extrabold leading-tight mt-0.5 truncate ${t.value}`}>{value}</p>
    </div>
  );
}