"use client";

import React, { useState, useMemo, useCallback, useEffect } from "react";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import {
  Calendar,
  CalendarX2,
  FileText,
  FileSpreadsheet,
  RefreshCw,
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  Phone,
  Search,
  Ban,
  X,
} from "lucide-react";
import api from "../../utils/api";

const CONFIG = {
  sales: {
    title: "Cancelled Sales Report",
    subtitle: "All cancelled invoices with customer details",
    endpoint: "/invoice/cancelled-report",
    partyLabel: "Customer",
    refLabel: "Invoice No",
    fileName: "Cancelled_Sales",
  },
  purchase: {
    title: "Cancelled Purchase Report",
    subtitle: "All cancelled purchases with vendor details",
    endpoint: "/purchase/cancelled-report",
    partyLabel: "Vendor",
    refLabel: "Purchase Invoice No",
    fileName: "Cancelled_Purchase",
  },
};

// ── helpers ──────────────────────────────────────────────────────────
const num = (v) => Number(v || 0);
const safe = (v) => (v === undefined || v === null || v === "" ? "-" : String(v));
const currency = (v) =>
  `₹${num(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "-";
const fmtDateTime = (d) =>
  d ? new Date(d).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "-";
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

const STATUS_STYLE = {
  paid: "bg-emerald-50 text-emerald-700 border-emerald-200",
  partial: "bg-orange-50 text-orange-700 border-orange-200",
  unpaid: "bg-red-50 text-red-700 border-red-200",
};

const TONES = {
  neutral: { box: "bg-slate-50 border-slate-100", label: "text-slate-400", value: "text-slate-800" },
  red: { box: "bg-red-50 border-red-100", label: "text-red-400", value: "text-red-600" },
  blue: { box: "bg-blue-50 border-blue-100", label: "text-blue-400", value: "text-blue-600" },
  orange: { box: "bg-orange-50 border-orange-100", label: "text-orange-400", value: "text-orange-600" },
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

export default function CancelledReportPage({ type = "sales" }) {
  const cfg = CONFIG[type] || CONFIG.sales;

  const today = new Date();
  const [startDate, setStartDate] = useState(new Date(today.getFullYear(), today.getMonth(), 1));
  const [endDate, setEndDate] = useState(today);
  const [activeQuick, setActiveQuick] = useState("thisMonth");

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [expanded, setExpanded] = useState({});

  // ── fetch ────────────────────────────────────────────────────────────
  const fetchReport = useCallback(async () => {
    if (!startDate || !endDate) return;
    try {
      setLoading(true);
      const s = new Date(startDate);
      s.setHours(0, 0, 0, 0);
      const e = new Date(endDate);
      e.setHours(23, 59, 59, 999);

      const res = await api.get(cfg.endpoint, {
        params: { startDate: s.getTime(), endDate: e.getTime() },
      });
      const data = res?.data?.data ?? res?.data ?? [];
      setRows(Array.isArray(data) ? data : []);
      setExpanded({});
    } catch (err) {
      console.error("Cancelled report error:", err?.message);
      toast.error("Failed to fetch report.");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [cfg.endpoint, startDate, endDate]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  // ── quick ranges ─────────────────────────────────────────────────────
  const quickRanges = [
    {
      key: "today",
      label: "Today",
      fn: () => {
        const t = new Date();
        setStartDate(t);
        setEndDate(t);
      },
    },
    {
      key: "thisWeek",
      label: "This Week",
      fn: () => {
        const t = new Date();
        const w = new Date(t);
        w.setDate(w.getDate() - w.getDay());
        setStartDate(w);
        setEndDate(t);
      },
    },
    {
      key: "thisMonth",
      label: "This Month",
      fn: () => {
        const t = new Date();
        setStartDate(new Date(t.getFullYear(), t.getMonth(), 1));
        setEndDate(t);
      },
    },
    {
      key: "prevMonth",
      label: "Prev Month",
      fn: () => {
        const t = new Date();
        setStartDate(new Date(t.getFullYear(), t.getMonth() - 1, 1));
        setEndDate(new Date(t.getFullYear(), t.getMonth(), 0));
      },
    },
    {
      key: "thisYear",
      label: "This Year",
      fn: () => {
        const t = new Date();
        const fy =
          t.getMonth() + 1 >= 4 ? new Date(t.getFullYear(), 3, 1) : new Date(t.getFullYear() - 1, 3, 1);
        setStartDate(fy);
        setEndDate(t);
      },
    },
  ];

  const applyQuick = (q) => {
    setActiveQuick(q.key);
    q.fn();
  };

  const clearAll = () => {
    setSearchTerm("");
    applyQuick(quickRanges.find((q) => q.key === "thisMonth"));
  };

  // ── search (client-side, date range-er data-r upor) ──────────────────
  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.refNumber?.toLowerCase().includes(q) ||
        r.partyName?.toLowerCase().includes(q) ||
        r.partyMobile?.toLowerCase().includes(q),
    );
  }, [rows, searchTerm]);

  const totals = useMemo(
    () =>
      filteredRows.reduce(
        (a, r) => ({
          count: a.count + 1,
          amount: a.amount + num(r.grandTotal),
          paid: a.paid + num(r.amountPaid),
          due: a.due + num(r.amountDue),
        }),
        { count: 0, amount: 0, paid: 0, due: 0 },
      ),
    [filteredRows],
  );

  const toggleRow = (id) => setExpanded((p) => ({ ...p, [id]: !p[id] }));
  const hasData = filteredRows.length > 0;
  const rangeText = `${fmtDate(startDate)} – ${fmtDate(endDate)}`;

  // ── Excel ────────────────────────────────────────────────────────────
  const exportExcel = () => {
    if (!hasData) return toast.error("No data to export.");
    try {
      const wb = XLSX.utils.book_new();

      const summary = filteredRows.map((r) => ({
        [cfg.refLabel]: safe(r.refNumber),
        Date: fmtDate(r.date),
        "Cancelled On": fmtDateTime(r.cancelledAt),
        [cfg.partyLabel]: safe(r.partyName),
        Mobile: safe(r.partyMobile),
        GSTIN: safe(r.partyGst),
        "Created By": safe(r.createdBy),
        "Payment Status": safe(r.paymentStatus),
        "Grand Total": num(r.grandTotal),
        Paid: num(r.amountPaid),
        Due: num(r.amountDue),
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summary), "Cancelled");

      const items = [];
      filteredRows.forEach((r) =>
        (r.items || []).forEach((it) =>
          items.push({
            [cfg.refLabel]: safe(r.refNumber),
            [cfg.partyLabel]: safe(r.partyName),
            Item: safe(it.name),
            Qty: num(it.quantity),
            Rate: num(it.rate),
            "GST %": num(it.gstRate),
            Total: num(it.total),
          }),
        ),
      );
      if (items.length) XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(items), "Items");

      XLSX.writeFile(wb, `${cfg.fileName}_${new Date().toISOString().slice(0, 10)}.xlsx`);
      toast.success("Excel file downloaded.");
    } catch (err) {
      console.error(err);
      toast.error("Could not generate Excel file.");
    }
  };

  // ── PDF (print) ──────────────────────────────────────────────────────
  const exportPDF = () => {
    if (!hasData) return toast.error("No data to export.");
    const td = "padding:6px 8px;font-size:11px;border-bottom:1px solid #eee;";
    const body = filteredRows
      .map(
        (r, i) => `<tr>
          <td style="${td}">${i + 1}</td>
          <td style="${td}">#${safe(r.refNumber)}</td>
          <td style="${td}">${safe(r.partyName)}<br/><small>${safe(r.partyMobile)}</small></td>
          <td style="${td}">${fmtDate(r.date)}</td>
          <td style="${td}">${fmtDateTime(r.cancelledAt)}</td>
          <td style="${td}text-align:right;">${currency(r.grandTotal)}</td>
          <td style="${td}text-align:right;">${currency(r.amountPaid)}</td>
        </tr>`,
      )
      .join("");

    const w = window.open("", "_blank");
    if (!w) return toast.error("Popup blocked — please allow popups to export PDF.");
    w.document.open();
    w.document.write(`<html><head><meta charset="utf-8"/>
      <style>@page{size:A4 landscape;margin:16px}body{font-family:Arial;padding:12px;color:#111}</style></head><body>
      <h2 style="margin:0">${cfg.title}</h2>
      <p style="color:#666;margin:2px 0 12px">Period: ${rangeText} | Total: ${totals.count} | Amount: ${currency(totals.amount)}</p>
      <table style="width:100%;border-collapse:collapse">
        <thead><tr style="background:#f5f5f5;font-size:11px;text-align:left">
          <th style="padding:6px 8px">#</th><th style="padding:6px 8px">${cfg.refLabel}</th>
          <th style="padding:6px 8px">${cfg.partyLabel}</th><th style="padding:6px 8px">Date</th>
          <th style="padding:6px 8px">Cancelled On</th>
          <th style="padding:6px 8px;text-align:right">Amount</th><th style="padding:6px 8px;text-align:right">Paid</th>
        </tr></thead><tbody>${body}</tbody></table></body></html>`);
    w.document.close();
    setTimeout(() => w.print(), 400);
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
              <h1 className="text-xl lg:text-2xl font-bold leading-tight text-slate-900">{cfg.title}</h1>
              <p className="text-sm text-slate-500 hidden sm:block">{cfg.subtitle}</p>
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

        {/* FILTER TOOLBAR */}
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-3 flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 shrink-0">
            {[
              { v: startDate, set: setStartDate },
              { v: endDate, set: setEndDate },
            ].map((f, i) => (
              <React.Fragment key={i}>
                {i === 1 && <span className="text-slate-300 text-xs">–</span>}
                <div className="relative">
                  <Calendar className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
                  <input
                    type="date"
                    value={toInputDate(f.v)}
                    max={toInputDate(new Date())}
                    onChange={(e) => {
                      setActiveQuick(null);
                      f.set(fromInputDate(e.target.value));
                    }}
                    className="h-9 w-[150px] pl-8 pr-2 rounded-lg border border-slate-200 text-[13px] text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                  />
                </div>
              </React.Fragment>
            ))}
          </div>

          <div className="h-6 w-px bg-slate-200 shrink-0" />

          <div className="flex items-center gap-1.5 flex-wrap">
            {quickRanges.map((q) => (
              <button
                key={q.key}
                onClick={() => applyQuick(q)}
                disabled={loading}
                className={`h-9 px-3 rounded-lg text-[12.5px] font-semibold transition-colors ${
                  activeQuick === q.key
                    ? "bg-blue-50 text-blue-600 border border-blue-200"
                    : "text-slate-500 border border-slate-200 hover:bg-slate-50"
                }`}
              >
                {q.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              placeholder={`Search ${cfg.partyLabel.toLowerCase()}, phone or invoice number…`}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-9 w-full pl-9 pr-8 rounded-lg border border-slate-200 text-[13px] focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
            />
            {searchTerm && (
              <X
                onClick={() => setSearchTerm("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 cursor-pointer text-gray-400"
              />
            )}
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
            className="h-9 px-4 shrink-0 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-[13px] font-semibold flex items-center gap-2 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            {loading ? "Loading..." : "Refresh"}
          </button>
        </div>
      </div>

      {/* CONTENT */}
      <div className="flex-1 overflow-y-auto px-4 md:px-6 pb-6">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-400">
            <RefreshCw className="w-6 h-6 animate-spin mb-2" />
            <span className="text-sm">Loading...</span>
          </div>
        ) : !hasData ? (
          <div className="flex flex-col items-center justify-center py-20 text-center px-6 bg-white rounded-2xl border border-slate-200 shadow-sm">
            <Ban className="w-12 h-12 text-slate-200 mb-3" />
            <p className="text-sm font-semibold text-slate-600">No Cancelled Records</p>
            <p className="text-xs text-slate-400 mt-1">
              {searchTerm ? `Nothing matches "${searchTerm}".` : "No cancellations found in this date range."}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {/* SUMMARY */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 lg:p-5">
              <div className="flex items-center gap-1.5 text-xs text-slate-400 mb-3">
                <Calendar className="w-3.5 h-3.5" />
                {rangeText}
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <StatCard label="Cancelled" value={String(totals.count)} tone="red" />
                <StatCard label="Total Amount" value={currency(totals.amount)} />
                <StatCard label="Paid (before cancel)" value={currency(totals.paid)} tone="blue" />
                <StatCard label="Due (before cancel)" value={currency(totals.due)} tone="orange" />
              </div>
            </div>

            {/* TABLE */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 bg-slate-50">
                <h2 className="text-base font-semibold text-slate-700">Cancelled Records</h2>
                <span className="text-xs font-medium text-slate-500 bg-white border border-slate-200 rounded-full px-2.5 py-1">
                  {filteredRows.length} total
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide border-b border-slate-200">
                      <th className="text-left font-semibold px-4 py-2.5 w-10">#</th>
                      <th className="text-left font-semibold px-4 py-2.5">{cfg.refLabel}</th>
                      <th className="text-left font-semibold px-4 py-2.5">{cfg.partyLabel}</th>
                      <th className="text-left font-semibold px-4 py-2.5">Date</th>
                      <th className="text-left font-semibold px-4 py-2.5">Cancelled On</th>
                      <th className="text-left font-semibold px-4 py-2.5">Created By</th>
                      <th className="text-left font-semibold px-4 py-2.5">Status</th>
                      <th className="text-right font-semibold px-4 py-2.5">Amount</th>
                      <th className="w-10" />
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRows.map((r, idx) => {
                      const isOpen = !!expanded[r._id];
                      return (
                        <React.Fragment key={r._id}>
                          <tr
                            onClick={() => toggleRow(r._id)}
                            className={`border-b border-slate-100 cursor-pointer hover:bg-blue-50/50 transition-colors ${
                              idx % 2 === 1 ? "bg-slate-50/40" : "bg-white"
                            }`}
                          >
                            <td className="px-4 py-3 text-slate-400">{idx + 1}</td>
                            <td className="px-4 py-3 font-semibold text-slate-800 whitespace-nowrap">
                              #{safe(r.refNumber)}
                            </td>
                            <td className="px-4 py-3">
                              <p className="font-medium text-slate-800 capitalize">{safe(r.partyName)}</p>
                              {r.partyMobile && (
                                <p className="flex items-center gap-1 text-xs text-slate-400">
                                  <Phone className="w-3 h-3" />
                                  {r.partyMobile}
                                </p>
                              )}
                            </td>
                            <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{fmtDate(r.date)}</td>
                            <td className="px-4 py-3 text-red-500 whitespace-nowrap">{fmtDateTime(r.cancelledAt)}</td>
                            <td className="px-4 py-3 text-slate-500 capitalize">{safe(r.createdBy)}</td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full border uppercase ${
                                  STATUS_STYLE[r.paymentStatus] || "bg-slate-50 text-slate-600 border-slate-200"
                                }`}
                              >
                                {safe(r.paymentStatus)}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right font-bold text-slate-700 whitespace-nowrap line-through decoration-red-300">
                              {currency(r.grandTotal)}
                            </td>
                            <td className="px-3 py-3 text-slate-400">
                              {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                            </td>
                          </tr>

                          {isOpen && (
                            <tr className="border-b border-slate-100">
                              <td colSpan={9} className="p-0 bg-slate-50/70">
                                <div className="px-4 py-3 space-y-2">
                                  <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-slate-500">
                                    <span>GSTIN: <b className="text-slate-700">{safe(r.partyGst)}</b></span>
                                    <span>Payment Method: <b className="text-slate-700 capitalize">{safe(r.paymentMethod)}</b></span>
                                    <span>Paid: <b className="text-blue-600">{currency(r.amountPaid)}</b></span>
                                    <span>Due: <b className="text-red-600">{currency(r.amountDue)}</b></span>
                                  </div>
                                  <div className="rounded-xl border border-slate-200 bg-white overflow-hidden overflow-x-auto">
                                    <table className="w-full text-sm">
                                      <thead>
                                        <tr className="bg-slate-50 text-slate-500 text-[11px] uppercase tracking-wide border-b border-slate-200">
                                          <th className="text-left font-semibold px-4 py-2">Item</th>
                                          <th className="text-right font-semibold px-4 py-2">Qty</th>
                                          <th className="text-right font-semibold px-4 py-2">Rate</th>
                                          <th className="text-right font-semibold px-4 py-2">GST %</th>
                                          <th className="text-right font-semibold px-4 py-2">Total</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-100">
                                        {(r.items || []).map((it, i) => (
                                          <tr key={i}>
                                            <td className="px-4 py-2 text-slate-700">{safe(it.name)}</td>
                                            <td className="px-4 py-2 text-right text-slate-600">{num(it.quantity)}</td>
                                            <td className="px-4 py-2 text-right text-slate-600">{currency(it.rate)}</td>
                                            <td className="px-4 py-2 text-right text-slate-600">{num(it.gstRate)}%</td>
                                            <td className="px-4 py-2 text-right font-semibold text-slate-700">
                                              {currency(it.total)}
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-100 border-t-2 border-slate-200 text-sm font-bold text-slate-800">
                      <td className="px-4 py-3" colSpan={7}>Grand Total</td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">{currency(totals.amount)}</td>
                      <td />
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