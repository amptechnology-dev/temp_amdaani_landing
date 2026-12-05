"use client";

import React, { useState, useMemo, useCallback, useEffect } from "react";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import {
  Search,
  X,
  CalendarX2,
  RefreshCw,
  ChevronLeft,
  ChevronDown,
  FileText,
  FileSpreadsheet,
  Layers,
} from "lucide-react";
import api from "../../utils/api";
import { formatDate } from "../../utils/batch";

const safe = (v) =>
  v === undefined || v === null || v === "" ? "-" : String(v);
const num = (v) => parseFloat(Number(v || 0).toFixed(2));
const fmt = (v) =>
  num(v).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const STOCK_FILTERS = [
  { key: "instock", label: "In Stock" },
  { key: "zero", label: "Out of Stock" },
  { key: "all", label: "All Batches" },
];

const EXPIRY_FILTERS = [
  { key: "all", label: "All Expiry" },
  { key: "expired", label: "Expired" },
  { key: "expiring", label: "Expiring (30 days)" },
  { key: "valid", label: "Not Expired" },
  { key: "none", label: "No Expiry Date" },
];

const SEVERITY = {
  expired: { label: "Expired", cls: "bg-red-50 text-red-600 border-red-200" },
  critical: {
    label: "≤ 7 days",
    cls: "bg-orange-50 text-orange-600 border-orange-200",
  },
  warning: {
    label: "Expiring",
    cls: "bg-amber-50 text-amber-700 border-amber-200",
  },
  ok: { label: "OK", cls: "bg-emerald-50 text-emerald-600 border-emerald-200" },
  none: {
    label: "No expiry",
    cls: "bg-slate-50 text-slate-500 border-slate-200",
  },
};

const daysText = (d) => {
  if (d === null || d === undefined) return "";
  if (d < 0) return `${Math.abs(d)} days ago`;
  if (d === 0) return "Today";
  return `${d} days left`;
};

export default function BatchStockReportPage() {
  const [products, setProducts] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [stock, setStock] = useState("instock");
  const [expiry, setExpiry] = useState("all");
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

  const storeName = storedata?.name || storedata?.storeName || "Store";
  const address = (() => {
    if (!storedata?.address) return "";
    if (typeof storedata.address === "object") {
      const a = storedata.address;
      return [a.street, a.city, a.state, a.postalCode]
        .filter(Boolean)
        .join(", ");
    }
    return String(storedata.address);
  })();
  const gstin = storedata?.gstNumber || storedata?.gstin || "";

  const fetchReport = useCallback(async () => {
    try {
      setLoading(true);
      const params = { stock, expiry, days: 30 };
      if (search.trim()) params.search = search.trim();
      const res = await api.get("/batch/stock-report", { params });
      const d = res?.data ?? {};
      setProducts(Array.isArray(d.products) ? d.products : []);
      setSummary(d.summary || null);
    } catch (e) {
      console.error("Batch stock report error:", e?.message);
      toast.error("Failed to fetch batch wise stock report.");
      setProducts([]);
      setSummary(null);
    } finally {
      setLoading(false);
    }
  }, [stock, expiry, search]);

  // filter বদলালে auto fetch (search debounced)
  useEffect(() => {
    const t = setTimeout(fetchReport, 300);
    return () => clearTimeout(t);
  }, [fetchReport]);

  const clearAll = () => {
    setSearch("");
    setStock("instock");
    setExpiry("all");
  };

  const hasData = products.length > 0;

  const periodLabel = useMemo(() => {
    const s = STOCK_FILTERS.find((f) => f.key === stock)?.label;
    const e = EXPIRY_FILTERS.find((f) => f.key === expiry)?.label;
    return `${s} · ${e}`;
  }, [stock, expiry]);

  // ── PDF ──
  const exportPDF = () => {
    if (!hasData) return toast.error("No data to export.");

    const td = "padding:6px;border-bottom:1px solid #eee;font-size:10px;";
    const body = products
      .map((p, i) => {
        const head = `<tr style="background:#f0f4ff;">
          <td style="${td}font-weight:bold;">${i + 1}</td>
          <td style="${td}font-weight:bold;" colspan="5">${safe(p.productName)}${p.barcode ? ` (${p.barcode})` : ""} · ${safe(p.unit)}</td>
          <td style="${td}"></td>
          <td style="${td}text-align:right;font-weight:bold;">${num(p.totalQty)}</td>
          <td style="${td}text-align:right;font-weight:bold;">${fmt(p.totalValue)}</td></tr>`;
        const rows = p.batches
          .map(
            (b) => `<tr>
          <td style="${td}"></td>
          <td style="${td}">${safe(b.barcode)}</td>
          <td style="${td}">${formatDate(b.mfgDate)}</td>
          <td style="${td}">${formatDate(b.expiryDate)}</td>
          <td style="${td}">${SEVERITY[b.severity]?.label || "-"}${b.daysLeft !== null ? ` (${daysText(b.daysLeft)})` : ""}</td>
          <td style="${td}">${formatDate(b.createdAt)}</td>
          <td style="${td}text-align:right;">${fmt(b.purchaseRate)}</td>
          <td style="${td}text-align:right;">${num(b.quantity)}</td>
          <td style="${td}text-align:right;">${fmt(b.stockValue)}</td></tr>`,
          )
          .join("");
        const unb =
          p.unbatchedQty > 0
            ? `<tr><td style="${td}"></td><td style="${td}color:#b45309;" colspan="6">Not in any batch</td><td style="${td}text-align:right;color:#b45309;">${num(p.unbatchedQty)}</td><td style="${td}"></td></tr>`
            : "";
        return head + rows + unb;
      })
      .join("");

    const th = "padding:6px;border-bottom:1px solid #ddd;font-size:11px;";
    const html = `<html><head><meta charset="utf-8"/><style>
      @page{size:A4 landscape;margin:20px} body{font-family:Roboto,Arial;margin:0;padding:16px;color:#111;font-size:11px}
      table{width:100%;border-collapse:collapse}</style></head><body>
      <h2 style="text-align:center;margin:0">${storeName}</h2>
      ${address ? `<p style="text-align:center;margin:2px">${address}</p>` : ""}
      ${gstin ? `<p style="text-align:center;margin:2px">GSTIN: ${gstin}</p>` : ""}
      <h3>Batch Wise Stock Report — ${periodLabel}</h3>
      <p>Items: ${summary?.totalProducts || 0} | Batches: ${summary?.totalBatches || 0} | Total Qty: ${fmt(summary?.totalQty)} | Stock Value: ${fmt(summary?.totalValue)}</p>
      <table><thead><tr style="background:#f5f5f5;">
        <th style="${th}text-align:left;">#</th><th style="${th}text-align:left;">Barcode</th>
        <th style="${th}text-align:left;">Mfg</th><th style="${th}text-align:left;">Expiry</th>
        <th style="${th}text-align:left;">Status</th><th style="${th}text-align:left;">Added On</th>
        <th style="${th}text-align:right;">Cost/Unit</th><th style="${th}text-align:right;">Qty</th>
        <th style="${th}text-align:right;">Stock Value</th></tr></thead>
      <tbody>${body}
        <tr><td colspan="7" style="padding:6px;text-align:right;font-weight:bold;border-top:2px solid #333;">TOTAL</td>
        <td style="padding:6px;text-align:right;font-weight:bold;border-top:2px solid #333;">${fmt(summary?.totalQty)}</td>
        <td style="padding:6px;text-align:right;font-weight:bold;border-top:2px solid #333;">${fmt(summary?.totalValue)}</td></tr>
      </tbody></table>
      <p style="color:#888;font-size:9px">AMDAANI — Generated ${new Date().toLocaleString("en-IN")}</p>
      </body></html>`;

    const w = window.open("", "_blank");
    if (!w) return toast.error("Popup blocked — please allow popups to export PDF.");
    w.document.open();
    w.document.write(html);
    w.document.close();
    setTimeout(() => w.print(), 400);
  };

  // ── Excel (প্রতি batch-এ একটা row) ──
  const exportExcel = () => {
    if (!hasData) return toast.error("No data to export.");
    try {
      const data = [];
      products.forEach((p) => {
        p.batches.forEach((b) => {
          data.push({
            Item: p.productName,
            Unit: p.unit || "-",
            "Item Barcode": p.barcode || "-",
            "Batch Barcode": b.barcode || "-",
            "Mfg Date": formatDate(b.mfgDate),
            "Expiry Date": formatDate(b.expiryDate),
            "Days Left": b.daysLeft ?? "-",
            Status: SEVERITY[b.severity]?.label,
            "Added On": formatDate(b.createdAt),
            "Cost / Unit": b.purchaseRate,
            Qty: b.quantity,
            "Stock Value": b.stockValue,
          });
        });
        if (p.unbatchedQty > 0) {
          data.push({
            Item: p.productName,
            Unit: p.unit || "-",
            "Item Barcode": p.barcode || "-",
            "Batch Barcode": "Not in any batch",
            "Mfg Date": "-",
            "Expiry Date": "-",
            "Days Left": "-",
            Status: "-",
            "Added On": "-",
            "Cost / Unit": "",
            Qty: p.unbatchedQty,
            "Stock Value": "",
          });
        }
      });
      data.push({
        Item: `TOTAL (${summary?.totalProducts || 0} items, ${summary?.totalBatches || 0} batches)`,
        Qty: summary?.totalQty,
        "Stock Value": summary?.totalValue,
      });

      const ws = XLSX.utils.json_to_sheet(data);
      ws["!cols"] = Object.keys(data[0]).map((k) => ({
        wch: Math.max(14, k.length + 2),
      }));
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Batch Stock");
      const out = XLSX.write(wb, { type: "array", bookType: "xlsx" });
      const url = URL.createObjectURL(
        new Blob([out], { type: "application/octet-stream" }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = `Batch_Stock_Report_${new Date().toISOString().slice(0, 10)}.xlsx`;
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

  return (
    <div className="h-full flex flex-col overflow-hidden bg-slate-50/40">
      <div className="px-4 md:px-6 pt-4 pb-3 shrink-0">
        {/* TOP BAR */}
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.history.back()}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-lg font-bold text-slate-900">
                Batch Wise Stock Report
              </h1>
              <p className="text-xs text-slate-400 hidden sm:block">
                Item-wise batches with quantity, expiry and stock value
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={exportPDF}
              disabled={!hasData || loading}
              className="h-9 px-3 rounded-lg border border-slate-200 text-red-600 hover:bg-red-50 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 text-sm font-medium"
            >
              <FileText className="w-4 h-4" />
              PDF
            </button>
            <button
              onClick={exportExcel}
              disabled={!hasData || loading}
              className="h-9 px-3 rounded-lg border border-slate-200 text-emerald-600 hover:bg-emerald-50 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 text-sm font-medium"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Excel
            </button>
          </div>
        </div>

        {/* FILTER TOOLBAR */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-3 flex items-center gap-2 flex-wrap">
          <div className="relative min-w-[220px] flex-1 max-w-xs">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Product or barcode…"
              className="w-full h-9 pl-8 pr-8 rounded-lg border border-slate-200 text-[13px] focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
            />
            {search && (
              <button
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="relative shrink-0">
            <select
              value={stock}
              onChange={(e) => setStock(e.target.value)}
              className="h-9 pl-3 pr-8 rounded-lg border border-slate-200 text-[12.5px] font-medium text-slate-700 bg-white appearance-none focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            >
              {STOCK_FILTERS.map((f) => (
                <option key={f.key} value={f.key}>
                  {f.label}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
          </div>

          <div className="relative shrink-0">
            <select
              value={expiry}
              onChange={(e) => setExpiry(e.target.value)}
              className={`h-9 pl-3 pr-8 rounded-lg border text-[12.5px] font-medium bg-white appearance-none focus:outline-none focus:ring-2 focus:ring-blue-500/30 ${
                expiry !== "all"
                  ? "border-blue-200 text-blue-700 bg-blue-50"
                  : "border-slate-200 text-slate-700"
              }`}
            >
              {EXPIRY_FILTERS.map((f) => (
                <option key={f.key} value={f.key}>
                  {f.label}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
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
            className="h-9 px-4 ml-auto shrink-0 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-[13px] font-semibold flex items-center gap-2 transition-colors"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
            />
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
          <div className="flex flex-col items-center justify-center py-20 text-center px-6 bg-white rounded-2xl border border-slate-200/80">
            <Layers className="w-12 h-12 text-slate-200 mb-3" />
            <p className="text-sm font-semibold text-slate-600">No Data</p>
            <p className="text-xs text-slate-400 mt-1">
              No batches found for the selected filters.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Summary */}
            <div className="bg-white border border-slate-200/80 rounded-2xl p-4 lg:p-5">
              <div className="text-xs text-slate-400 mb-3">{periodLabel}</div>
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                <StatCard
                  label="Items"
                  value={String(summary?.totalProducts || 0)}
                />
                <StatCard
                  label="Batches"
                  value={String(summary?.totalBatches || 0)}
                />
                <StatCard
                  label="Total Qty"
                  value={fmt(summary?.totalQty)}
                  tone="amber"
                />
                <StatCard
                  label="Stock Value"
                  value={`₹${fmt(summary?.totalValue)}`}
                  tone="blue"
                />
                <StatCard
                  label={`Expired · ${summary?.expired?.batches || 0} batches`}
                  value={`₹${fmt(summary?.expired?.value)}`}
                  tone="red"
                />
              </div>
            </div>

            {/* Table */}
            <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-800">
                  Batch Wise Stock
                </h2>
                <span className="text-xs text-slate-400">
                  {summary?.totalProducts || 0} items ·{" "}
                  {summary?.totalBatches || 0} batches
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse min-w-[980px]">
                  <thead>
                    <tr className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
                      <th className="text-left font-semibold px-4 py-3 w-10">
                        #
                      </th>
                      <th className="text-left font-semibold px-4 py-3">
                        Barcode
                      </th>
                      <th className="text-left font-semibold px-4 py-3">
                        Mfg Date
                      </th>
                      <th className="text-left font-semibold px-4 py-3">
                        Expiry Date
                      </th>
                      <th className="text-center font-semibold px-4 py-3">
                        Status
                      </th>
                      <th className="text-left font-semibold px-4 py-3">
                        Added On
                      </th>
                      <th className="text-right font-semibold px-4 py-3">
                        Cost / Unit
                      </th>
                      <th className="text-right font-semibold px-4 py-3">
                        Qty
                      </th>
                      <th className="text-right font-semibold px-4 py-3">
                        Stock Value
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {products.map((p, pi) => (
                      <React.Fragment key={String(p.productId)}>
                        {/* Product header row */}
                        <tr className="bg-blue-50/60 border-t border-slate-200">
                          <td className="px-4 py-2.5 text-slate-400">
                            {pi + 1}
                          </td>
                          <td className="px-4 py-2.5" colSpan={5}>
                            <span className="font-bold text-slate-800 capitalize">
                              {safe(p.productName)}
                            </span>
                            <span className="ml-2 text-xs text-slate-500">
                              {safe(p.unit)}
                              {p.barcode ? ` · ${p.barcode}` : ""}
                            </span>
                            <span className="ml-2 text-[11px] text-slate-400">
                              {p.batches.length} batch
                              {p.batches.length > 1 ? "es" : ""}
                            </span>
                          </td>
                          <td className="px-4 py-2.5"></td>
                          <td className="px-4 py-2.5 text-right font-bold text-slate-800">
                            {num(p.totalQty)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-bold text-blue-700 whitespace-nowrap">
                            ₹{fmt(p.totalValue)}
                          </td>
                        </tr>

                        {/* Batch rows */}
                        {p.batches.map((b) => {
                          const sev = SEVERITY[b.severity] || SEVERITY.none;
                          return (
                            <tr
                              key={b._id}
                              className="border-b border-slate-100 hover:bg-slate-50/70 transition-colors"
                            >
                              <td className="px-4 py-2.5"></td>
                              <td className="px-4 py-2.5 text-slate-700 pl-8">
                                {b.barcode ? (
                                  b.barcode
                                ) : (
                                  <span className="text-slate-300">—</span>
                                )}
                                {b.isOpening && (
                                  <span className="ml-1.5 text-[10px] font-semibold text-slate-500 bg-slate-100 rounded px-1.5 py-0.5">
                                    Opening
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">
                                {formatDate(b.mfgDate)}
                              </td>
                              <td className="px-4 py-2.5 text-slate-700 whitespace-nowrap">
                                {formatDate(b.expiryDate)}
                                {b.daysLeft !== null && (
                                  <span className="block text-xs text-slate-400">
                                    {daysText(b.daysLeft)}
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-2.5 text-center">
                                <span
                                  className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded-full border ${sev.cls}`}
                                >
                                  {sev.label}
                                </span>
                              </td>
                              <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">
                                {formatDate(b.createdAt)}
                              </td>
                              <td className="px-4 py-2.5 text-right text-slate-600 whitespace-nowrap">
                                ₹{fmt(b.purchaseRate)}
                              </td>
                              <td
                                className={`px-4 py-2.5 text-right font-semibold ${
                                  b.quantity > 0
                                    ? "text-slate-800"
                                    : "text-red-500"
                                }`}
                              >
                                {num(b.quantity)}
                              </td>
                              <td className="px-4 py-2.5 text-right font-semibold text-slate-800 whitespace-nowrap">
                                ₹{fmt(b.stockValue)}
                              </td>
                            </tr>
                          );
                        })}

                        {/* Not-in-batch stock */}
                        {p.unbatchedQty > 0 && (
                          <tr className="border-b border-slate-100 bg-amber-50/40">
                            <td className="px-4 py-2"></td>
                            <td
                              className="px-4 py-2 pl-8 text-xs text-amber-700"
                              colSpan={6}
                            >
                              Stock not in any batch
                            </td>
                            <td className="px-4 py-2 text-right font-semibold text-amber-700">
                              {num(p.unbatchedQty)}
                            </td>
                            <td className="px-4 py-2"></td>
                          </tr>
                        )}
                      </React.Fragment>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-100 border-t-2 border-slate-200 text-sm font-bold text-slate-800">
                      <td className="px-4 py-3 text-right" colSpan={7}>
                        TOTAL
                      </td>
                      <td className="px-4 py-3 text-right">
                        {fmt(summary?.totalQty)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        ₹{fmt(summary?.totalValue)}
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
  neutral: {
    box: "bg-slate-50 border-slate-100",
    label: "text-slate-400",
    value: "text-slate-800",
  },
  red: {
    box: "bg-red-50 border-red-100",
    label: "text-red-400",
    value: "text-red-600",
  },
  amber: {
    box: "bg-amber-50 border-amber-100",
    label: "text-amber-500",
    value: "text-amber-600",
  },
  blue: {
    box: "bg-blue-50 border-blue-100",
    label: "text-blue-400",
    value: "text-blue-600",
  },
};

function StatCard({ label, value, tone = "neutral" }) {
  const t = TONES[tone] || TONES.neutral;
  return (
    <div className={`rounded-xl border px-4 py-2.5 min-w-0 ${t.box}`}>
      <p
        className={`text-[11px] font-semibold uppercase tracking-wide ${t.label}`}
      >
        {label}
      </p>
      <p
        className={`text-lg lg:text-xl font-extrabold leading-tight mt-0.5 truncate ${t.value}`}
      >
        {value}
      </p>
    </div>
  );
}