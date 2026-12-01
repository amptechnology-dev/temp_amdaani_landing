"use client";

import React, { useState, useMemo, useCallback, useEffect, useRef } from "react";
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
  ChevronDown,
  WalletCards,
} from "lucide-react";
import api from "../../utils/api";

// ── helpers ──────────────────────────────────────────────────────────────
const currency = (v) => `₹${Number(v || 0).toFixed(2)}`;
const safe = (v) => (v === undefined || v === null || v === "" ? "-" : String(v));
const num = (v) => Number(v || 0);

const formatShort = (date) => {
  if (!date) return "All";
  const d = new Date(date);
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getFullYear()).slice(-2)}`;
};

// Local date helpers (toISOString UTC e convert kore, IST te ek din pichiye dey)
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

// Normalizes a purchase row for display / export
const getRowData = (p, sl) => {
  const totalQty =
    p.totalItemsQty != null
      ? Number(p.totalItemsQty)
      : (p.items || []).reduce((s, it) => s + Number(it.quantity || 0), 0);

  const gstTotal = num(p.gstTotal);
  const cgst = p.isIgst ? 0 : gstTotal / 2;
  const sgst = p.isIgst ? 0 : gstTotal / 2;
  const taxableValue = num(p.taxableValue ?? p.subTotal);

  return {
    sl,
    id: p._id,
    billDate: p.date ? new Date(p.date).toLocaleDateString("en-IN") : "-",
    invoiceNumber: p.invoiceNumber || "-",
    supplierName: p.vendorName || "-",
    supplierMobile: p.vendorMobile || "-",
    totalItemsQty: totalQty,
    discountPct: num(p.discountTotal),
    taxableValue,
    cgst,
    sgst,
    gstTotal,
    paymentStatus: p.paymentStatus || "-",
    grandTotal: num(p.grandTotal),
  };
};

const statusColor = (s) =>
  s === "paid" ? "text-emerald-600" : s === "partial" ? "text-amber-600" : "text-red-600";
const statusBg = (s) =>
  s === "paid" ? "bg-emerald-50" : s === "partial" ? "bg-amber-50" : "bg-red-50";

const PAYMENT_METHOD_OPTIONS = [
  { label: "All", value: null },
  { label: "Cash", value: "cash" },
  { label: "Card", value: "card" },
  { label: "UPI", value: "upi" },
  { label: "Bank Transfer", value: "bank_transfer" },
  { label: "Cheque", value: "cheque" },
];
const PAYMENT_STATUS_OPTIONS = [
  { label: "All", value: null },
  { label: "Paid", value: "paid" },
  { label: "Unpaid", value: "unpaid" },
  { label: "Partial", value: "partial" },
];
const PURCHASE_STATUS_OPTIONS = [
  { label: "All", value: null },
  { label: "Active", value: "active" },
  { label: "Cancelled", value: "cancelled" },
];

export default function PurchaseReportPage() {
  const [purchases, setPurchases] = useState([]);
  const [loading, setLoading] = useState(false);
  const [hasFetched, setHasFetched] = useState(false);

  const [startDate, setStartDate] = useState(null);
  const [endDate, setEndDate] = useState(null);
  const [activeRange, setActiveRange] = useState(null); // 'today' | 'yesterday' | 'thisWeek' | null

  const [paymentMethod, setPaymentMethod] = useState(null);
  const [paymentStatusFilter, setPaymentStatusFilter] = useState(null);
  const [purchaseStatus, setPurchaseStatus] = useState(null);
  const [activeDropdown, setActiveDropdown] = useState(null);

  const [searchText, setSearchText] = useState("");
  const [invoiceSearch, setInvoiceSearch] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const debounceRef = useRef(null);
  const searchBoxRef = useRef(null);
  const dropdownBoxRef = useRef(null);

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
      return [a.street, a.city, a.state, a.postalCode].filter(Boolean).join(", ");
    }
    return String(storedata.address);
  })();
  const gstin = storedata?.gstNumber || storedata?.gstin || "";

  // close popovers on outside click
  useEffect(() => {
    const handler = (e) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target)) {
        setShowSuggestions(false);
      }
      if (dropdownBoxRef.current && !dropdownBoxRef.current.contains(e.target)) {
        setActiveDropdown(null);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  // debounce timer cleanup
  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const formattedRange = useMemo(
    () => `${formatShort(startDate)} – ${formatShort(endDate)}`,
    [startDate, endDate]
  );

  // ── suggestions ──────────────────────────────────────────────────────
  const fetchDefaultSuggestions = async () => {
    try {
      setSuggestionsLoading(true);
      const res = await api.get("/purchase/report/suggestions");
      const list = res?.data?.data ?? res?.data ?? [];
      setSuggestions(Array.isArray(list) ? list : []);
    } catch (e) {
      console.error("Default suggestion fetch error:", e?.message);
      setSuggestions([]);
    } finally {
      setSuggestionsLoading(false);
    }
  };

  const handleSearchFocus = () => {
    setShowSuggestions(true);
    if (!searchText.trim()) fetchDefaultSuggestions();
  };

  const handleSearchChange = (text) => {
    setSearchText(text);
    setShowSuggestions(true);
    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (!text.trim()) {
      fetchDefaultSuggestions();
      return;
    }
    if (text.trim().length < 2) {
      setSuggestions([]);
      return;
    }
    debounceRef.current = setTimeout(async () => {
      try {
        setSuggestionsLoading(true);
        const res = await api.get(
          `/purchase/report/suggestions?q=${encodeURIComponent(text.trim())}`
        );
        const list = res?.data?.data ?? res?.data ?? [];
        setSuggestions(Array.isArray(list) ? list : []);
      } catch (e) {
        console.error("Suggestion fetch error:", e?.message);
        setSuggestions([]);
      } finally {
        setSuggestionsLoading(false);
      }
    }, 400);
  };

  const selectSuggestion = (value) => {
    setSearchText(value);
    setShowSuggestions(false);
    setSuggestions([]);
    setInvoiceSearch(value);
  };

  const submitSearch = (e) => {
    if (e) e.preventDefault();
    setShowSuggestions(false);
    setInvoiceSearch(searchText.trim());
  };

  const clearSearch = () => {
    setSearchText("");
    setInvoiceSearch("");
    setSuggestions([]);
    setShowSuggestions(false);
  };

  // ── fetch ────────────────────────────────────────────────────────────
  const fetchPurchases = useCallback(async () => {
    try {
      setLoading(true);
      let query = "";
      if (activeRange) {
        query = `?range=${activeRange}`;
      } else {
        const params = [];
        if (startDate) {
          const s = new Date(startDate);
          s.setHours(0, 0, 0, 0);
          params.push(`startDate=${s.getTime()}`);
        }
        if (endDate) {
          const e = new Date(endDate);
          e.setHours(23, 59, 59, 999);
          params.push(`endDate=${e.getTime()}`);
        }
        query = params.length ? `?${params.join("&")}` : "";
      }

      const extraParams = [];
      if (paymentMethod) extraParams.push(`paymentMethod=${paymentMethod}`);
      if (paymentStatusFilter) extraParams.push(`paymentStatus=${paymentStatusFilter}`);
      if (purchaseStatus) extraParams.push(`status=${purchaseStatus}`);
      if (invoiceSearch) extraParams.push(`invoiceSearch=${encodeURIComponent(invoiceSearch)}`);
      if (extraParams.length) {
        query += query ? `&${extraParams.join("&")}` : `?${extraParams.join("&")}`;
      }

      const res = await api.get(`/purchase/report${query}`);
      let rows = res?.data?.data ?? res?.data ?? [];
      if (!Array.isArray(rows)) rows = [];

      if (!activeRange && startDate && endDate) {
        const sDate = new Date(startDate);
        sDate.setHours(0, 0, 0, 0);
        const eDate = new Date(endDate);
        eDate.setHours(23, 59, 59, 999);
        rows = rows.filter((p) => {
          const d = new Date(p.date || p.createdAt);
          return d >= sDate && d <= eDate;
        });
      }

      rows = [...rows].sort(
        (a, b) => new Date(b.date || b.createdAt) - new Date(a.date || a.createdAt)
      );

      setPurchases(rows);
      setHasFetched(true);
      if (!rows.length) {
        toast.error("No records found for the selected filters.");
      }
    } catch (e) {
      console.error("Purchase report fetch error:", e?.message);
      toast.error("Failed to fetch purchase report.");
      setPurchases([]);
    } finally {
      setLoading(false);
    }
  }, [activeRange, startDate, endDate, paymentMethod, paymentStatusFilter, purchaseStatus, invoiceSearch]);

  // auto-fetch when a date range or any dropdown filter changes
  useEffect(() => {
    const hasDateRange = startDate && endDate;
    const hasDropdownFilter = paymentMethod || paymentStatusFilter || purchaseStatus || invoiceSearch;
    if (hasDateRange || hasDropdownFilter) fetchPurchases();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startDate, endDate, activeRange, paymentMethod, paymentStatusFilter, purchaseStatus, invoiceSearch]);

  // ── quick-range helpers ──────────────────────────────────────────────
  const applyToday = () => {
    const today = new Date();
    setActiveRange("today");
    setStartDate(today);
    setEndDate(today);
  };
  const applyYesterday = () => {
    const y = new Date();
    y.setDate(y.getDate() - 1);
    setActiveRange("yesterday");
    setStartDate(y);
    setEndDate(y);
  };
  const applyThisWeek = () => {
    const today = new Date();
    const weekStart = new Date(today);
    weekStart.setDate(weekStart.getDate() - weekStart.getDay());
    setActiveRange("thisWeek");
    setStartDate(weekStart);
    setEndDate(today);
  };
  const applyThisYear = () => {
    setActiveRange(null);
    const today = new Date();
    const fy =
      today.getMonth() + 1 >= 4
        ? new Date(today.getFullYear(), 3, 1)
        : new Date(today.getFullYear() - 1, 3, 1);
    setStartDate(fy);
    setEndDate(today);
  };
  const applyThisMonth = () => {
    setActiveRange(null);
    const today = new Date();
    setStartDate(new Date(today.getFullYear(), today.getMonth(), 1));
    setEndDate(today);
  };
  const applyPreviousMonth = () => {
    setActiveRange(null);
    const today = new Date();
    setStartDate(new Date(today.getFullYear(), today.getMonth() - 1, 1));
    setEndDate(new Date(today.getFullYear(), today.getMonth(), 0));
  };

  const clearAll = () => {
    setActiveRange(null);
    setStartDate(null);
    setEndDate(null);
    setPaymentMethod(null);
    setPaymentStatusFilter(null);
    setPurchaseStatus(null);
    setActiveDropdown(null);
    clearSearch();
    setPurchases([]);
    setHasFetched(false);
  };

  // ── totals ───────────────────────────────────────────────────────────
  const totals = useMemo(() => {
    return {
      count: purchases.length,
      subTotal: purchases.reduce((s, r) => s + num(r.taxableValue ?? r.subTotal), 0),
      gstTotal: purchases.reduce((s, r) => s + num(r.gstTotal), 0),
      discountTotal: purchases.reduce((s, r) => s + num(r.discountTotal), 0),
      grandTotal: purchases.reduce((s, r) => s + num(r.grandTotal), 0),
      totalQty: purchases.reduce(
        (s, r) =>
          s +
          (r.totalItemsQty != null
            ? Number(r.totalItemsQty)
            : (r.items || []).reduce((qs, it) => qs + Number(it.quantity || 0), 0)),
        0
      ),
    };
  }, [purchases]);

  const hasData = purchases.length > 0;

  const paymentMethodLabel =
    PAYMENT_METHOD_OPTIONS.find((o) => o.value === paymentMethod)?.label || "Payment Mode";
  const paymentStatusLabel =
    PAYMENT_STATUS_OPTIONS.find((o) => o.value === paymentStatusFilter)?.label || "Payment Status";
  const purchaseStatusLabel =
    PURCHASE_STATUS_OPTIONS.find((o) => o.value === purchaseStatus)?.label || "Purchase Status";

  const dropdownFilters = [
    { key: "paymentMethod", label: paymentMethodLabel, value: paymentMethod, onSelect: setPaymentMethod, options: PAYMENT_METHOD_OPTIONS },
    { key: "paymentStatus", label: paymentStatusLabel, value: paymentStatusFilter, onSelect: setPaymentStatusFilter, options: PAYMENT_STATUS_OPTIONS },
    { key: "purchaseStatus", label: purchaseStatusLabel, value: purchaseStatus, onSelect: setPurchaseStatus, options: PURCHASE_STATUS_OPTIONS },
  ];

  // ── PDF export ───────────────────────────────────────────────────────
  const buildHTML = () => {
    const sorted = [...purchases].sort(
      (a, b) => new Date(a.date || a.createdAt) - new Date(b.date || b.createdAt)
    );

    const rowsHTML = sorted
      .map((p, idx) => {
        const d = getRowData(p, idx + 1);
        const sColor =
          d.paymentStatus === "paid" ? "#16a34a" : d.paymentStatus === "partial" ? "#d97706" : "#dc2626";
        return `
      <tr>
        <td style="padding:6px;border-bottom:1px solid #eee;font-size:10px;text-align:center;">${d.sl}</td>
        <td style="padding:6px;border-bottom:1px solid #eee;font-size:10px;text-align:center;">${safe(d.invoiceNumber)}</td>
        <td style="padding:6px;border-bottom:1px solid #eee;font-size:10px;">${d.billDate}</td>
        <td style="padding:6px;border-bottom:1px solid #eee;font-size:10px;">${safe(d.supplierName)}</td>
        <td style="padding:6px;border-bottom:1px solid #eee;font-size:10px;">${safe(d.supplierMobile)}</td>
        <td style="padding:6px;border-bottom:1px solid #eee;font-size:10px;text-align:center;">${d.totalItemsQty}</td>
        <td style="padding:6px;border-bottom:1px solid #eee;font-size:10px;text-align:right;">${d.discountPct}</td>
        <td style="padding:6px;border-bottom:1px solid #eee;font-size:10px;text-align:right;">${currency(d.taxableValue)}</td>
        <td style="padding:6px;border-bottom:1px solid #eee;font-size:10px;text-align:right;">${currency(d.cgst)}</td>
        <td style="padding:6px;border-bottom:1px solid #eee;font-size:10px;text-align:right;">${currency(d.sgst)}</td>
        <td style="padding:6px;border-bottom:1px solid #eee;font-size:10px;text-align:right;">${currency(d.gstTotal)}</td>
        <td style="padding:6px;border-bottom:1px solid #eee;font-size:10px;text-align:right;font-weight:700;">${currency(d.grandTotal)}</td>
        <td style="padding:6px;border-bottom:1px solid #eee;font-size:10px;text-align:center;color:${sColor};font-weight:600;text-transform:capitalize;">${d.paymentStatus}</td>
      </tr>`;
      })
      .join("");

    return `
      <html><head><meta charset="utf-8"/>
      <style>
        @page { size: A4 landscape; margin: 20px; }
        body { font-family:Roboto,Arial; margin:0; padding:16px; color:#111; font-size:11px; }
        h1   { font-size:18px; margin-bottom:2px; }
        .sub { color:#666; margin-bottom:14px; }
        .chips { display:flex; flex-wrap:wrap; gap:6px; margin-bottom:14px; }
        .chip  { background:#f0f0f0; border:1px solid #ddd; border-radius:12px; padding:4px 10px; font-size:10px; }
        .footer{ margin-top:14px; color:#888; font-size:9px; display:flex; justify-content:space-between; }
        thead th {
          position: sticky;
          top: 0;
          z-index: 10;
          box-shadow: 0 1px 0 #ddd;
        }
      </style></head><body>
        <h2 style="text-align:center;">${storeName}</h2>
        ${address ? `<p style="text-align:center;">${address}</p>` : ""}
        ${gstin ? `<p style="text-align:center;">GSTIN: ${gstin}</p>` : ""}
        <h1>Purchase Register</h1>
        <div class="sub">Period: ${formattedRange}</div>
        <div class="chips">
          <div class="chip">Purchases: ${totals.count}</div>
          <div class="chip">Total Qty: ${totals.totalQty}</div>
          <div class="chip">Taxable: ${currency(totals.subTotal)}</div>
          <div class="chip">GST: ${currency(totals.gstTotal)}</div>
          <div class="chip" style="background:#e8f0fe;border-color:#3b5bdb;">
            <b>Grand Total: ${currency(totals.grandTotal)}</b>
          </div>
        </div>
        <table style="width:100%;border-collapse:collapse;">
          <thead>
            <tr style="background:#f0f4ff;">
              <th style="padding:6px;border-bottom:1px solid #ddd;font-size:11px;text-align:center;">SL</th>
              <th style="padding:6px;border-bottom:1px solid #ddd;font-size:11px;text-align:center;">Bill No</th>
              <th style="padding:6px;border-bottom:1px solid #ddd;font-size:11px;text-align:left;">Bill Date</th>
              <th style="padding:6px;border-bottom:1px solid #ddd;font-size:11px;text-align:left;">Supplier</th>
              <th style="padding:6px;border-bottom:1px solid #ddd;font-size:11px;text-align:left;">Mobile</th>
              <th style="padding:6px;border-bottom:1px solid #ddd;font-size:11px;text-align:center;">Qty</th>
              <th style="padding:6px;border-bottom:1px solid #ddd;font-size:11px;text-align:right;">Discount</th>
              <th style="padding:6px;border-bottom:1px solid #ddd;font-size:11px;text-align:right;">Taxable</th>
              <th style="padding:6px;border-bottom:1px solid #ddd;font-size:11px;text-align:right;">CGST</th>
              <th style="padding:6px;border-bottom:1px solid #ddd;font-size:11px;text-align:right;">SGST</th>
              <th style="padding:6px;border-bottom:1px solid #ddd;font-size:11px;text-align:right;">GST</th>
              <th style="padding:6px;border-bottom:1px solid #ddd;font-size:11px;text-align:right;">Net Amount</th>
              <th style="padding:6px;border-bottom:1px solid #ddd;font-size:11px;text-align:center;">Status</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHTML || `<tr><td colspan="13" style="padding:12px;text-align:center;">No records</td></tr>`}
            <tr>
              <td colspan="5" style="padding:6px;text-align:right;font-weight:bold;border-top:2px solid #333;">TOTAL</td>
              <td style="padding:6px;text-align:center;font-weight:bold;border-top:2px solid #333;">${totals.totalQty}</td>
              <td style="padding:6px;text-align:right;font-weight:bold;border-top:2px solid #333;"></td>
              <td style="padding:6px;text-align:right;font-weight:bold;border-top:2px solid #333;">${currency(totals.subTotal)}</td>
              <td style="padding:6px;text-align:right;font-weight:bold;border-top:2px solid #333;">${currency(totals.gstTotal / 2)}</td>
              <td style="padding:6px;text-align:right;font-weight:bold;border-top:2px solid #333;">${currency(totals.gstTotal / 2)}</td>
              <td style="padding:6px;text-align:right;font-weight:bold;border-top:2px solid #333;">${currency(totals.gstTotal)}</td>
              <td style="padding:6px;text-align:right;font-weight:bold;border-top:2px solid #333;">${currency(totals.grandTotal)}</td>
              <td style="padding:6px;border-top:2px solid #333;"></td>
            </tr>
          </tbody>
        </table>
        <div class="footer">
          <span>AMDAANI — Smart Business Management</span>
          <span>Generated ${new Date().toLocaleString("en-IN")}</span>
        </div>
      </body></html>`;
  };

  const exportPDF = () => {
    if (!hasData) {
      toast.error("Generate a report first.");
      return;
    }
    const html = buildHTML();
    const w = window.open("", "_blank");
    if (!w) {
      toast.error("Popup blocked — please allow popups to export PDF.");
      return;
    }
    w.document.open();
    w.document.write(html);
    w.document.close();
    setTimeout(() => w.print(), 400);
  };

  // ── Excel export ─────────────────────────────────────────────────────
  const exportExcel = () => {
    if (!hasData) {
      toast.error("Generate a report first.");
      return;
    }
    try {
      const sorted = [...purchases].sort(
        (a, b) => new Date(a.date || a.createdAt) - new Date(b.date || b.createdAt)
      );
      const sheet = sorted.map((p, idx) => {
        const d = getRowData(p, idx + 1);
        return {
          SL: d.sl,
          "Bill No": d.invoiceNumber,
          "Bill Date": d.billDate,
          "Supplier Name": d.supplierName,
          "Supplier Mobile": d.supplierMobile,
          "Total Items Qty": d.totalItemsQty,
          "Discount Amount": d.discountPct,
          "Taxable Value": d.taxableValue,
          CGST: d.cgst,
          SGST: d.sgst,
          "Total GST": d.gstTotal,
          "Payment Status": d.paymentStatus,
          "Net Amount": d.grandTotal,
        };
      });

      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(sheet);
      ws["!cols"] = Object.keys(sheet[0] || {}).map((k) => ({
        wch: Math.max(14, k.length + 2),
      }));
      XLSX.utils.book_append_sheet(wb, ws, "Purchase Report");

      const wbout = XLSX.write(wb, { type: "array", bookType: "xlsx" });
      const blob = new Blob([wbout], { type: "application/octet-stream" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Purchase_Register_${new Date().toISOString().slice(0, 10)}.xlsx`;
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

  const emptyMessage =
    !startDate && !endDate && !paymentMethod && !paymentStatusFilter && !purchaseStatus && !invoiceSearch
      ? "Select a date range or filter and tap Generate."
      : hasFetched
      ? "No records found for the selected filters."
      : "Tap Generate to load the report.";

  return (
    // FIX: w-full + min-w-0 + max-w-full => flex layout e page ke bahire thelte dey na
    <div className="h-full w-full min-w-0 max-w-full flex flex-col overflow-hidden bg-slate-50">
      <div className="px-4 md:px-6 pt-4 pb-3 shrink-0 min-w-0">
        {/* TOP BAR */}
        <div className="flex items-center justify-between gap-3 mb-3 min-w-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => window.history.back()}
              className="h-9 w-9 shrink-0 rounded-full border border-slate-200 bg-white flex items-center justify-center text-slate-600 hover:bg-slate-50"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h1 className="text-xl lg:text-2xl font-bold leading-tight text-slate-900 truncate">
                Purchase Report
              </h1>
              <p className="text-sm text-slate-500 hidden sm:block truncate">
                Bill-wise purchases, GST and payment status
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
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
        <div
          className="bg-white border border-slate-200 rounded-2xl shadow-sm p-3 flex items-center gap-2 flex-wrap min-w-0"
          ref={dropdownBoxRef}
        >
          {/* Search */}
          <div className="relative shrink-0 w-full sm:w-[210px]" ref={searchBoxRef}>
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
            <form onSubmit={submitSearch}>
              <input
                type="text"
                placeholder="Search invoice, vendor, mobile"
                value={searchText}
                onChange={(e) => handleSearchChange(e.target.value)}
                onFocus={handleSearchFocus}
                className="h-9 w-full pl-8 pr-8 rounded-lg border border-slate-200 text-[13px] text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              />
            </form>
            {searchText ? (
              <button
                onClick={clearSearch}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : suggestionsLoading ? (
              <RefreshCw className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 animate-spin" />
            ) : null}

            {showSuggestions && suggestions.length > 0 && (
              <div className="absolute z-30 mt-1 w-[260px] max-w-[90vw] bg-white border border-slate-200 rounded-xl shadow-lg max-h-56 overflow-y-auto">
                {suggestions.map((item, idx) => (
                  <button
                    key={`${item.type}-${item.value}-${idx}`}
                    onClick={() => selectSuggestion(item.value)}
                    className={`w-full text-left px-3.5 py-2.5 text-sm text-slate-700 hover:bg-slate-50 ${
                      idx < suggestions.length - 1 ? "border-b border-slate-100" : ""
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="h-6 w-px bg-slate-200 shrink-0 hidden md:block" />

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
                  setStartDate(fromInputDate(e.target.value));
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
                  setEndDate(fromInputDate(e.target.value));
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
            ].map((opt) => (
              <button
                key={opt.value}
                onClick={opt.fn}
                disabled={loading}
                className={`h-9 px-3 rounded-lg text-[12.5px] font-semibold transition-colors ${
                  activeRange === opt.value
                    ? "bg-blue-50 text-blue-600 border border-blue-200"
                    : "text-slate-500 border border-slate-200 hover:bg-slate-50"
                }`}
              >
                {opt.label}
              </button>
            ))}
            {[
              { label: "This Year", fn: applyThisYear },
              { label: "This Month", fn: applyThisMonth },
              { label: "Prev Month", fn: applyPreviousMonth },
            ].map(({ label, fn }) => (
              <button
                key={label}
                onClick={fn}
                disabled={loading}
                className="h-9 px-3 rounded-lg border border-slate-200 text-[12.5px] font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              >
                {label}
              </button>
            ))}
          </div>

          {/* Dropdown filters */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {dropdownFilters.map((filter) => (
              <div key={filter.key} className="relative">
                <button
                  onClick={() =>
                    setActiveDropdown(activeDropdown === filter.key ? null : filter.key)
                  }
                  className={`h-9 px-3 rounded-lg border text-[12.5px] font-medium flex items-center gap-1 ${
                    filter.value != null
                      ? "bg-blue-50 border-blue-200 text-blue-700"
                      : "border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <span className="truncate max-w-[110px]">{filter.label}</span>
                  <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                </button>
                {activeDropdown === filter.key && (
                  <div className="absolute z-30 mt-1 left-0 bg-white border border-slate-200 rounded-xl shadow-lg p-2 min-w-[160px]">
                    {filter.options.map((opt) => (
                      <button
                        key={String(opt.value)}
                        onClick={() => {
                          filter.onSelect(opt.value);
                          setActiveDropdown(null);
                        }}
                        className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs ${
                          filter.value === opt.value
                            ? "bg-blue-50 text-blue-700 font-semibold"
                            : "text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          <button
            onClick={clearAll}
            disabled={loading}
            title="Clear filters"
            className="h-9 w-9 shrink-0 rounded-lg border border-slate-200 flex items-center justify-center text-slate-500 hover:bg-slate-50 disabled:opacity-40"
          >
            <CalendarX2 className="w-4 h-4" />
          </button>

          <button
            onClick={fetchPurchases}
            disabled={
              loading ||
              (!startDate &&
                !endDate &&
                !paymentMethod &&
                !paymentStatusFilter &&
                !purchaseStatus &&
                !invoiceSearch)
            }
            className="h-9 px-4 ml-auto shrink-0 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white text-[13px] font-semibold flex items-center gap-2 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            {loading ? "Loading..." : "Generate"}
          </button>
        </div>
      </div>

      {/* ---------------- CONTENT (scrolls internally) ---------------- */}
      <div className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden px-4 md:px-6 pb-6">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-400">
            <RefreshCw className="w-6 h-6 animate-spin mb-2" />
            <span className="text-sm">Loading...</span>
          </div>
        ) : !hasData ? (
          <div className="flex flex-col items-center justify-center py-20 text-center px-6 bg-white rounded-2xl border border-slate-200 shadow-sm">
            <WalletCards className="w-12 h-12 text-slate-200 mb-3" />
            <p className="text-sm font-semibold text-slate-600">No Data</p>
            <p className="text-xs text-slate-400 mt-1">{emptyMessage}</p>
          </div>
        ) : (
          <div className="space-y-4 min-w-0">
            {/* SUMMARY STRIP */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 lg:p-5">
              <div className="flex items-center gap-1.5 text-xs text-slate-400 mb-3">
                <Calendar className="w-3.5 h-3.5" />
                {formattedRange}
              </div>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                <StatCard label="Purchases" value={String(totals.count)} />
                <StatCard label="Total Qty" value={String(totals.totalQty)} />
                <StatCard label="Taxable" value={currency(totals.subTotal)} />
                <StatCard label="GST" value={currency(totals.gstTotal)} tone="red" />
                <StatCard label="Grand Total" value={currency(totals.grandTotal)} tone="blue" />
              </div>
            </div>

            {/* EXCEL-STYLE TABLE */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden min-w-0">
              <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 bg-slate-50">
                <h2 className="text-base font-semibold text-slate-700">Purchase Register</h2>
                <span className="text-xs font-medium text-slate-500 bg-white border border-slate-200 rounded-full px-2.5 py-1">
                  {totals.count} entries
                </span>
              </div>

              {/* Table nijer wrapper e horizontally scroll hobe, page ke thelbe na */}
              <div className="w-full max-w-full overflow-x-auto">
                <table className="w-full min-w-[980px] text-sm border-collapse">
                  <thead>
                    <tr className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide border-b border-slate-200">
                      <th className="text-left font-semibold px-4 py-2.5 w-10">#</th>
                      <th className="text-left font-semibold px-4 py-2.5 whitespace-nowrap">Bill No</th>
                      <th className="text-left font-semibold px-4 py-2.5">Date</th>
                      <th className="text-left font-semibold px-4 py-2.5">Supplier</th>
                      <th className="text-left font-semibold px-4 py-2.5">Mobile</th>
                      <th className="text-center font-semibold px-4 py-2.5">Qty</th>
                      <th className="text-right font-semibold px-4 py-2.5">Taxable</th>
                      <th className="text-right font-semibold px-4 py-2.5">CGST</th>
                      <th className="text-right font-semibold px-4 py-2.5">SGST</th>
                      <th className="text-right font-semibold px-4 py-2.5">GST</th>
                      <th className="text-right font-semibold px-4 py-2.5 whitespace-nowrap">Net Amount</th>
                      <th className="text-center font-semibold px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {purchases.map((p, i) => {
                      const d = getRowData(p, i + 1);
                      return (
                        <tr
                          key={`${d.id || "row"}-${i}`}
                          className={`border-b border-slate-100 hover:bg-blue-50/50 transition-colors ${
                            i % 2 === 1 ? "bg-slate-50/40" : "bg-white"
                          }`}
                        >
                          <td className="px-4 py-2.5 text-slate-400 align-middle">{i + 1}</td>
                          <td className="px-4 py-2.5 font-semibold text-slate-800 whitespace-nowrap align-middle">
                            {safe(d.invoiceNumber)}
                          </td>
                          <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap align-middle">
                            {d.billDate}
                          </td>
                          <td className="px-4 py-2.5 text-slate-700 align-middle capitalize">
                            {safe(d.supplierName)}
                          </td>
                          <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap align-middle">
                            {safe(d.supplierMobile)}
                          </td>
                          <td className="px-4 py-2.5 text-center text-slate-600 align-middle">
                            {d.totalItemsQty}
                          </td>
                          <td className="px-4 py-2.5 text-right text-slate-600 whitespace-nowrap align-middle">
                            {currency(d.taxableValue)}
                          </td>
                          <td className="px-4 py-2.5 text-right text-orange-600 whitespace-nowrap align-middle">
                            {currency(d.cgst)}
                          </td>
                          <td className="px-4 py-2.5 text-right text-orange-600 whitespace-nowrap align-middle">
                            {currency(d.sgst)}
                          </td>
                          <td className="px-4 py-2.5 text-right text-orange-600 whitespace-nowrap align-middle">
                            {currency(d.gstTotal)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-bold text-slate-800 whitespace-nowrap align-middle">
                            {currency(d.grandTotal)}
                          </td>
                          <td className="px-4 py-2.5 text-center align-middle">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${statusBg(
                                d.paymentStatus
                              )} ${statusColor(d.paymentStatus)}`}
                            >
                              {d.paymentStatus}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-100 border-t-2 border-slate-200 text-sm font-bold text-slate-800">
                      <td colSpan={5} className="px-4 py-3 text-right">
                        Grand Total
                      </td>
                      <td className="px-4 py-3 text-center">{totals.totalQty}</td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {currency(totals.subTotal)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {currency(totals.gstTotal / 2)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {currency(totals.gstTotal / 2)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {currency(totals.gstTotal)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap text-blue-600">
                        {currency(totals.grandTotal)}
                      </td>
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

// -----------------------------------------
// Stat card
// -----------------------------------------
const TONES = {
  neutral: { box: "bg-slate-50 border-slate-100", label: "text-slate-400", value: "text-slate-800" },
  green: { box: "bg-emerald-50 border-emerald-100", label: "text-emerald-500", value: "text-emerald-600" },
  red: { box: "bg-red-50 border-red-100", label: "text-red-400", value: "text-red-600" },
  blue: { box: "bg-blue-50 border-blue-100", label: "text-blue-400", value: "text-blue-600" },
};

function StatCard({ label, value, tone = "neutral" }) {
  const t = TONES[tone] || TONES.neutral;
  return (
    <div className={`rounded-xl border px-4 py-2.5 min-w-0 ${t.box}`}>
      <p className={`text-[11px] font-semibold uppercase tracking-wide ${t.label}`}>{label}</p>
      <p className={`text-lg lg:text-xl font-extrabold leading-tight mt-0.5 truncate ${t.value}`}>
        {value}
      </p>
    </div>
  );
}