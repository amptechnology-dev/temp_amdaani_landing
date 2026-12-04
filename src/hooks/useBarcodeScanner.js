"use client";

import { useEffect, useRef } from "react";

export default function useBarcodeScanner(
  onScan,
  { enabled = true, minLength = 4, maxGapMs = 80 } = {},
) {
  const cbRef = useRef(onScan);
  useEffect(() => {
    cbRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    if (!enabled) return;
    let buffer = "";
    let last = 0;

    const onKeyDown = (e) => {
      const el = e.target;
      const typing =
        el &&
        (["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName) ||
          el.isContentEditable);
      if (typing) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const now = Date.now();
      if (now - last > maxGapMs) buffer = ""; // human typing is slow → reset
      last = now;

      if (e.key === "Enter") {
        if (buffer.length >= minLength) {
          e.preventDefault();
          const code = buffer;
          buffer = "";
          cbRef.current?.(code);
        }
        buffer = "";
        return;
      }
      if (e.key.length === 1) buffer += e.key;
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [enabled, minLength, maxGapMs]);
}