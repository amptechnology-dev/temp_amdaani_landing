"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export default function ProductNameInput({
  value,
  products,
  onType,
  onSelect,
  onCommit,
  stacked = false,
  placeholder = "Type product name",
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [pos, setPos] = useState({ top: 0, left: 0, width: 280 });
  const inputRef = useRef(null);
  const dirtyRef = useRef(false);
  const Field = stacked ? "textarea" : "input";
  const displayValue = stacked ? (value || "").replace(/\s/g, "\n") : value || "";

  useLayoutEffect(() => {
    if (!stacked) return;
    const field = inputRef.current;
    const resize = () => {
      field.style.height = "auto";
      field.style.height = field.scrollHeight + "px";
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(field.parentElement);
    return () => observer.disconnect();
  }, [stacked, displayValue]);

  const text = (value || "").trim();
  const query = text.toLowerCase();
  const exact = products.find((p) => p.name?.trim().toLowerCase() === query);
  const list = query
    ? products.filter((p) => p.name?.toLowerCase().includes(query)).slice(0, 20)
    : [];

  useEffect(() => {
    if (!open) return;
    const update = () => {
      const r = inputRef.current?.getBoundingClientRect();
      if (r) {
        setPos({
          top: r.bottom + 4,
          left: r.left,
          width: Math.max(r.width, 280),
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
  }, [open, displayValue]);

  const select = (product) => {
    dirtyRef.current = false;
    setOpen(false);
    setActive(-1);
    onSelect(product);
  };

  const commit = () => {
    setOpen(false);
    if (!dirtyRef.current || !text) return;
    dirtyRef.current = false;
    if (exact) onSelect(exact);
    else onCommit?.(text);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (open && list[active]) select(list[active]);
      else commit();
    } else if (e.key === "Escape") {
      setOpen(false);
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((i) =>
        list.length
          ? (Math.max(i, step === 1 ? -1 : 0) + step + list.length) %
            list.length
          : -1,
      );
    }
  };

  return (
    <>
      <Field
        ref={inputRef}
        value={displayValue}
        rows={stacked ? 1 : undefined}
        aria-label={stacked ? "Item name" : undefined}
        onChange={(e) => {
          dirtyRef.current = true;
          setOpen(true);
          setActive(-1);
          const field = e.target;
          if (stacked) {
            const { selectionStart, selectionEnd } = field;
            field.value = field.value.replace(/\s/g, "\n");
            field.setSelectionRange(selectionStart, selectionEnd);
          }
          onType(stacked ? field.value.replace(/\n/g, " ") : field.value);
        }}
        onBlur={commit}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        autoComplete="off"
        className={stacked ? "w-full resize-none overflow-hidden rounded focus:ring-1 focus:ring-blue-500 focus:outline-none" : "w-full min-w-[200px] h-8 px-2 text-sm border border-slate-200 rounded-md bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"}
      />
      {open &&
        (list.length > 0 || (text && !exact)) &&
        createPortal(
          <div
            style={{ position: "fixed", ...pos, zIndex: 9999 }}
            className="max-h-60 overflow-y-auto bg-white border border-slate-200 rounded-lg shadow-xl"
          >
            {list.map((p, i) => (
              <button
                key={p._id}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActive(i)}
                onClick={() => select(p)}
                className={`w-full flex justify-between gap-3 px-3 py-2 text-left text-sm ${
                  i === active ? "bg-blue-50" : ""
                }`}
              >
                <span className="truncate">{p.name}</span>
                <span className="shrink-0 text-xs text-slate-400">
                  ₹{Number(p.costPrice || 0).toFixed(2)}
                </span>
              </button>
            ))}
            {text && !exact && (
              <p className="px-3 py-2 text-xs font-medium text-emerald-600 border-t border-slate-100">
                "{text}" will be added as a new product
              </p>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
