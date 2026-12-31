"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import JsBarcode from "jsbarcode";
import { toast } from "sonner";
import { ScanBarcode, Wand2, Printer } from "lucide-react";
import api from "../../utils/api";
import {
  daysUntil,
  formatDate,
  isValidObjectId,
  isValidBatchNo,
  toDateInput,
  BATCH_NO_FORMAT_MSG,
} from "../../utils/batch";
import { useAuth } from "../../context/AuthContext";

/* ---------- Expiry badge ---------- */
export function ExpiryBadge({ expiryDate, statusOnly = false }) {
  const d = daysUntil(expiryDate);
  if (d === null) return null;
  const tone =
    d < 0
      ? "bg-red-50 text-red-600 border-red-200"
      : d <= 7
        ? "bg-orange-50 text-orange-600 border-orange-200"
        : d <= 30
          ? "bg-amber-50 text-amber-700 border-amber-200"
          : "bg-emerald-50 text-emerald-600 border-emerald-200";
  const text =
    d < 0
      ? `Expired ${Math.abs(d)}d ago`
      : d === 0
        ? "Expires today"
        : `${d}d left`;
  return (
    <span
      className={`inline-block text-[11px] font-medium px-2 py-0.5 rounded-full border ${tone}`}
    >
      {statusOnly ? text : `Exp ${formatDate(expiryDate)} · ${text}`}
    </span>
  );
}

/* ---------- Barcode rendering / printing ---------- */
const renderBarcode = (el, code, height = 50) => {
  const base = { height, fontSize: 12, margin: 4 };
  try {
    JsBarcode(el, code, {
      ...base,
      format: /^\d{13}$/.test(code) ? "EAN13" : "CODE128",
    });
  } catch {
    JsBarcode(el, code, { ...base, format: "CODE128" });
  }
};

export function BarcodeSvg({ value, height = 40 }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!ref.current || !value) return;
    try {
      renderBarcode(ref.current, value, height);
    } catch {
      /* invalid chars → nothing to draw */
    }
  }, [value, height]);
  return <svg ref={ref} />;
}

const esc = (s = "") =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );

export const printBarcodeLabel = (code, name = "") => {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  renderBarcode(svg, code, 60);
  const w = window.open("", "_blank");
  if (!w) return toast.error("Popup blocked — allow popups to print the label");
  w.document.open();
  w.document.write(
    `<html><body style="font-family:Arial;text-align:center;margin:12px">
      <div style="font-size:12px;font-weight:600;margin-bottom:4px">${esc(name)}</div>
      ${svg.outerHTML}
    </body></html>`,
  );
  w.document.close();
  setTimeout(() => w.print(), 300);
};

/* ---------- Barcode field (type / scan / generate / print) ---------- */
export function BarcodeField({
  value,
  onChange,
  productName = "",
  compact = false,
  showPrint = true,
}) {
  const [busy, setBusy] = useState(false);

  const generate = async () => {
    try {
      setBusy(true);
      const res = await api.get("/batch/generate-barcode");
      const code = res?.data?.barcode;
      if (!code) throw new Error("no code");
      onChange(code, true);
    } catch {
      toast.error("Could not generate barcode");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-w-0">
      <div className="flex items-center gap-1.5">
        <input
          value={value || ""}
          onChange={(e) => onChange(e.target.value.trim(), false)}
          onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
          placeholder="Scan or type"
          className={`min-w-0 px-2 border border-slate-200 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500 ${
            compact ? "h-8 w-28 text-xs" : "h-9 flex-1 text-sm"
          }`}
        />
        <button
          type="button"
          onClick={generate}
          disabled={busy}
          title="Generate barcode"
          className="w-8 h-8 shrink-0 flex items-center justify-center rounded-md border border-slate-200 text-blue-600 hover:bg-blue-50 disabled:opacity-50"
        >
          <Wand2 className="w-3.5 h-3.5" />
        </button>
        {showPrint && value && (
          <button
            type="button"
            onClick={() => printBarcodeLabel(value, productName)}
            title="Print label"
            className="w-8 h-8 shrink-0 flex items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50"
          >
            <Printer className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
      {!compact && value && value.length >= 6 && (
        <div className="mt-1 overflow-hidden">
          <BarcodeSvg value={value} height={28} />
        </div>
      )}
    </div>
  );
}

/* ---------- Batch No field (manual type / generate) ---------- */
export function BatchNoField({
  value,
  onChange,
  productId,
  compact = false,
  disabled = false,
}) {
  const [busy, setBusy] = useState(false);

  const generate = async () => {
    try {
      setBusy(true);
      const q = isValidObjectId(productId) ? `?productId=${productId}` : "";
      const res = await api.get(`/batch/generate-batch-no${q}`);
      const no = res?.data?.batchNo;
      if (!no) throw new Error("no batch no");
      onChange(no);
    } catch {
      toast.error("Could not generate batch number");
    } finally {
      setBusy(false);
    }
  };

  const invalid = Boolean(value?.trim()) && !isValidBatchNo(value);

  return (
    <div className="min-w-0">
      <div className="flex items-center gap-1.5 min-w-0">
        <input
          value={value || ""}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
          placeholder="Enter batch no"
          maxLength={50}
          disabled={disabled}
          className={`min-w-0 px-2 border rounded-md bg-white focus:outline-none focus:ring-1 disabled:bg-slate-100 ${
            invalid
              ? "border-red-400 focus:ring-red-400"
              : "border-slate-200 focus:ring-blue-500"
          } ${compact ? "h-8 w-32 text-xs" : "h-9 flex-1 text-sm"}`}
        />
        <button
          type="button"
          onClick={generate}
          disabled={busy || disabled}
          title="Generate batch number"
          className="w-8 h-8 shrink-0 flex items-center justify-center rounded-md border border-slate-200 text-blue-600 hover:bg-blue-50 disabled:opacity-50"
        >
          <Wand2 className="w-3.5 h-3.5" />
        </button>
      </div>
      {invalid && (
        <p className="text-[10.5px] text-red-500 mt-0.5">
          {BATCH_NO_FORMAT_MSG}
        </p>
      )}
    </div>
  );
}

/* ---------- Scan box (always works, even when focus is elsewhere in the page) ---------- */
export function BarcodeScanInput({ onScan, placeholder = "Scan barcode…" }) {
  const [value, setValue] = useState("");
  const ref = useRef(null);

  const submit = () => {
    const code = value.trim();
    if (!code) return;
    onScan(code);
    setValue("");
    ref.current?.focus();
  };

  return (
    <div className="relative">
      <ScanBarcode className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-blue-500 pointer-events-none" />
      <input
        ref={ref}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            submit();
          }
        }}
        placeholder={placeholder}
        className="w-full h-9 pl-8 pr-2 text-sm border border-blue-200 bg-blue-50/40 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400"
      />
    </div>
  );
}

/* ---------- Batch dropdown for a sale line ---------- */
export function BatchSelect({ productId, value, onChange }) {
  const [batches, setBatches] = useState([]);
  const [loading, setLoading] = useState(false);
  const { isStockEnabled } = useAuth();

  useEffect(() => {
    if (!isValidObjectId(productId)) return;
    let alive = true;
    setLoading(true);
    const q = value ? `?include=${value}` : "";
    api
      .get(`/batch/product/${productId}${q}`)
      .then((res) => alive && setBatches(res?.data || []))
      .catch(() => {})
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId]);

  if (!batches.length) {
    return (
      <span className="text-[11px] text-slate-400">
        {loading ? "Loading batches…" : "No batch stock"}
      </span>
    );
  }

  return (
    <select
      value={value || ""}
      onChange={(e) =>
        onChange(batches.find((b) => b._id === e.target.value) || null)
      }
      className="h-7 max-w-[260px] text-[11px] border border-slate-200 rounded-md px-1 bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
    >
      <option value="">Select batch</option>
      {batches.map((b) => (
        <option key={b._id} value={b._id} disabled={b.isExpired}>
          {b.batchNo}
          {isStockEnabled ? ` · Qty ${b.quantity}` : ""}
          {b.expiryDate ? ` · Exp ${formatDate(b.expiryDate)}` : ""}
          {b.isExpired ? " (expired)" : ""}
        </option>
      ))}
    </select>
  );
}

/* ---------- Purchase: existing batch pick korar dropdown (optional) ---------- */
export function ExistingBatchPicker({ productId, value, onPick }) {
  const [batches, setBatches] = useState([]);
  const { isStockEnabled } = useAuth();

  useEffect(() => {
    if (!isValidObjectId(productId)) return;
    let alive = true;
    api
      .get(`/batch/product/${productId}`, { params: { all: "true" } })
      .then((res) => alive && setBatches(res?.data || []))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [productId]);

  if (!batches.length)
    return <span className="text-[11px] text-slate-400">No batch yet</span>;

  return (
    <select
      value={batches.find((b) => b.batchNo === value)?._id || ""}
      onChange={(e) => {
        const b = batches.find((x) => x._id === e.target.value);
        if (!b) return onPick({ batchNo: "", mfgDate: "", expiryDate: "" });
        onPick({
          batchNo: b.batchNo,
          mfgDate: toDateInput(b.mfgDate),
          expiryDate: toDateInput(b.expiryDate),
        });
      }}
      className="h-8 max-w-[220px] text-xs border border-slate-200 rounded-md px-1 bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
    >
      <option value="">New batch</option>
      {batches.map((b) => (
        <option key={b._id} value={b._id} disabled={b.isExpired}>
          {b.batchNo}
          {isStockEnabled ? ` · Qty ${b.quantity}` : ""}
          {b.expiryDate ? ` · Exp ${formatDate(b.expiryDate)}` : ""}
        </option>
      ))}
    </select>
  );
}

/* ---------- Purchase: typeable batch no with existing batch suggestions ---------- */
export function BatchNoSuggestInput({
  GenerateIcon = Wand2,
  value,
  productId,
  renameFrom = "",
  onType,
  onSelect,
}) {
  const [batches, setBatches] = useState([]);
  const [open, setOpen] = useState(false);
  const [filtering, setFiltering] = useState(false);
  const [active, setActive] = useState(-1);
  const [pos, setPos] = useState({ top: 0, left: 0, width: 0 });
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);
  const typedRef = useRef(false);
  const { isStockEnabled } = useAuth();

  useEffect(() => {
    setBatches([]);
    if (!isValidObjectId(productId)) return;
    let alive = true;
    api
      .get(`/batch/product/${productId}`, { params: { all: "true" } })
      .then((res) => alive && setBatches(res?.data || []))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [productId]);

  const typed = (value || "").trim();
  const query = typed.toLowerCase();

  const exact =
    batches.find((b) => b.batchNo === typed) ||
    batches.find((b) => b.batchNo.toLowerCase() === query);

  const suggestions = filtering
    ? batches.filter((b) => b.batchNo.toLowerCase().startsWith(query))
    : batches;

  const showList =
    open && filtering && Boolean(query) && suggestions.length > 0;
  const invalid = Boolean(typed) && !isValidBatchNo(typed);
  const willRename = Boolean(renameFrom && typed && !exact);

  // Portal + fixed position, so the table's overflow does not clip the list
  useEffect(() => {
    if (!open) return;
    const update = () => {
      const r = inputRef.current?.getBoundingClientRect();
      if (r) {
        setPos({
          top: r.bottom + 4,
          left: r.left,
          width: Math.max(r.width, 240),
        });
      }
    };
    update();
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [open]);

  const type = (v) => {
    typedRef.current = true;
    setFiltering(true);
    setOpen(true);
    setActive(-1);
    onType(v);
  };

  const select = (batch) => {
    if (batch.isExpired && batch.batchNo !== value) return;
    typedRef.current = false;
    setOpen(false);
    setActive(-1);
    onSelect(batch);
  };

  const handleBlur = () => {
    setOpen(false);
    // Full batch number typed by hand is treated as selected
    if (typedRef.current && exact) onSelect(exact);
    typedRef.current = false;
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (showList && suggestions[active]) select(suggestions[active]);
      else setOpen(false);
      return;
    }
    if (e.key === "Escape") return setOpen(false);
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;

    e.preventDefault();
    if (!showList) return setOpen(true);
    const step = e.key === "ArrowDown" ? 1 : -1;
    setActive((i) => {
      if (i < 0) return step === 1 ? 0 : suggestions.length - 1;
      return (i + step + suggestions.length) % suggestions.length;
    });
  };

  const generate = async () => {
    try {
      setBusy(true);
      const q = isValidObjectId(productId) ? `?productId=${productId}` : "";
      const res = await api.get(`/batch/generate-batch-no${q}`);
      const no = res?.data?.batchNo;
      if (!no) throw new Error("no batch no");
      typedRef.current = false;
      onType(no);
    } catch {
      toast.error("Could not generate batch number");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-w-0">
      <div className="flex items-center gap-1.5">
        <input
          ref={inputRef}
          value={value || ""}
          onChange={(e) => type(e.target.value)}
          onFocus={() => {
            setFiltering(false);
            setActive(-1);
          }}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          placeholder="Type batch no"
          maxLength={50}
          autoComplete="off"
          className={`h-8 w-48 min-w-0 px-2 text-xs border rounded-md bg-white focus:outline-none focus:ring-1 ${
            invalid
              ? "border-red-400 focus:ring-red-400"
              : "border-slate-200 focus:ring-blue-500"
          }`}
        />
        <button
          type="button"
          onClick={generate}
          disabled={busy}
          title="Generate batch number"
          className="w-8 h-8 shrink-0 flex items-center justify-center rounded-md border border-slate-200 text-blue-600 hover:bg-blue-50 disabled:opacity-50"
        >
          <GenerateIcon className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* {invalid ? (
        <p className="text-[10.5px] text-red-500 mt-0.5">
          {BATCH_NO_FORMAT_MSG}
        </p>
      ) : willRename ? (
        <p className="text-[10px] font-medium text-amber-600 mt-0.5">
          {renameFrom} will be renamed to {typed}
        </p>
      ) : typed ? (
        <p
          className={`text-[10px] font-medium mt-0.5 ${
            exact ? "text-blue-600" : "text-emerald-600"
          }`}
        >
          {exact ? "Existing batch" : "New batch"}
        </p>
      ) : null} */}

      {showList &&
        createPortal(
          <div
            style={{ position: "fixed", ...pos, zIndex: 9999 }}
            className="max-h-52 overflow-y-auto bg-white border border-slate-200 rounded-lg shadow-xl"
          >
            {suggestions.map((b, i) => (
              <button
                key={b._id}
                type="button"
                ref={(el) => {
                  if (i === active) el?.scrollIntoView({ block: "nearest" });
                }}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActive(i)}
                onClick={() => select(b)}
                className={`w-full px-3 py-1.5 text-left border-b border-slate-50 last:border-0 ${
                  i === active ? "bg-blue-50" : "bg-white"
                } ${b.isExpired ? "opacity-50 cursor-not-allowed" : ""}`}
              >
                <span className="block text-xs font-semibold text-slate-800">
                  {b.batchNo}
                </span>
                <span className="block text-[10px] text-slate-400">
                  {isStockEnabled ? `Qty ${b.quantity}` : ""}
                  {b.expiryDate ? ` · Exp ${formatDate(b.expiryDate)}` : ""}
                  {b.isExpired ? " (expired)" : ""}
                </span>
              </button>
            ))}
          </div>,
          document.body,
        )}
    </div>
  );
}
