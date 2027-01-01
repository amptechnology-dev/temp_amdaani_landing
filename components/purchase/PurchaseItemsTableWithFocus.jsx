"use client";

import { useEffect, useRef } from "react";
import PurchaseItemsTable from "./PurchaseItemsTable";

const FIELDS =
  "input:not([type=hidden]):not([disabled]):not([readonly]), select:not([disabled])";

export default function PurchaseItemsTableWithFocus(props) {
  const { items, addToCart, addNewLine } = props;
  const containerRef = useRef(null);
  const pendingRef = useRef(null);
  const lineFieldRef = useRef(new Map()); // lineId -> oi line-er first field

  const getFields = () =>
    Array.from(containerRef.current?.querySelectorAll(FIELDS) || []).filter(
      (el) => el.getClientRects().length > 0, // hidden field bad
    );

  // add korar AGE snapshot: kon field ar kon line already ache
  const remember = (productId) => {
    pendingRef.current = {
      productId,
      fields: new Set(getFields()),
      lineIds: new Set(items.map((i) => i._id)),
    };
  };

  const handleAddToCart = (product) => {
    remember(String(product._id));
    addToCart(product);
  };

  const handleAddNewLine = (name, extra) => {
    remember(null);
    addNewLine(name, extra);
  };

  useEffect(() => {
    if (!pendingRef.current) return;

    // Search box nijer focus ferot nile, tar pore amra focus korbo
    const timer = setTimeout(() => {
      const pending = pendingRef.current;
      if (!pending) return;
      pendingRef.current = null;

      const newLine = items.find((i) => !pending.lineIds.has(i._id));
      let target;

      if (newLine) {
        target = getFields().find((el) => !pending.fields.has(el));
        if (target) lineFieldRef.current.set(newLine._id, target);
      } else {
        // same product abar select: sudhu qty bare, oi line-ei focus
        const line = [...items]
          .reverse()
          .find((i) => i.product === pending.productId);
        target = lineFieldRef.current.get(line?._id);
      }

      if (target?.isConnected) {
        target.focus();
        target.select?.();
      }
    }, 80);

    return () => clearTimeout(timer);
  }, [items]);

  return (
    <div ref={containerRef}>
      <PurchaseItemsTable
        {...props}
        addToCart={handleAddToCart}
        addNewLine={handleAddNewLine}
      />
    </div>
  );
}