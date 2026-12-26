"use client";

import { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { PackageSearch, Plus } from "lucide-react";
import { useAuth } from "../../context/AuthContext";

const LIST_WIDTH = 460;
const LIST_HEIGHT = 360;

const formatQty = (n) =>
  Number(n || 0)
    .toFixed(3)
    .replace(/\.?0+$/, "");

const money = (n) => `₹${Number(n || 0).toFixed(2)}`;

const purchaseRateLabel = (p) => {
  const gst = Number(p?.purchaseGstRate ?? 0);
  const incl = Boolean(p?.isPurchaseTaxInclusive);
  return `${money(p?.costPrice)}${gst > 0 ? ` (${incl ? "Inc." : "Exc."} GST ${gst}%)` : ""}`;
};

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

export default function ProductCombobox({
  products = [],
  onSelect,
  onCreateNew,
  onRefresh,
  showPurchaseRate = false,
  mode = "sale", // "sale" | "purchase"
}) {
  const { isMrpEnabled } = useAuth();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({});
  const [highlightIndex, setHighlightIndex] = useState(-1);
  const inputRef = useRef(null);
  const dropdownRef = useRef(null);
  const itemRefs = useRef([]);

  // wider than the input, always kept inside the screen
  const updatePosition = () => {
    if (!inputRef.current) return;
    const rect = inputRef.current.getBoundingClientRect();
    const width = Math.min(
      Math.max(rect.width, LIST_WIDTH),
      window.innerWidth - 16,
    );
    const left = Math.max(
      8,
      Math.min(rect.left, window.innerWidth - width - 8),
    );
    const below = window.innerHeight - rect.bottom - 12;
    const above = rect.top - 12;
    const openUp = below < 260 && above > below;

    setPosition({
      width,
      left,
      maxHeight: Math.min(LIST_HEIGHT, openUp ? above : below),
      ...(openUp
        ? { bottom: window.innerHeight - rect.top + 4 }
        : { top: rect.bottom + 4 }),
    });
  };

  useEffect(() => {
    if (!open) return;
    updatePosition();
    window.addEventListener("scroll", updatePosition, true);
    window.addEventListener("resize", updatePosition);
    return () => {
      window.removeEventListener("scroll", updatePosition, true);
      window.removeEventListener("resize", updatePosition);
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

  const q = query.trim().toLowerCase();

  const filtered = (
    q
      ? products.filter(
          (p) =>
            p.name?.toLowerCase().includes(q) ||
            p.hsn?.toLowerCase().includes(q) ||
            p.sku?.toLowerCase().includes(q) ||
            p.barcodes?.some((b) => b.toLowerCase().includes(q)),
        )
      : products
  ).slice(0, 15);

  const exactMatch = products.some((p) => p.name?.toLowerCase().trim() === q);
  const showCreateRow = q && !exactMatch;
  const totalRows = filtered.length + (showCreateRow ? 1 : 0);

  useEffect(() => {
    setHighlightIndex(-1);
  }, [query, open]);

  useEffect(() => {
    if (highlightIndex >= 0) {
      itemRefs.current[highlightIndex]?.scrollIntoView({ block: "nearest" });
    }
  }, [highlightIndex]);

  const reset = () => {
    setQuery("");
    setOpen(false);
    setHighlightIndex(-1);
  };

  const pick = (product) => {
    onSelect(product);
    reset();
  };

  const createNew = () => {
    onCreateNew(query.trim());
    reset();
  };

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
        if (filtered.length === 1) pick(filtered[0]);
      } else if (highlightIndex < filtered.length) {
        pick(filtered[highlightIndex]);
      } else if (showCreateRow) {
        createNew();
      }
    } else if (e.key === "Escape") {
      reset();
    }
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
          onFocus={() => {
            setOpen(true);
            onRefresh?.();
          }}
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
            style={{ position: "fixed", zIndex: 9999, ...position }}
            className="bg-white border border-slate-200 rounded-xl shadow-xl overflow-y-auto"
          >
            {filtered.map((p, idx) => (
              <div
                key={p._id}
                ref={(el) => {
                  itemRefs.current[idx] = el;
                }}
                onMouseEnter={() => setHighlightIndex(idx)}
                onClick={() => pick(p)}
                className={`flex items-start justify-between gap-4 px-3 py-2.5 text-sm cursor-pointer border-b border-slate-100 last:border-0 ${
                  highlightIndex === idx ? "bg-blue-50" : ""
                }`}
              >
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-slate-800 whitespace-normal break-words leading-snug">
                    {p.name}
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    HSN: {p.hsn?.trim() || "-"} · {p.unit || "Pcs"}
                    {isMrpEnabled && (
                      <span className="font-semibold text-slate-600">
                        {" "}
                        · MRP: {Number(p.mrp) > 0 ? money(p.mrp) : "-"}
                      </span>
                    )}
                  </p>
                  {showPurchaseRate && (
                    <p className="text-[11px] font-medium text-amber-700">
                      Purchase: {purchaseRateLabel(p)}
                    </p>
                  )}
                </div>
                <div className="text-right shrink-0 space-y-1">
                  <span className="text-blue-600 font-semibold text-xs block">
                    {money(mode === "purchase" ? p.costPrice : p.sellingPrice)}
                  </span>
                  {p.type !== "service" && (
                    <StockBadge stock={p.currentStock} />
                  )}
                </div>
              </div>
            ))}

            {filtered.length === 0 && !q && (
              <p className="text-xs text-slate-400 text-center py-4">
                Start typing to search products
              </p>
            )}

            {showCreateRow && (
              <button
                type="button"
                ref={(el) => {
                  itemRefs.current[filtered.length] = el;
                }}
                onMouseEnter={() => setHighlightIndex(filtered.length)}
                onClick={createNew}
                className={`w-full flex items-center gap-2 px-3 py-2.5 text-sm font-medium text-left text-blue-600 border-t border-slate-100 ${
                  highlightIndex === filtered.length ? "bg-blue-50" : ""
                }`}
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span className="break-words min-w-0">
                  Create "{query.trim()}" as new product
                </span>
              </button>
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}
