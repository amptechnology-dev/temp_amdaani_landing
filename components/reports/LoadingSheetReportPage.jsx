"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import {
  Search,
  X,
  Calendar,
  CalendarX2,
  FileText,
  FileSpreadsheet,
  RefreshCw,
  ChevronLeft,
} from "lucide-react";
import api from "../../utils/api";

// -----------------------------------------
// Helpers
// -----------------------------------------
const qtyFmt = (n) =>
  Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 3 });

const formatDate = (date) => {
  if (!date) return "All";
  const d = new Date(date);
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getFullYear()).slice(-2)}`;
};

// local year/month/day diye YYYY-MM-DD (toISOString UTC te ekdin pichiye jay)
const toInputDate = (date) => {
  if (!date) return "";
  const d = new Date(date);
  if (isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const parseInputDate = (value) => {
  if (!value) return null;
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, m - 1, d);
};

const startOfDay = (d) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};
const endOfDay = (d) => {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
};

// Financial year start (1 April)
const fyStartOf = (today) =>
  today.getMonth() + 1 >= 4
    ? new Date(today.getFullYear(), 3, 1)
    : new Date(today.getFullYear() - 1, 3, 1);

export default function LoadingSheetReportPage() {
  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(false);
  const [hasFetched, setHasFetched] = useState(false);

  const [startDate, setStartDate] = useState(null);
  const [endDate, setEndDate] = useState(null);
  const [activeRange, setActiveRange] = useState(null);

  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");

  const [storedata, setStoredata] = useState({});
  const firstRun = useRef(true);

  // ── Store info (PDF header) ─────────────────────────────────────────────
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

  const storeName = storedata?.name || storedata?.storeName || "N/A";
  const address = (() => {
    if (!storedata?.address) return "N/A";
    if (typeof storedata.address === "object") {
      const a = storedata.address;
      return [a.street, a.city, a.state, a.postalCode].filter(Boolean).join(", ");
    }
    return String(storedata.address);
  })();
  const contactNo = storedata?.contactNo || storedata?.contactNumber || "N/A";
  const gstin = storedata?.gstNumber || storedata?.gstin || "N/A";

  // ── Fetch ───────────────────────────────────────────────────────────────
  const fetchReport = async () => {
    try {
      setLoading(true);
      const now = new Date();
      const params = new URLSearchParams();

      if (startDate) params.set("startDate", String(startOfDay(startDate).getTime()));
      if (endDate) params.set("endDate", String(endOfDay(endDate).getTime()));
      if (search) params.set("search", search);

      // Today / Month / Year column-er jonno client-er local time
      params.set("todayStart", String(startOfDay(now).getTime()));
      params.set("monthStart", String(new Date(now.getFullYear(), now.getMonth(), 1).getTime()));
      params.set("yearStart", String(fyStartOf(now).getTime()));

      const res = await api.get(`/challan/loading-sheet-report?${params.toString()}`);
      const payload = res?.data?.data ?? res?.data ?? {};
      const list = Array.isArray(payload.rows) ? payload.rows : [];

      setRows(list);
      setSummary(payload.summary || null);
      setHasFetched(true);

      if (!list.length) toast.error("No records found for the selected filters.");
    } catch (e) {
      console.error("Loading sheet report error:", e?.message);
      toast.error("Failed to fetch report data.");
    } finally {
      setLoading(false);
    }
  };

  // prothom bar open hole sob product-er Today / Month / Year dekhabe
  useEffect(() => {
    fetchReport();
    firstRun.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (firstRun.current) return;
    fetchReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startDate, endDate, search]);

  // ── Quick ranges ────────────────────────────────────────────────────────
  const applyToday = () => {
    const t = new Date();
    setActiveRange("today");
    setStartDate(t);
    setEndDate(t);
  };
  const applyYesterday = () => {
    const y = new Date();
    y.setDate(y.getDate() - 1);
    setActiveRange("yesterday");
    setStartDate(y);
    setEndDate(y);
  };
  const applyThisWeek = () => {
    const t = new Date();
    const w = new Date(t);
    w.setDate(w.getDate() - w.getDay());
    setActiveRange("thisWeek");
    setStartDate(w);
    setEndDate(t);
  };
  const applyThisMonth = () => {
    const t = new Date();
    setActiveRange("thisMonth");
    setStartDate(new Date(t.getFullYear(), t.getMonth(), 1));
    setEndDate(t);
  };
  const applyPreviousMonth = () => {
    const t = new Date();
    setActiveRange("prevMonth");
    setStartDate(new Date(t.getFullYear(), t.getMonth() - 1, 1));
    setEndDate(new Date(t.getFullYear(), t.getMonth(), 0));
  };
  const applyThisYear = () => {
    const t = new Date();
    setActiveRange("thisYear");
    setStartDate(fyStartOf(t));
    setEndDate(t);
  };
  const clearAllFilters = () => {
    setActiveRange(null);
    setStartDate(null);
    setEndDate(null);
    setSearchText("");
    setSearch("");
  };

  const submitSearch = (e) => {
    e?.preventDefault?.();
    setSearch(searchText.trim());
  };
  const clearSearch = () => {
    setSearchText("");
    setSearch("");
  };

  const formattedRange = useMemo(
    () =>
      startDate || endDate
        ? `${startDate ? formatDate(startDate) : "All"} - ${endDate ? formatDate(endDate) : "All"}`
        : "All time",
    [startDate, endDate]
  );

  const totals = summary || { products: 0, rangeQty: 0, todayQty: 0, monthQty: 0, yearQty: 0 };
  const hasData = rows.length > 0;

  // ── PDF (browser print → Save as PDF) ──────────────────────────────────
  const buildHTML = () => {
    const bodyRows = rows
      .map(
        (r) => `
        <tr>
          <td>${r.name || "-"}</td>
          <td>${r.unit || "-"}</td>
          <td align="right">${qtyFmt(r.rangeQty)}</td>
          <td align="right">${qtyFmt(r.todayQty)}</td>
          <td align="right">${qtyFmt(r.monthQty)}</td>
          <td align="right">${qtyFmt(r.yearQty)}</td>
          <td align="right">${r.loadings}</td>
        </tr>`
      )
      .join("");

    return `
      <html><head><meta charset="utf-8" /><title>Loading Sheet Report</title>
      <style>
        @page { size: A4 landscape; margin: 20px; }
        body { font-family: -apple-system, Roboto, "Segoe UI", Arial; color: #111; margin: 0; }
        h1 { font-size: 20px; margin: 0 0 4px; }
        .muted { color: #666; margin-bottom: 16px; }
        .summary { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
        .chip { border-radius: 16px; padding: 6px 12px; background: #f2f2f2; font-size: 12px; border: 1px solid #ddd; }
        table { border-collapse: collapse; width: 100%; }
        th, td { border-bottom: 1px solid #eee; padding: 8px 6px; font-size: 11px; }
        th { background: #fafafa; text-align: left; }
        th:nth-child(n+3) { text-align: right; }
        .total td { border: 1px solid #ddd; font-weight: 700; }
        .footer { margin-top: 18px; border-top: 1.5px solid #e5e7eb; padding-top: 10px; font-size: 10px; color: #6b7280; display: flex; justify-content: space-between; }
      </style></head>
      <body>
        <div style="text-align:center;"><strong style="font-size:14px;">${storeName}</strong></div>
        <div style="text-align:center; font-size:10px; color:#444; margin-bottom:8px;">
          ${address} &nbsp;|&nbsp; <b>Ph:</b> ${contactNo} ${gstin !== "N/A" ? `&nbsp;|&nbsp; <b>GSTIN:</b> ${gstin}` : ""}
        </div>
        <h1>Loading Sheet Report</h1>
        <div class="muted">Period : ${formattedRange}</div>
        <div class="summary">
          <div class="chip">Products: ${totals.products}</div>
          <div class="chip">Selected Range: ${qtyFmt(totals.rangeQty)}</div>
          <div class="chip">Today: ${qtyFmt(totals.todayQty)}</div>
          <div class="chip">This Month: ${qtyFmt(totals.monthQty)}</div>
          <div class="chip">This Year: ${qtyFmt(totals.yearQty)}</div>
        </div>
        <table>
          <thead><tr>
            <th>Product</th><th>Unit</th><th>Selected Range</th><th>Today</th><th>This Month</th><th>This Year (FY)</th><th>Loadings</th>
          </tr></thead>
          <tbody>${bodyRows || `<tr><td colspan="7" align="center">No records</td></tr>`}</tbody>
          <tfoot><tr class="total">
            <td colspan="2">TOTAL</td>
            <td align="right">${qtyFmt(totals.rangeQty)}</td>
            <td align="right">${qtyFmt(totals.todayQty)}</td>
            <td align="right">${qtyFmt(totals.monthQty)}</td>
            <td align="right">${qtyFmt(totals.yearQty)}</td>
            <td></td>
          </tr></tfoot>
        </table>
        <div class="footer">
          <span>AMDAANI — Smart Business Management</span>
          <span>Generated: ${new Date().toLocaleString("en-IN")}</span>
        </div>
      </body></html>`;
  };

  const exportPDF = () => {
    if (!hasData) {
      toast.error("Generate a report first.");
      return;
    }
    const w = window.open("", "_blank");
    if (!w) {
      toast.error("Popup blocked — please allow popups to export PDF.");
      return;
    }
    w.document.open();
    w.document.write(buildHTML());
    w.document.close();
    setTimeout(() => w.print(), 400);
  };

  // ── Excel ──────────────────────────────────────────────────────────────
  const exportExcel = () => {
    if (!hasData) {
      toast.error("No records to export.");
      return;
    }
    try {
      const data = rows.map((r) => ({
        Product: r.name || "-",
        Unit: r.unit || "-",
        "Selected Range": Number(r.rangeQty || 0),
        Today: Number(r.todayQty || 0),
        "This Month": Number(r.monthQty || 0),
        "This Year (FY)": Number(r.yearQty || 0),
        Loadings: Number(r.loadings || 0),
      }));
      data.push({
        Product: "TOTAL",
        Unit: "",
        "Selected Range": totals.rangeQty,
        Today: totals.todayQty,
        "This Month": totals.monthQty,
        "This Year (FY)": totals.yearQty,
        Loadings: "",
      });

      const ws = XLSX.utils.json_to_sheet(data);
      ws["!cols"] = Object.keys(data[0]).map((key) => ({ wch: Math.max(14, key.length + 2) }));
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Loading Sheet Report");
      const wbout = XLSX.write(wb, { type: "array", bookType: "xlsx" });

      const blob = new Blob([wbout], { type: "application/octet-stream" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Loading_Sheet_Report_${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success("Excel file downloaded.");
    } catch (e) {
      console.error("Excel export error:", e?.message);
      toast.error("Could not generate Excel file.");
    }
  };

  const emptyMessage = hasFetched
    ? "No loading records found for the selected filters."
    : "Loading...";

  return (
    <div className="h-full flex flex-col overflow-hidden bg-slate-50/40">
      <div className="px-4 md:px-6 pt-4 pb-3 shrink-0">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.history.back()}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <h1 className="text-lg font-bold text-slate-900">Loading Sheet Report</h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={exportPDF}
              disabled={!hasData || loading}
              className="h-9 px-3 rounded-lg border border-slate-200 text-red-600 hover:bg-red-50 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 text-sm font-medium"
            >
              <FileText className="w-4 h-4" />PDF
            </button>
            <button
              onClick={exportExcel}
              disabled={!hasData || loading}
              className="h-9 px-3 rounded-lg border border-slate-200 text-emerald-600 hover:bg-emerald-50 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 text-sm font-medium"
            >
              <FileSpreadsheet className="w-4 h-4" />Excel
            </button>
          </div>
        </div>

        {/* Filter toolbar */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-3 flex items-center gap-2 flex-wrap">
          {/* Search */}
          <form onSubmit={submitSearch} className="relative shrink-0">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
            <input
              type="text"
              placeholder="Search product"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              className="h-9 w-[210px] pl-8 pr-8 rounded-lg border border-slate-200 text-[13px] text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
            />
            {searchText && (
              <button
                type="button"
                onClick={clearSearch}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </form>

          <div className="h-6 w-px bg-slate-200 shrink-0" />

          {/* Date range */}
          <div className="flex items-center gap-1.5 shrink-0">
            <div className="relative">
              <Calendar className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
              <input
                type="date"
                value={toInputDate(startDate)}
                max={toInputDate(new Date())}
                onChange={(e) => {
                  setActiveRange(null);
                  setStartDate(parseInputDate(e.target.value));
                }}
                className="h-9 w-[150px] pl-8 pr-2 rounded-lg border border-slate-200 text-[13px] text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              />
            </div>
            <span className="text-slate-300 text-xs">–</span>
            <div className="relative">
              <Calendar className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
              <input
                type="date"
                value={toInputDate(endDate)}
                max={toInputDate(new Date())}
                onChange={(e) => {
                  setActiveRange(null);
                  setEndDate(parseInputDate(e.target.value));
                }}
                className="h-9 w-[150px] pl-8 pr-2 rounded-lg border border-slate-200 text-[13px] text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              />
            </div>
          </div>

          {/* Quick ranges */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {[
              { value: "today", label: "Today", fn: applyToday },
              { value: "yesterday", label: "Yesterday", fn: applyYesterday },
              { value: "thisWeek", label: "This Week", fn: applyThisWeek },
              { value: "thisMonth", label: "This Month", fn: applyThisMonth },
              { value: "prevMonth", label: "Prev Month", fn: applyPreviousMonth },
              { value: "thisYear", label: "This Year", fn: applyThisYear },
            ].map((opt) => (
              <button
                key={opt.value}
                onClick={opt.fn}
                disabled={loading}
                className={`h-9 px-3 rounded-lg text-[12.5px] font-semibold transition-colors disabled:opacity-50 ${
                  activeRange === opt.value
                    ? "bg-blue-50 text-blue-600 border border-blue-200"
                    : "text-slate-500 border border-slate-200 hover:bg-slate-50"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            onClick={clearAllFilters}
            disabled={loading}
            title="Clear filters"
            className="h-9 w-9 shrink-0 rounded-lg border border-slate-200 flex items-center justify-center text-slate-500 hover:bg-slate-50 disabled:opacity-40"
          >
            <CalendarX2 className="w-4 h-4" />
          </button>

          <button
            onClick={fetchReport}
            disabled={loading}
            className="h-9 px-4 ml-auto shrink-0 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white text-[13px] font-semibold flex items-center gap-2 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            {loading ? "Loading..." : "Generate"}
          </button>
        </div>
      </div>

      {/* ---------------- CONTENT ---------------- */}
      <div className="flex-1 overflow-y-auto px-4 md:px-6 pb-4">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-400">
            <RefreshCw className="w-6 h-6 animate-spin mb-2" />
            <span className="text-sm">Loading...</span>
          </div>
        ) : !hasData ? (
          <div className="flex items-center justify-center py-20 text-slate-400 text-sm text-center">
            {emptyMessage}
          </div>
        ) : (
          <>
            {/* Summary */}
            <div className="bg-white border border-slate-200/80 rounded-2xl px-5 py-3.5 mb-4">
              <div className="text-xs text-slate-400 mb-2">{formattedRange}</div>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                <SummaryStat label="Products" value={String(totals.products)} />
                <SummaryStat label="Selected Range" value={qtyFmt(totals.rangeQty)} accent="text-blue-600" bold />
                <SummaryStat label="Today" value={qtyFmt(totals.todayQty)} />
                <SummaryStat label="This Month" value={qtyFmt(totals.monthQty)} />
                <SummaryStat label="This Year (FY)" value={qtyFmt(totals.yearQty)} />
              </div>
            </div>

            {/* Table */}
            <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden mb-4">
              <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-800">Product Wise Loading</h2>
                <span className="text-xs text-slate-400">{totals.products} products</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
                      <th className="text-left font-semibold px-4 py-3">Product</th>
                      <th className="text-left font-semibold px-4 py-3">Unit</th>
                      <th className="text-right font-semibold px-4 py-3">Selected Range</th>
                      <th className="text-right font-semibold px-4 py-3">Today</th>
                      <th className="text-right font-semibold px-4 py-3">This Month</th>
                      <th className="text-right font-semibold px-4 py-3">This Year (FY)</th>
                      <th className="text-right font-semibold px-4 py-3">Loadings</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((r, idx) => (
                      <tr key={r.key || idx} className="hover:bg-slate-50 transition-colors">
                        <td className="px-4 py-3 font-semibold text-slate-800">{r.name || "-"}</td>
                        <td className="px-4 py-3 text-slate-500">{r.unit || "-"}</td>
                        <td className="px-4 py-3 text-right font-semibold text-blue-600">{qtyFmt(r.rangeQty)}</td>
                        <td className="px-4 py-3 text-right text-slate-600">{qtyFmt(r.todayQty)}</td>
                        <td className="px-4 py-3 text-right text-slate-600">{qtyFmt(r.monthQty)}</td>
                        <td className="px-4 py-3 text-right text-slate-600">{qtyFmt(r.yearQty)}</td>
                        <td className="px-4 py-3 text-right text-slate-500">{r.loadings}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-50 font-semibold text-slate-800">
                      <td colSpan={2} className="px-4 py-3 text-right">TOTAL</td>
                      <td className="px-4 py-3 text-right">{qtyFmt(totals.rangeQty)}</td>
                      <td className="px-4 py-3 text-right">{qtyFmt(totals.todayQty)}</td>
                      <td className="px-4 py-3 text-right">{qtyFmt(totals.monthQty)}</td>
                      <td className="px-4 py-3 text-right">{qtyFmt(totals.yearQty)}</td>
                      <td className="px-4 py-3"></td>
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
    <div>
      <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide mb-1">{label}</div>
      <div className={`${bold ? "text-lg" : "text-base"} font-bold ${accent || "text-slate-800"} truncate`}>
        {value}
      </div>
    </div>
  );
}