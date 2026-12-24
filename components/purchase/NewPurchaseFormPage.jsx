"use client";

import { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  Phone,
  User,
  Calendar,
  Hash,
  ShoppingBag,
  Truck,
  Sparkles,
  Trash2,
  Pencil,
  Loader2,
  FileText,
  MapPin,
  Building2,
  Locate,
  Plus,
  Percent,
  X,
  PlusCircle,
  MinusCircle,
  PackageSearch,
  Banknote,
  QrCode,
  CreditCard,
  Landmark,
  Receipt,
  MessageSquareText,
  ChevronRight,
  Check,
  Layers,
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import { toast } from "sonner";
import {
  BarcodeField,
  BarcodeScanInput,
  BatchNoField,
  ExpiryBadge,
  ExistingBatchPicker,
} from "../batch/BatchWidgets";
import useBarcodeScanner from "../../src/hooks/useBarcodeScanner";
import { useAuth } from "../../context/AuthContext";
import PurchaseSummary from "./PurchaseSummary";
import AddItemFormModal from "../../components/invoice/AddItemFormModal";
import api from "../../utils/api";

// -------------------------------
// Payment method options — same as Invoice form
// -------------------------------

const QTY_MAX_DECIMALS = 3;

const sanitizeQty = (raw) => {
  let v = String(raw ?? "").replace(/[^\d.]/g, "");
  const parts = v.split(".");
  if (parts.length > 2) v = parts[0] + "." + parts.slice(1).join("");
  const [intPart, decPart] = v.split(".");
  return decPart !== undefined
    ? `${intPart}.${decPart.slice(0, QTY_MAX_DECIMALS)}`
    : intPart;
};

// Quantity input — typing text local e thake, parent ke shudhu number jay.
// Ete "1." / "1.5" type korar somoy dot haray na.
function QtyInput({ value, onCommit }) {
  const toText = (v) => (v === undefined || v === null ? "" : String(v));
  const [text, setText] = useState(toText(value));
  const [focused, setFocused] = useState(false);

  // Focus e na thakle parent er value diye sync (edit mode, external update)
  useEffect(() => {
    if (!focused) setText(toText(value));
  }, [value, focused]);

  const handleChange = (e) => {
    const clean = sanitizeQty(e.target.value);
    setText(clean);
    const n = parseFloat(clean);
    onCommit(isNaN(n) ? 0 : n);
  };

  const handleBlur = () => {
    setFocused(false);
    const n = parseFloat(text);
    const safe =
      isNaN(n) || n <= 0
        ? 1
        : Math.round(n * 10 ** QTY_MAX_DECIMALS) / 10 ** QTY_MAX_DECIMALS;
    setText(String(safe));
    onCommit(safe);
  };

  return (
    <input
      type="text"
      inputMode="decimal"
      value={text}
      onChange={handleChange}
      onFocus={(e) => {
        setFocused(true);
        e.target.select();
      }}
      onBlur={handleBlur}
      className="w-20 h-8 text-center border border-slate-200 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500 mx-auto block"
    />
  );
}

// Display e unnecessary trailing zero soriye dey: 2.500 -> 2.5, 3.000 -> 3
const formatQty = (n) =>
  Number(n || 0)
    .toFixed(QTY_MAX_DECIMALS)
    .replace(/\.?0+$/, "");

function StockBadge({ stock }) {
  const { isStockEnabled } = useAuth();
  if (!isStockEnabled) return null;
  if (stock === undefined || stock === null || isNaN(Number(stock)))
    return null;
  const n = Number(stock);
  const style =
    n <= 2
      ? "text-red-600 border-red-300 bg-red-50"
      : n <= 10
        ? "text-amber-600 border-amber-300 bg-amber-50"
        : "text-green-600 border-green-300 bg-green-50";
  return (
    <span
      className={`inline-block text-[11px] font-medium px-2 py-0.5 rounded-full border ${style}`}
    >
      {formatQty(n)} in stock
    </span>
  );
}

// Product name er niche: calculation line + Base/Tax + stock badge
function ItemCalcInfo({
  price,
  gstRate,
  inclusive,
  qty,
  base,
  tax,
  total,
  stock,
}) {
  const gst = Number(gstRate || 0);
  return (
    <div className="mt-1 space-y-0.5">
      <p className="text-xs font-medium text-blue-600">
        ₹{Number(price || 0).toFixed(2)}
        {gst > 0
          ? inclusive
            ? ` (incl. ${gst}% GST)`
            : ` (+ ${gst}% GST)`
          : ""}
        {" × "}
        {formatQty(qty)} = ₹{Number(total || 0).toFixed(2)}
      </p>
      {gst > 0 && (
        <p className="text-[11px] text-slate-500">
          Base: ₹{Number(base || 0).toFixed(2)} + Tax: ₹
          {Number(tax || 0).toFixed(2)}
        </p>
      )}
      <StockBadge stock={stock} />
    </div>
  );
}

const PAYMENT_OPTIONS = [
  { label: "Cash", value: "cash", icon: Banknote },
  { label: "UPI", value: "upi", icon: QrCode },
  { label: "Card", value: "card", icon: CreditCard },
  { label: "Bank Transfer", value: "bank_transfer", icon: Landmark },
  { label: "Cheque", value: "cheque", icon: Receipt },
];

const getReferenceLabel = (method) => {
  switch (method) {
    case "upi":
      return "UPI ID / Transaction Reference";
    case "card":
      return "Card Last 4 Digits / Transaction ID";
    case "bank_transfer":
      return "Bank Transaction / Reference No.";
    case "cheque":
      return "Cheque Number";
    default:
      return "Reference / Transaction ID";
  }
};

const getReferencePlaceholder = (method) => {
  switch (method) {
    case "upi":
      return "e.g., user@upi or TXN123456";
    case "card":
      return "e.g., 9876 or POS1234";
    case "bank_transfer":
      return "e.g., NEFT123456 or IMPS987654";
    case "cheque":
      return "e.g., CHQ123456";
    default:
      return "Enter reference number";
  }
};

function PaymentMethodDropdown({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0, width: 0 });
  const btnRef = useRef(null);
  const menuRef = useRef(null);
  const selected =
    PAYMENT_OPTIONS.find((p) => p.value === value) || PAYMENT_OPTIONS[0];
  const SelectedIcon = selected.icon;

  const updateCoords = () => {
    if (!btnRef.current) return;
    const rect = btnRef.current.getBoundingClientRect();
    setCoords({ top: rect.bottom + 4, left: rect.left, width: rect.width });
  };

  useEffect(() => {
    if (!open) return;
    updateCoords();
    const handle = () => updateCoords();
    window.addEventListener("scroll", handle, true);
    window.addEventListener("resize", handle);
    return () => {
      window.removeEventListener("scroll", handle, true);
      window.removeEventListener("resize", handle);
    };
  }, [open]);

  useEffect(() => {
    const onClickOutside = (e) => {
      if (
        btnRef.current &&
        !btnRef.current.contains(e.target) &&
        menuRef.current &&
        !menuRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  return (
    <div className="relative">
      <button
        type="button"
        ref={btnRef}
        onClick={() => setOpen((o) => !o)}
        className="h-10 w-full min-w-[170px] px-3 flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white text-sm font-semibold text-slate-700 hover:border-blue-300 transition-colors"
      >
        <span className="flex items-center gap-2">
          <SelectedIcon className="w-4 h-4 text-blue-600" />
          {selected.label}
        </span>
        <ChevronRight
          className={`w-4 h-4 text-slate-400 transition-transform ${
            open ? "rotate-90" : ""
          }`}
        />
      </button>

      {open &&
        typeof window !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: "fixed",
              top: coords.top,
              left: coords.left,
              width: coords.width,
              zIndex: 9999,
            }}
            className="min-w-[200px] bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden"
          >
            {PAYMENT_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const isSelected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center gap-2 px-3 py-2.5 text-sm text-left transition-colors ${
                    isSelected
                      ? "bg-blue-50 text-blue-700 font-semibold"
                      : "text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {opt.label}
                  {isSelected && (
                    <Check className="w-4 h-4 ml-auto text-blue-600" />
                  )}
                </button>
              );
            })}
          </div>,
          document.body,
        )}
    </div>
  );
}

// -------------------------------
// Payment method modal — same as Invoice form (Full / Partial payment)
// Now blocks Partial Payment with a popup when no customer is selected
// -------------------------------
function PaymentMethodModal({
  open,
  onClose,
  paymentMethod,
  setPaymentMethod,
  paymentNote,
  setPaymentNote,
  paidAmount,
  setPaidAmount,
  grandTotal,
  hasCustomer,
  onRequireCustomer,
}) {
  const [localMethod, setLocalMethod] = useState(paymentMethod || "cash");
  const [localNote, setLocalNote] = useState(paymentNote || "");
  const [localPaidType, setLocalPaidType] = useState("full");
  const [localPaidAmount, setLocalPaidAmount] = useState("");

  useEffect(() => {
    if (!open) return;
    setLocalMethod(paymentMethod || "cash");
    setLocalNote(paymentNote || "");
    const isPartial =
      Number(paidAmount || 0) > 0 && Number(paidAmount || 0) < grandTotal;
    setLocalPaidType(isPartial ? "partial" : "full");
    setLocalPaidAmount(isPartial ? String(paidAmount) : "");
  }, [open, paymentMethod, paymentNote, paidAmount, grandTotal]);

  if (!open) return null;

  const handlePaidAmountChange = (e) => {
    let v = e.target.value.replace(/[^\d.]/g, "");
    const parts = v.split(".");
    if (parts.length > 2) v = parts[0] + "." + parts.slice(1).join("");
    setLocalPaidAmount(v);
  };

  const due = Math.max(
    grandTotal -
      (localPaidType === "full" ? grandTotal : Number(localPaidAmount || 0)),
    0,
  );

  const handleDone = () => {
    setPaymentMethod(localMethod);
    setPaymentNote(localMethod === "cash" ? "" : localNote.trim());
    setPaidAmount(
      localPaidType === "full"
        ? grandTotal
        : Math.min(Number(localPaidAmount || 0), grandTotal),
    );
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 shrink-0">
          <h3 className="text-base font-semibold text-slate-800">
            Select Payment Method
          </h3>
          <button
            onClick={onClose}
            className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-slate-100 text-slate-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4">
          <div className="space-y-1">
            {PAYMENT_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const selected = localMethod === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setLocalMethod(opt.value);
                    if (opt.value === "cash") setLocalNote("");
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl border transition-colors text-left ${
                    selected
                      ? "border-blue-300 bg-blue-50"
                      : "border-transparent hover:bg-slate-50"
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 ${
                      selected ? "text-blue-600" : "text-slate-400"
                    }`}
                  />
                  <span
                    className={`flex-1 text-sm ${
                      selected
                        ? "font-semibold text-blue-700"
                        : "text-slate-700"
                    }`}
                  >
                    {opt.label}
                  </span>
                  {selected && <Check className="w-4 h-4 text-blue-600" />}
                </button>
              );
            })}
          </div>

          {localMethod !== "cash" && (
            <div>
              <label className="text-xs font-medium text-slate-500 mb-1 block">
                {getReferenceLabel(localMethod)}
              </label>
              <input
                value={localNote}
                onChange={(e) => setLocalNote(e.target.value)}
                placeholder={getReferencePlaceholder(localMethod)}
                autoCapitalize="none"
                autoCorrect="off"
                className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400 bg-white"
              />
            </div>
          )}

          <div>
            <label className="text-xs font-medium text-slate-500 mb-1.5 block">
              Payment Status
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setLocalPaidType("full")}
                className={`h-9 rounded-lg text-xs font-semibold border transition-colors ${
                  localPaidType === "full"
                    ? "bg-blue-600 border-blue-600 text-white"
                    : "border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                Full Paid
              </button>
              <button
                type="button"
                onClick={() => {
                  // Block partial payment when no customer is attached —
                  // show a popup instead of a silent/disabled field.
                  if (!hasCustomer) {
                    onRequireCustomer?.();
                    return;
                  }
                  setLocalPaidType("partial");
                }}
                className={`h-9 rounded-lg text-xs font-semibold border transition-colors ${
                  localPaidType === "partial"
                    ? "bg-blue-600 border-blue-600 text-white"
                    : "border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                Partial Payment
              </button>
            </div>

            {localPaidType === "partial" && (
              <div className="mt-3">
                <label className="text-xs font-medium text-slate-500 mb-1 block">
                  Amount Paid Now
                </label>
                <input
                  value={localPaidAmount}
                  onChange={handlePaidAmountChange}
                  inputMode="decimal"
                  placeholder="0.00"
                  className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400 bg-white"
                />
                <div className="flex items-center justify-between mt-2 text-xs">
                  <span className="text-slate-400">
                    Grand Total: ₹{grandTotal.toFixed(2)}
                  </span>
                  <span className="font-semibold text-rose-500">
                    Due: ₹{due.toFixed(2)}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex gap-2 px-4 py-3 border-t border-slate-100 bg-slate-50 shrink-0">
          <Button
            variant="outline"
            onClick={onClose}
            className="flex-1 rounded-lg"
          >
            Cancel
          </Button>
          <Button
            onClick={handleDone}
            className="flex-1 rounded-lg bg-blue-600 hover:bg-blue-700"
          >
            Done
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

// -------------------------------
// Remarks modal — same as Invoice form
// -------------------------------
function RemarksModal({ open, onClose, remarks, setRemarks }) {
  const [localRemarks, setLocalRemarks] = useState(remarks || "");

  useEffect(() => {
    if (open) setLocalRemarks(remarks || "");
  }, [open, remarks]);

  if (!open) return null;

  const handleSave = () => {
    setRemarks(localRemarks.trim());
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
          <h3 className="text-base font-semibold text-slate-800">
            Purchase Remarks
          </h3>
          <button
            onClick={onClose}
            className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-slate-100 text-slate-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4">
          <textarea
            value={localRemarks}
            onChange={(e) => setLocalRemarks(e.target.value)}
            rows={5}
            placeholder="Add any notes for this purchase…"
            className="w-full text-sm border border-slate-200 rounded-lg p-3 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400 bg-white resize-none"
          />
        </div>

        <div className="flex gap-2 px-4 py-3 border-t border-slate-100 bg-slate-50">
          <Button
            variant="outline"
            onClick={onClose}
            className="flex-1 rounded-lg"
          >
            Cancel
          </Button>
          <Button
            onClick={handleSave}
            className="flex-1 rounded-lg bg-blue-600 hover:bg-blue-700"
          >
            Save Remarks
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

// -------------------------------
// Customer-required modal — shown instead of silent validation whenever
// the user tries to take a partial payment without a customer attached
// -------------------------------
function CustomerRequiredModal({ open, onClose }) {
  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm bg-white rounded-2xl shadow-xl p-6 text-center"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-12 h-12 mx-auto rounded-full bg-amber-100 flex items-center justify-center mb-3">
          <User className="w-6 h-6 text-amber-600" />
        </div>
        <h3 className="text-lg font-semibold text-slate-800 mb-1.5">
          Vendor Required
        </h3>
        <p className="text-sm text-slate-500 mb-4 leading-relaxed">
          Please select a vendor, or enter a name or mobile number, before
          making a partial payment.
        </p>
        <Button
          onClick={onClose}
          className="w-full rounded-lg bg-blue-600 hover:bg-blue-700 text-sm h-10"
        >
          Okay, Got it
        </Button>
      </div>
    </div>,
    document.body,
  );
}

// -------------------------------
// Inline product combobox — barcode search added
// -------------------------------
function InlineProductCombobox({ products, onSelect, onCreateNew, onRefresh }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0, width: 0 });
  const [highlightIndex, setHighlightIndex] = useState(-1);
  const inputRef = useRef(null);
  const dropdownRef = useRef(null);
  const itemRefs = useRef([]);

  const updateCoords = () => {
    if (!inputRef.current) return;
    const rect = inputRef.current.getBoundingClientRect();
    setCoords({ top: rect.bottom + 4, left: rect.left, width: rect.width });
  };

  useEffect(() => {
    if (!open) return;
    updateCoords();
    const handle = () => updateCoords();
    window.addEventListener("scroll", handle, true);
    window.addEventListener("resize", handle);
    return () => {
      window.removeEventListener("scroll", handle, true);
      window.removeEventListener("resize", handle);
    };
  }, [open]);

  useEffect(() => {
    const onClickOutside = (e) => {
      if (
        inputRef.current &&
        !inputRef.current.contains(e.target) &&
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  const filtered = (() => {
    const q = query.trim().toLowerCase();
    if (!q) return products.slice(0, 15);
    return products
      .filter(
        (p) =>
          p.name?.toLowerCase().includes(q) ||
          p.hsn?.toLowerCase().includes(q) ||
          p.sku?.toLowerCase().includes(q) ||
          p.barcodes?.some((b) => b.toLowerCase().includes(q)),
      )
      .slice(0, 15);
  })();

  const exactMatch = products.some(
    (p) => p.name?.toLowerCase().trim() === query.trim().toLowerCase(),
  );

  useEffect(() => {
    setHighlightIndex(-1);
  }, [query, open]);

  useEffect(() => {
    if (highlightIndex >= 0 && itemRefs.current[highlightIndex]) {
      itemRefs.current[highlightIndex].scrollIntoView({ block: "nearest" });
    }
  }, [highlightIndex]);

  const pick = (product) => {
    onSelect(product);
    setQuery("");
    setOpen(false);
    setHighlightIndex(-1);
  };

  const handleCreateNew = () => {
    onCreateNew(query.trim());
    setQuery("");
    setOpen(false);
    setHighlightIndex(-1);
  };

  const showCreateRow = query.trim() && !exactMatch;
  const totalRows = filtered.length + (showCreateRow ? 1 : 0);

  const handleKeyDown = (e) => {
    if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      setOpen(true);
      return;
    }
    if (!open) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightIndex((prev) => (prev + 1 >= totalRows ? 0 : prev + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightIndex((prev) => (prev - 1 < 0 ? totalRows - 1 : prev - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (highlightIndex === -1) {
        if (filtered.length === 1) pick(filtered[0]); // exact scan match
        return;
      }
      if (highlightIndex < filtered.length) {
        pick(filtered[highlightIndex]);
      } else if (showCreateRow) {
        handleCreateNew();
      }
    } else if (e.key === "Escape") {
      setOpen(false);
      setHighlightIndex(-1);
    }
  };

  const handleFocus = () => {
    setOpen(true);
    onRefresh?.();
  };

  return (
    <div className="relative w-full">
      <div className="relative">
        <PackageSearch className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-300 pointer-events-none" />
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={handleFocus}
          onKeyDown={handleKeyDown}
          placeholder="Search or add a product…"
          className="w-full max-w-[240px] h-9 pl-8 pr-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400 bg-white transition-colors"
        />
      </div>

      {open &&
        typeof window !== "undefined" &&
        createPortal(
          <div
            ref={dropdownRef}
            style={{
              position: "fixed",
              top: coords.top,
              left: coords.left,
              width: coords.width,
              zIndex: 9999,
            }}
            className="bg-white border border-slate-200 rounded-xl shadow-xl max-h-72 overflow-y-auto"
          >
            {filtered.map((p, idx) => (
              <div
                key={p._id}
                ref={(el) => (itemRefs.current[idx] = el)}
                onMouseEnter={() => setHighlightIndex(idx)}
                onClick={() => pick(p)}
                className={`flex items-center justify-between px-3 py-2 text-sm cursor-pointer border-b border-slate-50 last:border-0 ${
                  highlightIndex === idx ? "bg-blue-50" : "hover:bg-blue-50"
                }`}
              >
                <div className="min-w-0">
                  <p className="font-medium text-slate-800 truncate">
                    {p.name}
                  </p>
                  <p className="text-xs text-slate-400">
                    HSN: {p.hsn?.trim() || "-"} · {p.unit || "Pcs"}
                  </p>
                </div>
                <div className="text-right shrink-0 ml-2 space-y-1">
                  <span className="text-blue-600 font-semibold text-xs block">
                    ₹{Number(p.costPrice ?? 0).toFixed(2)}
                  </span>
                  {p.type !== "service" && (
                    <StockBadge stock={p.currentStock} />
                  )}
                </div>
              </div>
            ))}

            {filtered.length === 0 && !query.trim() && (
              <p className="text-xs text-slate-400 text-center py-4">
                Start typing to search products
              </p>
            )}

            {showCreateRow && (
              <button
                type="button"
                ref={(el) => (itemRefs.current[filtered.length] = el)}
                onMouseEnter={() => setHighlightIndex(filtered.length)}
                onClick={handleCreateNew}
                className={`w-full flex items-center gap-2 px-3 py-2.5 text-sm font-medium text-blue-600 border-t border-slate-100 ${
                  highlightIndex === filtered.length
                    ? "bg-blue-50"
                    : "hover:bg-blue-50"
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                Create "{query.trim()}" as new product
              </button>
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}

function NewBatchSaleFields({ item, product, onChange, isMrpEnabled }) {
  const cls =
    "h-8 px-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500";
  const label =
    "block text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-0.5";
  const incl = item.saleIsTaxInclusive ?? Boolean(product?.isTaxInclusive);

  const num = (key, title, placeholder) => (
    <div>
      <label className={label}>{title}</label>
      <input
        type="number"
        min="0"
        value={item[key] ?? ""}
        placeholder={String(placeholder ?? 0)}
        onChange={(e) => onChange(key, e.target.value)}
        className={`${cls} w-24`}
      />
    </div>
  );

  return (
    <div className="w-full flex flex-wrap items-end gap-3 border-t border-dashed border-indigo-200 pt-2">
      {isMrpEnabled && num("mrp", "MRP", product?.mrp)}
      {num("saleSellingPrice", "Selling Price", product?.sellingPrice)}
      <button
        type="button"
        onClick={() => onChange("saleIsTaxInclusive", !incl)}
        className={cls}
      >
        {incl ? "Incl. GST" : "Excl. GST"}
      </button>
      {num("saleGstRate", "Sale GST %", product?.gstRate)}
      {num("saleDiscountValue", "Sale Discount", 0)}
      <select
        value={item.saleDiscountType || "amount"}
        onChange={(e) => onChange("saleDiscountType", e.target.value)}
        className={cls}
      >
        <option value="amount">₹</option>
        <option value="percentage">%</option>
      </select>
    </div>
  );
}

const emptyVendorForm = {
  name: "",
  mobile: "",
  address: "",
  city: "",
  state: "",
  postalCode: "",
  gstNumber: "",
};

const inputClass =
  "w-full h-9 pl-7 pr-2.5 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400 bg-slate-50/60 focus:bg-white transition-colors";

export default function NewPurchaseFormPage({
  isLoading,
  isEditMode,
  purchaseNumber,
  setPurchaseNumber,
  purchaseDate,
  setPurchaseDate,
  vendors,
  selectedVendor,
  setSelectedVendor,
  cartItems,
  products = [],
  addToCart,
  setAllProducts,
  onBack,
  onPurchaseModalClose,
  invoiceCalculations,
  discount,
  setDiscount,
  paymentMethod,
  setPaymentMethod,
  paymentNote,
  setPaymentNote,
  paidAmount,
  setPaidAmount,
  remarks,
  setRemarks,
  payment,
  handleCreatePurchase,
  isSubmitting,
  formValues,
  storedata,
  isGstInvoice,
  handleUpdateQuantity,
  handleUpdateItemField,
  handleRemoveItem,
  handleClearCart,
  isMrpEnabled = false,
  onRefreshProducts,
  isBatchEnabled = false,
  isBarcodeEnabled = false,
  onAddBatchLine,
}) {
  const [vendorForm, setVendorForm] = useState(() => ({
    ...emptyVendorForm,
    ...(selectedVendor
      ? {
          name: selectedVendor.name || "",
          mobile: selectedVendor.mobile || "",
          address: selectedVendor.address || "",
          city: selectedVendor.city || "",
          state: selectedVendor.state || "",
          postalCode: selectedVendor.postalCode || "",
          gstNumber: selectedVendor.gstNumber || "",
        }
      : {}),
  }));

  const [selectedVendorId, setSelectedVendorId] = useState(
    selectedVendor?._id || "",
  );
  const [activeField, setActiveField] = useState(null);
  const [vendorHighlightIndex, setVendorHighlightIndex] = useState(-1);
  const vendorItemRefs = useRef([]);
  const [showAddItemModal, setShowAddItemModal] = useState(false);
  const [newItemPrefillName, setNewItemPrefillName] = useState("");
  const vendorGridRef = useRef(null);
  const [editingCartItem, setEditingCartItem] = useState(null);
  const [fetchingItemId, setFetchingItemId] = useState(null);
  const [quickReceivedAmount, setQuickReceivedAmount] = useState("");
  const [isEditingReceived, setIsEditingReceived] = useState(false);
  const [remarksModalOpen, setRemarksModalOpen] = useState(false);
  // NEW: controls the "Vendor Required" popup shown when partial payment
  // is attempted without a vendor selected/entered.
  const [showCustomerRequiredModal, setShowCustomerRequiredModal] =
    useState(false);

  const [newItemBarcode, setNewItemBarcode] = useState("");

  const handleScan = async (code) => {
    try {
      const res = await api.get("/batch/scan", { params: { code } });
      const data = res?.data;
      if (data?.found) {
        setAllProducts?.((prev) =>
          prev.some((p) => p._id === data.product._id)
            ? prev
            : [data.product, ...prev],
        );
        addToCart(data.product);
        return;
      }
      // unknown barcode → create a new product with this barcode prefilled
      toast.info(`Barcode ${code} not found — add it as a new product`);
      setEditingCartItem(null);
      setNewItemPrefillName("");
      setNewItemBarcode(code);
      setShowAddItemModal(true);
    } catch {
      toast.error("Barcode lookup failed");
    }
  };

  useBarcodeScanner(handleScan, {
    enabled: isBarcodeEnabled && !showAddItemModal && !remarksModalOpen,
  });

  const today = format(new Date(), "yyyy-MM-dd");

  useEffect(() => {
    const onClickOutside = (e) => {
      if (vendorGridRef.current && !vendorGridRef.current.contains(e.target)) {
        setActiveField(null);
      }
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  const editSeededRef = useRef(false);

  useEffect(() => {
    if (isLoading) {
      editSeededRef.current = false;
      return;
    }

    if (isEditMode && !editSeededRef.current && selectedVendor) {
      editSeededRef.current = true;

      setVendorForm({
        name: selectedVendor.name || "",
        mobile: selectedVendor.mobile || "",
        address: selectedVendor.address || "",
        city: selectedVendor.city || "",
        state: selectedVendor.state || "",
        postalCode: selectedVendor.postalCode || "",
        gstNumber: selectedVendor.gstNumber || "",
      });

      const matched = vendors.find((v) => v.mobile === selectedVendor.mobile);
      if (matched) setSelectedVendorId(matched._id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading, isEditMode, selectedVendor, vendors]);

  useEffect(() => {
    const hasData = vendorForm.name || vendorForm.mobile;
    setSelectedVendor(
      hasData
        ? { _id: selectedVendorId || undefined, ...vendorForm }
        : { _id: undefined, name: "Walk-in Vendor", mobile: "" },
    );
  }, [vendorForm, selectedVendorId]);

  const vendorSuggestions = (() => {
    if (!activeField) return [];
    const q = (activeField === "mobile" ? vendorForm.mobile : vendorForm.name)
      .trim()
      .toLowerCase();
    if (!q) return vendors.slice(0, 8);
    return vendors
      .filter((v) => v.name?.toLowerCase().includes(q) || v.mobile?.includes(q))
      .slice(0, 8);
  })();

  useEffect(() => {
    setVendorHighlightIndex(-1);
  }, [activeField, vendorForm.mobile, vendorForm.name]);

  useEffect(() => {
    if (
      vendorHighlightIndex >= 0 &&
      vendorItemRefs.current[vendorHighlightIndex]
    ) {
      vendorItemRefs.current[vendorHighlightIndex].scrollIntoView({
        block: "nearest",
      });
    }
  }, [vendorHighlightIndex]);

  const pickVendorSuggestion = (v) => {
    setSelectedVendorId(v._id);
    setVendorForm({
      name: v.name || "",
      mobile: v.mobile || "",
      address: v.address || "",
      city: v.city || "",
      state: v.state || "",
      postalCode: v.postalCode || "",
      gstNumber: v.gstNumber || "",
    });
    setActiveField(null);
    setVendorHighlightIndex(-1);
  };

  const handleClearVendor = () => {
    setSelectedVendorId("");
    setVendorForm(emptyVendorForm);
  };

  const updateField = (field) => (e) => {
    const v = e.target.value;
    setVendorForm((prev) => ({ ...prev, [field]: v }));

    if (selectedVendorId) {
      const matched = vendors.find((vd) => vd._id === selectedVendorId);
      if (matched && matched[field] !== v) setSelectedVendorId("");
    }
  };

  const handleVendorFieldKeyDown = (fieldName) => (e) => {
    const isOpen = activeField === fieldName && vendorSuggestions.length > 0;

    if (!isOpen && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      setActiveField(fieldName);
      return;
    }
    if (!isOpen) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setVendorHighlightIndex((prev) =>
        prev + 1 >= vendorSuggestions.length ? 0 : prev + 1,
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setVendorHighlightIndex((prev) =>
        prev - 1 < 0 ? vendorSuggestions.length - 1 : prev - 1,
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (
        vendorHighlightIndex >= 0 &&
        vendorSuggestions[vendorHighlightIndex]
      ) {
        pickVendorSuggestion(vendorSuggestions[vendorHighlightIndex]);
      }
    } else if (e.key === "Escape") {
      setActiveField(null);
      setVendorHighlightIndex(-1);
    }
  };

  // NEW: true when a real vendor (name or mobile) has been entered/selected —
  // used to gate partial payment behind a popup instead of silent validation.
  const hasCustomer = Boolean(
    vendorForm.name?.trim() || vendorForm.mobile?.trim(),
  );

  const handleQuickReceivedFocus = (e) => {
    if (!hasCustomer) {
      e.target.blur();
      setShowCustomerRequiredModal(true);
      return;
    }
    setIsEditingReceived(true);
    setQuickReceivedAmount(paidAmount ? String(paidAmount) : "");
    e.target.select();
  };

  const handleQuickReceivedChange = (e) => {
    let v = e.target.value.replace(/[^\d.]/g, "");
    const parts = v.split(".");
    if (parts.length > 2) v = parts[0] + "." + parts.slice(1).join("");
    if (Number(v) > grandTotal) v = String(grandTotal);

    setQuickReceivedAmount(v); // "" hole o thakbe, fallback hobe na
    setPaidAmount(Number(v) || 0); // empty = 0 paid
  };

  const handleQuickReceivedBlur = () => {
    setIsEditingReceived(false);
    setQuickReceivedAmount("");
  };

  const handleAddRow = (product) => {
    addToCart(product);
  };

  const handleCreateNewProduct = (typedName) => {
    setNewItemPrefillName(typedName);
    setShowAddItemModal(true);
  };

  const handleEditItem = async (item) => {
    const productId = item.product || item._id;
    const isValidObjectId = (id) => /^[0-9a-fA-F]{24}$/.test(String(id || ""));

    if (!isValidObjectId(productId)) {
      setEditingCartItem({ ...item, cartItemId: item._id });
      setNewItemPrefillName("");
      setShowAddItemModal(true);
      return;
    }

    try {
      setFetchingItemId(item._id);
      const res = await api.get(`/product/id/${productId}`);
      const freshProduct = res?.data?.data || res?.data;

      if (freshProduct) {
        setEditingCartItem({
          ...freshProduct,
          cartItemId: item._id,
        });
      } else {
        setEditingCartItem({ ...item, cartItemId: item._id });
      }
    } catch (err) {
      console.warn("Failed to fetch fresh product data for edit:", err);
      setEditingCartItem({ ...item, cartItemId: item._id });
    } finally {
      setFetchingItemId(null);
      setNewItemPrefillName("");
      setShowAddItemModal(true);
    }
  };

  const handleNewProductCreated = (newItem) => {
    if (editingCartItem) {
      const targetId = editingCartItem.cartItemId || editingCartItem._id;

      handleUpdateItemField(targetId, "name", newItem.name);
      handleUpdateItemField(targetId, "type", newItem.type || "product");
      handleUpdateItemField(targetId, "hsn", newItem.hsn || "");
      handleUpdateItemField(targetId, "unit", newItem.unit || "PCS");
      handleUpdateItemField(
        targetId,
        "costPrice",
        Number(newItem.costPrice || 0),
      );
      handleUpdateItemField(
        targetId,
        "gstRate",
        Number(newItem.purchaseGstRate ?? newItem.gstRate ?? 0),
      );
      handleUpdateItemField(
        targetId,
        "isPurchaseTaxInclusive",
        Boolean(newItem.isPurchaseTaxInclusive),
      );
      handleUpdateItemField(targetId, "mrp", Number(newItem.mrp || 0));
      handleUpdateItemField(
        targetId,
        "isTaxInclusive",
        Boolean(newItem.isTaxInclusive),
      );
      setAllProducts?.((prev) => [
        newItem,
        ...prev.filter((p) => p._id !== newItem._id),
      ]);
      setEditingCartItem(null);
    } else {
      setAllProducts?.((prev) => [newItem, ...prev]);
      addToCart(newItem);
    }
    setNewItemPrefillName("");
  };

  const handleQtyChange = (id) => (e) => {
    handleUpdateItemField(id, "qty", sanitizeQty(e.target.value));
  };

  const handleQtyBlur = (id) => (e) => {
    const n = parseFloat(e.target.value);
    // empty / 0 / invalid hole 1, na hole 3 decimal e round
    const safe =
      isNaN(n) || n <= 0
        ? 1
        : Math.round(n * 10 ** QTY_MAX_DECIMALS) / 10 ** QTY_MAX_DECIMALS;
    handleUpdateItemField(id, "qty", safe);
  };

  const handleDecimalChange = (id, field) => (e) => {
    let v = e.target.value.replace(/[^\d.]/g, "");
    const parts = v.split(".");
    if (parts.length > 2) v = parts[0] + "." + parts.slice(1).join("");
    handleUpdateItemField(id, field, v);
  };
  const handleDecimalBlur = (id, field) => (e) => {
    const n = parseFloat(e.target.value);
    handleUpdateItemField(id, field, isNaN(n) ? 0 : n);
  };

  const handleGstRateBlur = (id) => (e) => {
    let n = parseFloat(e.target.value);
    if (isNaN(n) || n < 0) n = 0;
    if (n > 100) n = 100;
    handleUpdateItemField(id, "gstRate", n);
  };

  const handleHsnChange = (id) => (e) => {
    handleUpdateItemField(id, "hsn", e.target.value);
  };

  const handleOrderDiscountChange = (e) => {
    let v = e.target.value.replace(/[^\d.]/g, "");
    const parts = v.split(".");
    if (parts.length > 2) v = parts[0] + "." + parts.slice(1).join("");
    setDiscount((prev) => ({ ...prev, value: v }));
  };

  const handleOrderDiscountBlur = (e) => {
    let n = parseFloat(e.target.value);
    if (isNaN(n) || n < 0) n = 0;
    if (discount?.type === "percent" && n > 100) n = 100;
    setDiscount((prev) => ({ ...prev, value: n }));
  };

  const toggleOrderDiscountType = () => {
    setDiscount((prev) => ({
      ...prev,
      type: prev?.type === "flat" ? "percent" : "flat",
    }));
  };

  const togglePurchaseTaxInclusive = (id, current) => () => {
    handleUpdateItemField(id, "isPurchaseTaxInclusive", !current);
  };

  const addRowColSpan = isMrpEnabled ? 9 : 8;

  const productDiscountTotal = cartItems.reduce((sum, item) => {
    const cost = Number(item.costPrice || 0);
    const qty = Number(item.qty || 0);
    const type = item.purchaseDiscountType || "amount";
    const raw = Number(item.purchaseDiscount || 0);
    const perUnitDiscount = type === "percentage" ? (cost * raw) / 100 : raw;
    return sum + perUnitDiscount * qty;
  }, 0);

  // Grand total for purchase — subtotal + tax - order-level discount
  const grandTotal = Number(payment?.grandTotal ?? 0);

  // NEW: wraps setPaidAmount so partial-amount entry is blocked by the
  // "Vendor Required" popup instead of silently failing / relying on
  // form validation.
  const guardedSetPaidAmount = (nextValue) => {
    const n = Number(nextValue || 0);
    if (!hasCustomer && n > 0 && n < grandTotal) {
      setShowCustomerRequiredModal(true);
      return;
    }
    setPaidAmount(nextValue);
  };

  const stockById = new Map(
    (products || []).map((p) => [String(p._id), p.currentStock]),
  );

  const typeById = new Map(
    (products || []).map((p) => [String(p._id), p.type]),
  );

  const isServiceLine = (item) =>
    (item.type || typeById.get(String(item.product ?? item._id))) === "service";

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 overflow-x-hidden w-full max-w-full min-w-0">
      <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-5 min-w-0">
        {/* Header */}
        <div className="relative bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="h-1 w-full bg-gradient-to-r from-blue-600 via-blue-500 to-indigo-500" />
          <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Button
                variant="outline"
                size="icon"
                onClick={onBack}
                className="rounded-full border-slate-200 hover:bg-slate-50 hover:border-slate-300 shrink-0 h-8 w-8"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
              </Button>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                    {isEditMode ? "Edit Purchase" : "New Purchase"}
                  </h1>
                  {isEditMode && (
                    <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100 border border-amber-200 text-xs px-1.5 py-0">
                      Editing
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-slate-400 flex items-center gap-1 mt-0.5">
                  <Sparkles className="w-3 h-3 text-blue-500" />
                  Add a vendor and items to {isEditMode
                    ? "update"
                    : "record"}{" "}
                  the purchase
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Date */}
              <div className="flex items-center gap-2 h-9 bg-slate-50 border border-slate-200 px-3 rounded-lg text-sm text-slate-600 font-medium hover:border-slate-300 focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-500/20 focus-within:bg-white transition-all">
                <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <input
                  type="date"
                  value={purchaseDate}
                  onChange={(e) => setPurchaseDate(e.target.value)}
                  max={format(new Date(), "yyyy-MM-dd")}
                  className="bg-transparent outline-none text-sm text-slate-700 font-medium cursor-pointer"
                />
              </div>

              {/* Purchase Number */}
              {isEditMode ? (
                <div className="flex items-center gap-2 h-9 bg-blue-50 border border-blue-200 px-3 rounded-lg text-sm text-blue-700 font-semibold">
                  <Hash className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                  {purchaseNumber || "Loading..."}
                </div>
              ) : (
                <div className="flex items-center gap-2 h-9 w-full sm:w-64 bg-slate-50 border border-slate-200 px-3 rounded-lg hover:border-slate-300 focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-500/20 focus-within:bg-white transition-all">
                  <Hash className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                  <input
                    value={purchaseNumber}
                    onChange={(e) => setPurchaseNumber(e.target.value)}
                    maxLength={30}
                    placeholder="Enter purchase number"
                    aria-label="Purchase number"
                    className="flex-1 min-w-0 bg-transparent outline-none text-sm font-semibold text-slate-800 placeholder:font-normal placeholder:text-slate-400"
                  />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Vendor */}
        <Card className="rounded-2xl border-slate-200 shadow-sm overflow-visible relative">
          <CardHeader className="bg-gradient-to-r from-blue-50 to-transparent border-b border-slate-100 py-2 px-4 rounded-t-2xl">
            <CardTitle className="flex items-center justify-between text-sm font-semibold text-slate-700">
              <span className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-blue-600 flex items-center justify-center shadow-sm shadow-blue-200">
                  <Truck className="w-3 h-3 text-white" />
                </span>
                Vendor Details
              </span>
              {(vendorForm.name || vendorForm.mobile) && (
                <button
                  onClick={handleClearVendor}
                  className="flex items-center gap-1 text-xs text-rose-500 hover:text-rose-600 hover:underline font-medium"
                >
                  <X className="w-3 h-3" />
                  Clear
                </button>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-3">
            <div
              ref={vendorGridRef}
              className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2"
            >
              <div className="relative">
                <Phone className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 z-10" />
                <input
                  value={vendorForm.mobile}
                  onChange={updateField("mobile")}
                  onFocus={() => setActiveField("mobile")}
                  onKeyDown={handleVendorFieldKeyDown("mobile")}
                  maxLength={10}
                  placeholder="Mobile *"
                  className={inputClass}
                />
                {activeField === "mobile" && vendorSuggestions.length > 0 && (
                  <div className="absolute z-30 left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-lg shadow-xl max-h-56 overflow-y-auto">
                    {vendorSuggestions.map((v, idx) => (
                      <div
                        key={v._id}
                        ref={(el) => (vendorItemRefs.current[idx] = el)}
                        onMouseEnter={() => setVendorHighlightIndex(idx)}
                        onClick={() => pickVendorSuggestion(v)}
                        className={`flex items-center justify-between px-3 py-2 text-sm cursor-pointer border-b border-slate-50 last:border-0 ${
                          vendorHighlightIndex === idx
                            ? "bg-blue-50"
                            : "hover:bg-blue-50"
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-slate-800 truncate">
                            {v.name || "Unnamed"}
                          </p>
                          <p className="text-xs text-slate-400">{v.mobile}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="relative">
                <User className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 z-10" />
                <input
                  value={vendorForm.name}
                  onChange={updateField("name")}
                  onFocus={() => setActiveField("name")}
                  onKeyDown={handleVendorFieldKeyDown("name")}
                  placeholder="Name"
                  className={inputClass}
                />
                {activeField === "name" && vendorSuggestions.length > 0 && (
                  <div className="absolute z-30 left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-lg shadow-xl max-h-56 overflow-y-auto">
                    {vendorSuggestions.map((v, idx) => (
                      <div
                        key={v._id}
                        ref={(el) => (vendorItemRefs.current[idx] = el)}
                        onMouseEnter={() => setVendorHighlightIndex(idx)}
                        onClick={() => pickVendorSuggestion(v)}
                        className={`flex items-center justify-between px-3 py-2 text-sm cursor-pointer border-b border-slate-50 last:border-0 ${
                          vendorHighlightIndex === idx
                            ? "bg-blue-50"
                            : "hover:bg-blue-50"
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-slate-800 truncate">
                            {v.name || "Unnamed"}
                          </p>
                          <p className="text-xs text-slate-400">{v.mobile}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="relative">
                <FileText className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                <input
                  value={vendorForm.gstNumber}
                  onChange={(e) =>
                    setVendorForm((prev) => ({
                      ...prev,
                      gstNumber: e.target.value.toUpperCase(),
                    }))
                  }
                  placeholder="GSTIN (optional)"
                  className={inputClass}
                />
              </div>

              <div className="relative">
                <MapPin className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                <input
                  value={vendorForm.address}
                  onChange={updateField("address")}
                  placeholder="Address"
                  className={inputClass}
                />
              </div>

              <div className="relative">
                <Building2 className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                <input
                  value={vendorForm.city}
                  onChange={updateField("city")}
                  placeholder="City"
                  className={inputClass}
                />
              </div>

              <input
                value={vendorForm.state}
                onChange={updateField("state")}
                placeholder="State"
                className="w-full h-9 px-2.5 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400 bg-slate-50/60 focus:bg-white transition-colors"
              />

              <div className="relative">
                <Locate className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                <input
                  value={vendorForm.postalCode}
                  onChange={updateField("postalCode")}
                  maxLength={6}
                  placeholder="Postal Code"
                  className={inputClass}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Items */}
        <Card className="rounded-2xl border-slate-200 shadow-sm overflow-hidden">
          <CardHeader className="bg-gradient-to-r from-blue-50 to-transparent border-b border-slate-100 py-3 px-4">
            <CardTitle className="flex items-center justify-between text-base font-semibold text-slate-700">
              <span className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-blue-600 flex items-center justify-center shadow-sm shadow-blue-200">
                  <ShoppingBag className="w-3.5 h-3.5 text-white" />
                </span>
                Items
                {cartItems.length > 0 && (
                  <Badge className="ml-1 bg-blue-600 hover:bg-blue-600 text-xs">
                    {formatQty(invoiceCalculations.totalQuantity)} qty
                  </Badge>
                )}
              </span>
              <div className="flex items-center gap-2">
                {isBarcodeEnabled && (
                  <div className="w-56">
                    <BarcodeScanInput onScan={handleScan} />
                  </div>
                )}
                <Button
                  size="sm"
                  onClick={() => {
                    setNewItemPrefillName("");
                    setNewItemBarcode("");
                    setShowAddItemModal(true);
                  }}
                  className="h-8 rounded-full text-sm gap-1 bg-blue-600 hover:bg-blue-700 shadow-sm shadow-blue-200"
                >
                  <Plus className="w-3.5 h-3.5" />
                  New Product
                </Button>
              </div>
            </CardTitle>
          </CardHeader>

          <CardContent className="p-0 overflow-x-auto w-full min-w-0 no-scrollbar">
            <div className={isMrpEnabled ? "min-w-[1020px]" : "min-w-[940px]"}>
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-blue-50/70 text-blue-900/70 text-xs uppercase tracking-wide">
                    <th className="text-left font-semibold px-2 py-2.5 border-b border-blue-100 w-8">
                      #
                    </th>
                    <th className="text-left font-semibold px-3 py-2.5 border-b border-blue-100 min-w-[200px]">
                      Product
                    </th>
                    <th className="text-left font-semibold px-2 py-2.5 border-b border-blue-100 w-20">
                      HSN
                    </th>
                    <th className="text-left font-semibold px-2 py-2.5 border-b border-blue-100 w-16">
                      Unit
                    </th>
                    <th className="text-center font-semibold px-2 py-2.5 border-b border-blue-100 w-24">
                      Qty
                    </th>
                    <th className="text-right font-semibold px-2 py-2.5 border-b border-blue-100 w-36">
                      Purchase price
                    </th>
                    <th className="text-center font-semibold px-2 py-2.5 border-b border-blue-100 w-28">
                      Discount
                    </th>
                    <th className="text-right font-semibold px-2 py-2.5 border-b border-blue-100 w-16">
                      GST%
                    </th>
                    {isMrpEnabled && (
                      <th className="text-right font-semibold px-2 py-2.5 border-b border-blue-100 w-20">
                        MRP
                      </th>
                    )}
                    <th className="text-right font-semibold px-3 py-2.5 border-b border-blue-100 w-24">
                      Total
                    </th>
                    <th className="w-24 border-b border-blue-100"></th>
                  </tr>
                </thead>

                {cartItems.map((item, i) => (
                  <tbody
                    key={item._id}
                    className={`border-b border-slate-200 ${
                      i % 2 === 1 ? "bg-slate-50/40" : "bg-white"
                    }`}
                  >
                    {/* ── Row 1: main item fields ── */}
                    <tr className="hover:bg-blue-50/50 transition-colors">
                      <td
                        className={`px-3 py-1.5 text-slate-400 align-top ${
                          isBatchEnabled && !isServiceLine(item)
                            ? ""
                            : "border-b border-slate-100"
                        }`}
                      >
                        {i + 1}
                      </td>

                      <td className="px-3 py-1.5 font-medium text-slate-800 align-top">
                        <div>{item.name}</div>
                        <ItemCalcInfo
                          price={item.costPrice}
                          gstRate={item.gstRate}
                          inclusive={item.isPurchaseTaxInclusive}
                          qty={item.qty}
                          base={item.taxableValue}
                          tax={item.gstAmount}
                          total={item.total}
                          stock={
                            isServiceLine(item)
                              ? undefined
                              : (stockById.get(
                                  String(item.product ?? item._id),
                                ) ?? item.currentStock)
                          }
                        />
                      </td>

                      <td className="px-2 py-1.5 align-top">
                        <input
                          type="text"
                          value={item.hsn || ""}
                          onChange={handleHsnChange(item._id)}
                          placeholder="HSN"
                          className="w-20 h-8 px-2 text-xs border border-slate-200 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500"
                        />
                      </td>

                      <td className="px-2 py-1.5 text-slate-500 align-top pt-3">
                        {item.unit || "Pcs"}
                      </td>

                      <td className="px-2 py-1.5 align-top">
                        <QtyInput
                          value={item.qty}
                          onCommit={(n) =>
                            handleUpdateItemField(item._id, "qty", n)
                          }
                        />
                      </td>

                      <td className="px-2 py-1.5 align-top">
                        <div className="flex items-center gap-1 justify-end">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={item.costPrice ?? 0}
                            onChange={handleDecimalChange(
                              item._id,
                              "costPrice",
                            )}
                            onBlur={handleDecimalBlur(item._id, "costPrice")}
                            className="w-20 h-8 text-right px-2 border border-slate-200 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500"
                          />
                          <button
                            type="button"
                            onClick={togglePurchaseTaxInclusive(
                              item._id,
                              item.isPurchaseTaxInclusive,
                            )}
                            title={
                              item.isPurchaseTaxInclusive
                                ? "Tax Included — click to exclude"
                                : "Tax Excluded — click to include"
                            }
                            className={`w-8 h-8 shrink-0 flex items-center justify-center rounded-md border text-xs font-semibold ${
                              item.isPurchaseTaxInclusive
                                ? "bg-blue-600 border-blue-600 text-white"
                                : "bg-slate-100 border-slate-200 text-slate-500 hover:bg-slate-50"
                            }`}
                          >
                            {item.isPurchaseTaxInclusive ? (
                              <PlusCircle className="w-3.5 h-3.5" />
                            ) : (
                              <MinusCircle className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </td>

                      <td className="px-2 py-1.5 align-top">
                        <div className="flex items-center gap-1 justify-center">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={item.purchaseDiscount ?? 0}
                            onChange={handleDecimalChange(
                              item._id,
                              "purchaseDiscount",
                            )}
                            onBlur={handleDecimalBlur(
                              item._id,
                              "purchaseDiscount",
                            )}
                            className="w-16 h-8 text-right px-2 border border-slate-200 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateItemField(
                                item._id,
                                "purchaseDiscountType",
                                (item.purchaseDiscountType || "amount") ===
                                  "amount"
                                  ? "percentage"
                                  : "amount",
                              )
                            }
                            title="Toggle discount type"
                            className="w-8 h-8 shrink-0 flex items-center justify-center rounded-md border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                          >
                            {(item.purchaseDiscountType || "amount") ===
                            "percentage" ? (
                              <Percent className="w-3.5 h-3.5" />
                            ) : (
                              "₹"
                            )}
                          </button>
                        </div>
                      </td>

                      <td className="px-2 py-1.5 align-top">
                        <input
                          type="text"
                          inputMode="decimal"
                          value={item.gstRate ?? 0}
                          onChange={handleDecimalChange(item._id, "gstRate")}
                          onBlur={handleGstRateBlur(item._id)}
                          className="w-16 h-8 text-right px-2 border border-slate-200 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500 ml-auto block"
                        />
                      </td>

                      {isMrpEnabled && (
                        <td className="px-2 py-1.5 align-top">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={item.mrp ?? 0}
                            onChange={handleDecimalChange(item._id, "mrp")}
                            onBlur={handleDecimalBlur(item._id, "mrp")}
                            className="w-20 h-8 text-right px-2 border border-slate-200 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500 ml-auto block"
                          />
                        </td>
                      )}

                      <td className="px-3 py-1.5 text-right font-bold text-blue-600 align-top pt-3">
                        ₹{Number(item.total ?? 0).toFixed(2)}
                      </td>

                      <td className="px-2 py-1.5 text-center whitespace-nowrap align-top">
                        {/* {isBatchEnabled && (
                          <button
                            onClick={() => onAddBatchLine?.(item._id)}
                            className="w-7 h-7 inline-flex items-center justify-center rounded-full text-indigo-500 hover:bg-indigo-50"
                            title="Add another batch of this product"
                          >
                            <Layers className="w-3.5 h-3.5" />
                          </button>
                        )} */}
                        <button
                          onClick={() => handleEditItem(item)}
                          disabled={fetchingItemId === item._id}
                          className="w-7 h-7 inline-flex items-center justify-center rounded-full text-blue-500 hover:bg-blue-50 hover:text-blue-600 disabled:opacity-50"
                          title="Edit product master"
                        >
                          {fetchingItemId === item._id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Pencil className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          onClick={() => handleRemoveItem(item._id)}
                          className="w-7 h-7 inline-flex items-center justify-center rounded-full text-rose-400 hover:bg-rose-50 hover:text-rose-500"
                          title="Remove item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>

                    {/* ── Row 2: batch strip (shudhu batch tracking ON hole) ── */}
                    {isBatchEnabled && !isServiceLine(item) && (
                      <tr>
                        <td></td>
                        <td
                          colSpan={addRowColSpan + 1}
                          className="px-3 pb-3 pt-1"
                        >
                          <div className="flex flex-wrap items-end gap-3 rounded-lg border border-dashed border-indigo-200 bg-indigo-50/40 px-3 py-2">
                            <span className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-indigo-500 self-center">
                              <Layers className="w-3 h-3" />
                              Batch
                            </span>

                            {isBarcodeEnabled && (
                              <div className="min-w-[200px]">
                                <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-0.5">
                                  Barcode
                                </label>
                                <BarcodeField
                                  compact
                                  value={item.barcode}
                                  productName={item.name}
                                  onChange={(v) =>
                                    handleUpdateItemField(
                                      item._id,
                                      "barcode",
                                      v,
                                    )
                                  }
                                />
                              </div>
                            )}

                            <div>
                              <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-0.5">
                                Existing Batch
                              </label>
                              <ExistingBatchPicker
                                productId={item.product}
                                value={item.batchNo}
                                onPick={(b) => {
                                  handleUpdateItemField(
                                    item._id,
                                    "batchNo",
                                    b.batchNo || "",
                                  );
                                  handleUpdateItemField(
                                    item._id,
                                    "mfgDate",
                                    b.mfgDate,
                                  );
                                  handleUpdateItemField(
                                    item._id,
                                    "expiryDate",
                                    b.expiryDate,
                                  );
                                  handleUpdateItemField(
                                    item._id,
                                    "isExistingBatch",
                                    Boolean(b.batchNo),
                                  );
                                  const productMrp = products.find(
                                    (p) =>
                                      String(p._id) === String(item.product),
                                  )?.mrp;
                                  handleUpdateItemField(
                                    item._id,
                                    "mrp",
                                    Number(b.mrp) > 0
                                      ? Number(b.mrp)
                                      : Number(productMrp || 0),
                                  );
                                }}
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-0.5">
                                Batch No (auto if blank)
                              </label>
                              <BatchNoField
                                compact
                                value={item.batchNo}
                                productId={item.product}
                                onChange={(v) => {
                                  handleUpdateItemField(item._id, "batchNo", v);
                                  handleUpdateItemField(
                                    item._id,
                                    "isExistingBatch",
                                    false,
                                  );
                                }}
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-0.5">
                                Mfg Date
                              </label>
                              <input
                                type="date"
                                value={item.mfgDate || ""}
                                max={today}
                                onChange={(e) =>
                                  handleUpdateItemField(
                                    item._id,
                                    "mfgDate",
                                    e.target.value,
                                  )
                                }
                                className="w-36 h-8 px-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500"
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-0.5">
                                Expiry Date
                              </label>
                              <div className="flex items-center gap-2">
                                <input
                                  type="date"
                                  value={item.expiryDate || ""}
                                  min={item.mfgDate || undefined}
                                  onChange={(e) =>
                                    handleUpdateItemField(
                                      item._id,
                                      "expiryDate",
                                      e.target.value,
                                    )
                                  }
                                  className="w-36 h-8 px-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500"
                                />
                                <ExpiryBadge expiryDate={item.expiryDate} />
                              </div>
                            </div>
                            {!item.isExistingBatch && (
                              <NewBatchSaleFields
                                item={item}
                                isMrpEnabled={isMrpEnabled}
                                product={products.find(
                                  (p) => String(p._id) === String(item.product),
                                )}
                                onChange={(k, v) =>
                                  handleUpdateItemField(item._id, k, v)
                                }
                              />
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                ))}

                {/* Add-row */}
                <tbody>
                  <tr className="bg-blue-50/30">
                    <td className="px-3 py-2.5 text-blue-300 font-medium">
                      {cartItems.length + 1}
                    </td>
                    <td className="px-2 py-2.5">
                      <InlineProductCombobox
                        products={products}
                        onSelect={handleAddRow}
                        onCreateNew={handleCreateNewProduct}
                        onRefresh={onRefreshProducts}
                      />
                    </td>
                    <td colSpan={addRowColSpan} className="px-3 py-2.5"></td>
                  </tr>
                </tbody>
              </table>
            </div>

            {cartItems.length === 0 && (
              <div className="flex flex-col items-center justify-center py-8 text-center border-t border-slate-100">
                <ShoppingBag className="w-8 h-8 text-slate-200 mb-2" />
                <p className="text-base font-medium text-slate-500">
                  No items added yet
                </p>
                <p className="text-sm text-slate-400 mt-0.5">
                  Start typing a product name above to add it
                </p>
              </div>
            )}

            {cartItems.length > 0 && (
              <div className="border-t border-slate-100 bg-gradient-to-br from-slate-50 to-blue-50/40 px-5 py-5">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* Initial Payment */}
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
                    <h3 className="text-sm font-bold text-slate-800 mb-4 flex items-center gap-2">
                      <Banknote className="w-4 h-4 text-blue-600" />
                      Initial Payment
                    </h3>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-xs font-medium text-slate-500 mb-1 block">
                          Amount Paid
                        </label>
                        <input
                          value={
                            isEditingReceived
                              ? quickReceivedAmount
                              : paidAmount
                                ? String(paidAmount)
                                : ""
                          }
                          onChange={handleQuickReceivedChange}
                          onFocus={handleQuickReceivedFocus}
                          onBlur={handleQuickReceivedBlur}
                          readOnly={!hasCustomer}
                          inputMode="decimal"
                          placeholder="0.00"
                          className={`w-full h-9 px-3 text-sm border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400 ${
                            !hasCustomer
                              ? "bg-slate-100 text-slate-400 cursor-not-allowed border-slate-200"
                              : "bg-white border-slate-200"
                          }`}
                        />
                      </div>

                      <div>
                        <label className="text-xs font-medium text-slate-500 mb-1 block">
                          Payment Mode
                        </label>
                        <PaymentMethodDropdown
                          value={paymentMethod}
                          onChange={(val) => {
                            setPaymentMethod(val);
                            if (val === "cash") setPaymentNote("");
                          }}
                        />
                      </div>

                      <div className="col-span-2">
                        <label className="text-xs font-medium text-slate-500 mb-1 block">
                          Reference
                        </label>
                        <input
                          value={paymentNote || ""}
                          onChange={(e) => setPaymentNote(e.target.value)}
                          placeholder={
                            paymentMethod === "cash"
                              ? "Not required for cash"
                              : getReferencePlaceholder(paymentMethod)
                          }
                          disabled={paymentMethod === "cash"}
                          autoCapitalize="none"
                          autoCorrect="off"
                          className={`w-full h-9 px-3 text-sm border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400 ${
                            paymentMethod === "cash"
                              ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                              : "bg-white border-slate-200"
                          }`}
                        />
                      </div>

                      <div>
                        <label className="text-xs font-medium text-slate-500 mb-1 block">
                          Payment Status
                        </label>
                        <div
                          className={`h-9 px-3 flex items-center rounded-lg text-sm font-semibold ${
                            Math.max(grandTotal - Number(paidAmount || 0), 0) <=
                            0
                              ? "bg-emerald-50 text-emerald-600"
                              : Number(paidAmount) > 0
                                ? "bg-amber-50 text-amber-600"
                                : "bg-rose-50 text-rose-500"
                          }`}
                        >
                          {Math.max(grandTotal - Number(paidAmount || 0), 0) <=
                          0
                            ? "PAID"
                            : Number(paidAmount) > 0
                              ? "PARTIAL"
                              : "PENDING"}
                        </div>
                      </div>

                      <div>
                        <label className="text-xs font-medium text-slate-500 mb-1 block">
                          Due
                        </label>
                        <div className="h-9 px-3 flex items-center rounded-lg bg-rose-50 text-rose-600 text-sm font-bold">
                          ₹
                          {Math.max(
                            grandTotal - Number(paidAmount || 0),
                            0,
                          ).toFixed(2)}
                        </div>
                      </div>

                      <div className="col-span-2">
                        <label className="text-xs font-medium text-slate-500 mb-1 flex items-center gap-1">
                          <MessageSquareText className="w-3 h-3" /> Remarks
                        </label>
                        <button
                          type="button"
                          onClick={() => setRemarksModalOpen(true)}
                          className="w-full h-9 px-3 text-left text-sm border border-slate-200 rounded-lg hover:bg-slate-50 truncate"
                        >
                          {remarks?.trim() ? (
                            remarks
                          ) : (
                            <span className="text-slate-400">Add remarks</span>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Purchase Summary */}
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
                    <h3 className="text-sm font-bold text-slate-800 mb-4 flex items-center gap-2">
                      <Receipt className="w-4 h-4 text-blue-600" />
                      Purchase Summary
                    </h3>

                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-slate-500">
                          Total Qty
                        </span>
                        <span className="text-sm font-semibold text-slate-800">
                          {formatQty(invoiceCalculations.totalQuantity)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-sm text-slate-500">Subtotal</span>
                        <span className="text-sm font-semibold text-slate-800">
                          ₹
                          {Number(invoiceCalculations.subtotal || 0).toFixed(2)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-sm text-slate-500">
                          Item Discount
                        </span>
                        <span className="text-sm font-semibold text-emerald-600">
                          − ₹{productDiscountTotal.toFixed(2)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-sm text-slate-500">GST</span>
                        <span className="text-sm font-semibold text-slate-800">
                          ₹
                          {Number(invoiceCalculations.totalTax || 0).toFixed(2)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-sm text-slate-500">
                          Extra Discount
                        </span>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={discount?.value ?? 0}
                            onChange={handleOrderDiscountChange}
                            onBlur={handleOrderDiscountBlur}
                            className="w-16 h-7 text-sm text-right font-semibold text-slate-800 px-2 border border-slate-200 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500"
                          />
                          <button
                            type="button"
                            onClick={toggleOrderDiscountType}
                            title="Toggle discount type"
                            className="w-7 h-7 shrink-0 flex items-center justify-center rounded-md border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
                          >
                            {discount?.type === "percent" ? (
                              <Percent className="w-3.5 h-3.5" />
                            ) : (
                              "₹"
                            )}
                          </button>
                        </div>
                      </div>

                      <div className="h-px bg-slate-100 my-1" />

                      <div className="flex items-center justify-between pt-1">
                        <span className="text-base font-bold text-slate-800">
                          Grand Total
                        </span>
                        <span className="text-xl font-extrabold text-blue-600">
                          ₹{grandTotal.toFixed(2)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between mt-4 pt-3 border-t border-slate-100">
                      <span className="text-xs text-slate-400">
                        Selected Products {cartItems.length}
                      </span>
                      <button
                        onClick={handleClearCart}
                        className="text-xs font-medium text-rose-500 hover:text-rose-600"
                      >
                        Clear all items
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Purchase Summary — Preview + Create only */}
        <Card className="rounded-2xl border-slate-200 shadow-md overflow-hidden ring-1 ring-blue-100">
          <CardContent className="pt-4 blue-primary-btn">
            <PurchaseSummary
              discount={discount}
              setDiscount={setDiscount}
              invoiceCalculations={invoiceCalculations}
              paymentMethod={paymentMethod}
              setPaymentMethod={setPaymentMethod}
              paidAmount={paidAmount}
              setPaidAmount={guardedSetPaidAmount}
              paymentNote={paymentNote}
              setPaymentNote={setPaymentNote}
              remarks={remarks}
              setRemarks={setRemarks}
              handleCreatePurchase={handleCreatePurchase}
              onPurchaseModalClose={onPurchaseModalClose}
              isLoading={isSubmitting}
              disabled={cartItems.length === 0}
              payment={payment}
              cartItems={cartItems.map((it) => ({
                ...it,
                mrp: Number(it.mrp) || 0,
              }))}
              formValues={formValues}
              storedata={storedata}
              purchaseNumber={purchaseNumber}
              purchaseDate={purchaseDate}
              isGstInvoice={
                Boolean(formValues?.gstNumber) ||
                Number(invoiceCalculations?.totalTax || 0) > 0
              }
              isMrpEnabled={isMrpEnabled}
              submitLabel={isEditMode ? "Update Purchase" : "Create Purchase"}
              hasCustomer={hasCustomer}
              onRequireCustomer={() => setShowCustomerRequiredModal(true)}
            />
          </CardContent>
        </Card>
      </div>

      <AddItemFormModal
        open={showAddItemModal}
        onOpenChange={(open) => {
          setShowAddItemModal(open);
          if (!open) {
            setEditingCartItem(null);
            setNewItemBarcode("");
          }
        }}
        onItemCreated={handleNewProductCreated}
        initialItemName={newItemPrefillName}
        initialBarcode={newItemBarcode}
        editItem={editingCartItem}
      />

      <RemarksModal
        open={remarksModalOpen}
        onClose={() => setRemarksModalOpen(false)}
        remarks={remarks}
        setRemarks={setRemarks}
      />

      <CustomerRequiredModal
        open={showCustomerRequiredModal}
        onClose={() => setShowCustomerRequiredModal(false)}
      />

      <style jsx global>{`
        .no-scrollbar::-webkit-scrollbar {
          display: none;
        }
        .no-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
        .blue-primary-btn button.bg-primary {
          background-color: #2563eb !important;
          color: #fff !important;
        }
        .blue-primary-btn button.bg-primary:hover:not(:disabled) {
          background-color: #1d4ed8 !important;
        }
      `}</style>
    </div>
  );
}
