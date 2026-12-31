"use client";

import "@fontsource-variable/roboto-condensed";
import styles from "./PurchaseItemsTable.module.css";
import { Fragment, useRef, useState } from "react";
import {
  Minus,
  CirclePlus,
  Layers,
  CalendarDays,
  Tag,
  RefreshCw,
} from "lucide-react";
import {
  BarcodeField,
  BatchNoSuggestInput,
  ExpiryBadge,
} from "../batch/BatchWidgets";
import {
  CategorySection,
  UnitSection,
} from "../../components/invoice/AddItemFormModal";
import { useAuth } from "../../context/AuthContext";
import ProductNameInput from "./ProductNameInput";

const box =
  "w-full min-w-14 h-9 px-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30";
const clean = (v) => v.replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1");
const money = (v) => `₹${Number(v || 0).toFixed(2)}`;

const Field = ({ label, children }) => <td aria-label={label}>{children}</td>;

const GstToggle = ({ value, onChange }) => (
  <select
    aria-label="Tax type"
    value={value ? "inclusive" : "exclusive"}
    onChange={(e) => onChange(e.target.value === "inclusive")}
    className="h-9 rounded-lg border border-amber-300 bg-amber-50 px-1 text-xs font-semibold"
  >
    <option value="exclusive">Excl</option>
    <option value="inclusive">Incl</option>
  </select>
);

const WithType = ({ value, type, onValue, onType, onBlur }) => (
  <div className="flex gap-1">
    <input
      inputMode="decimal"
      value={value}
      onChange={(e) => onValue(clean(e.target.value))}
      onBlur={onBlur}
      className={box}
    />
    <button
      type="button"
      onClick={() => onType(type === "percentage" ? "amount" : "percentage")}
      className="w-8 shrink-0 rounded-lg border border-slate-200 text-xs font-bold"
    >
      {type === "percentage" ? "%" : "₹"}
    </button>
  </div>
);

export default function PurchaseItemsTable({
  items,
  products,
  isMrpEnabled,
  isBatchEnabled,
  isBarcodeEnabled,
  isEditMode,
  typeLineName,
  bindLineProduct,
  onUpdate,
  onRemove,
  addToCart,
  addNewLine,
  onBatchType,
  onBatchSelect,
}) {
  const { isStockEnabled } = useAuth();
  const [search, setSearch] = useState("");
  // Relative widths keep the header and item rows aligned as optional fields change.
  const defaults = [
    50,
    ...(isBatchEnabled
      ? [...(isBarcodeEnabled ? [130] : []), 124, 91, 93]
      : []),
    64,
    65,
    71,
    ...(isMrpEnabled ? [69] : []),
    80,
    58,
    75,
    51,
    76,
    58,
    50,
    59,
    68,
  ];
  const [sizes, setSizes] = useState({});
  const drag = useRef(null);
  const layout = defaults.join(",");
  const widths = sizes[layout] || defaults;
  const unit = isBatchEnabled ? (isBarcodeEnabled ? 5 : 4) : 1;
  const purchase = unit + (isMrpEnabled ? 4 : 3);
  const totalWidth = widths.reduce((sum, width) => sum + width, 0);

  function divider(index, label) {
    const resize = (initial, delta) => {
      const next = [...initial];
      const change = Math.max(
        defaults[index] * 0.55 - initial[index],
        Math.min(delta, initial[index + 1] - defaults[index + 1] * 0.55),
      );
      next[index] += change;
      next[index + 1] -= change;
      setSizes((current) => ({ ...current, [layout]: next }));
    };
    return (
      <span
        role="separator"
        aria-orientation="vertical"
        aria-label={`Resize ${label} column`}
        aria-valuenow={Math.round((widths[index] / totalWidth) * 1000) / 10}
        title="Drag to resize · Double-click to reset all columns"
        tabIndex={0}
        className={styles.divider}
        onPointerDown={(event) => {
          if (event.button !== 0 || !event.isPrimary) return;
          const handle = event.currentTarget;
          handle.setPointerCapture(event.pointerId);
          drag.current = {
            x: event.clientX,
            widths,
            scale:
              totalWidth /
              handle.closest("table").getBoundingClientRect().width,
          };
        }}
        onPointerMove={(event) => {
          const start = drag.current;
          if (start && event.currentTarget.hasPointerCapture(event.pointerId)) {
            resize(start.widths, (event.clientX - start.x) * start.scale);
          }
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
        onDoubleClick={() => setSizes({})}
        onKeyDown={(event) => {
          if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
          event.preventDefault();
          resize(widths, event.key === "ArrowLeft" ? -5 : 5);
        }}
      />
    );
  }

  return (
    <div className="min-w-0 pl-1 pr-4 py-3">
      <div className={styles.sheet}>
        <table className="w-full border-separate border-spacing-0 text-center text-xs text-slate-900">
          <colgroup>
            {widths.map((width, index) => (
              <col
                key={index}
                style={{ width: `${(width / totalWidth) * 100}%` }}
              />
            ))}
          </colgroup>
          <thead className="bg-gradient-to-b from-blue-800 to-blue-600 text-white [&_th]:border-r [&_th]:border-white/30 [&_th]:px-2 [&_th]:py-2.5">
            <tr>
              <th rowSpan={2}>
                Qty <span className="text-red-300">*</span>
                {divider(0, "Qty")}
              </th>
              {isBatchEnabled && (
                <>
                  {isBarcodeEnabled && (
                    <th rowSpan={2} className="min-w-48">
                      Barcode{divider(1, "Barcode")}
                    </th>
                  )}
                  <th rowSpan={2} className="min-w-36">
                    <Layers />
                    Batch No{divider(unit - 3, "Batch No")}
                  </th>
                  <th rowSpan={2}>
                    <CalendarDays />
                    Mfg Date{divider(unit - 2, "Mfg Date")}
                  </th>
                  <th rowSpan={2}>
                    <CalendarDays />
                    Expiry Date{divider(unit - 1, "Expiry Date")}
                  </th>
                </>
              )}
              <th colSpan={isMrpEnabled ? 4 : 3}>Product Details</th>
              <th colSpan={3}>Pricing &amp; Tax (Purchase)</th>
              <th rowSpan={2}>
                <Tag />
                GST %{divider(purchase + 3, "GST %")}
              </th>
              <th colSpan={4}>Pricing &amp; Tax (Selling)</th>
              <th rowSpan={2}>Total</th>
            </tr>
            <tr className="[&_th]:border-t">
              <th className="min-w-24">Unit{divider(unit, "Unit")}</th>
              <th className="min-w-28">
                Category{divider(unit + 1, "Category")}
              </th>
              <th className="min-w-24">
                HSN Code{divider(unit + 2, "HSN Code")}
              </th>
              {isMrpEnabled && <th>MRP{divider(unit + 3, "MRP")}</th>}
              <th>Purchase Rate{divider(purchase, "Purchase Rate")}</th>
              <th>
                Tax Type
                <br />
                (GST){divider(purchase + 1, "purchase tax")}
              </th>
              <th>Discount{divider(purchase + 2, "Discount")}</th>
              <th>Selling Rate{divider(purchase + 4, "Selling Rate")}</th>
              <th>
                Tax Type
                <br />
                (GST){divider(purchase + 5, "selling tax")}
              </th>
              <th>Sale GST %{divider(purchase + 6, "Sale GST %")}</th>
              <th>Sell Disc.{divider(purchase + 7, "Sell Disc.")}</th>
            </tr>
          </thead>
          <tbody className="[&_td]:border-r [&_td]:border-slate-200 [&_td]:p-1.5 [&_tr+tr_td]:border-t [&_td>div>label]:sr-only">
            {items.map((item, i) => {
              const product = products.find(
                (p) => String(p._id) === String(item.product ?? item._id),
              );
              const isService = (item.type || product?.type) === "service";
              const batchOn = isBatchEnabled && !isService;
              const isNew = !item.product;
              const showSale = batchOn ? !item.isExistingBatch : isNew;
              const set = (k, v) => onUpdate(item._id, k, v);
              const decimal = (k) => ({
                inputMode: "decimal",
                className: box,
                value: item[k] ?? 0,
                onChange: (e) => set(k, clean(e.target.value)),
                onBlur: (e) => set(k, parseFloat(e.target.value) || 0),
              });
              const stock = product?.currentStock ?? item.currentStock;
              const category = product?.category?.name || product?.category;

              return (
                <Fragment key={item._id}>
                  <tr className={styles.nameRow}>
                    <td colSpan={widths.length}>
                      <div className={styles.itemName}>
                        <strong>{i + 1}.</strong>
                        <ProductNameInput
                          multiline
                          placeholder="Item name"
                          value={item.name}
                          products={products}
                          onType={(v) => typeLineName(item._id, v)}
                          onSelect={(p) => bindLineProduct(item._id, p)}
                        />

                        {isStockEnabled && !isService && stock != null && (
                          <span className="text-[11px] text-slate-500">
                            Stock: {Number(stock)}
                          </span>
                        )}
                        {isNew && (
                          <select
                            value={item.type || "product"}
                            onChange={(e) => set("type", e.target.value)}
                            className="text-xs rounded-md border border-emerald-200 bg-emerald-50 text-emerald-700"
                          >
                            <option value="product">New Product</option>
                            <option value="service">New Service</option>
                          </select>
                        )}
                      </div>
                    </td>
                  </tr>
                  <tr className="bg-white hover:bg-blue-50/30">
                    <Field label="Quantity">
                      <input
                        {...decimal("qty")}
                        onBlur={(e) =>
                          set(
                            "qty",
                            Math.round(
                              (parseFloat(e.target.value) || 1) * 1000,
                            ) / 1000,
                          )
                        }
                      />
                    </Field>

                    {batchOn ? (
                      <>
                        {isBarcodeEnabled && (
                          <Field label="Barcode">
                            <BarcodeField
                              compact
                              showPrint={false}
                              value={item.barcode}
                              onChange={(v) => set("barcode", v)}
                            />
                          </Field>
                        )}
                        <Field label="Batch No">
                          <BatchNoSuggestInput
                            GenerateIcon={RefreshCw}
                            value={item.batchNo}
                            productId={item.product}
                            renameFrom={
                              isEditMode &&
                              item.product === item.originalProduct
                                ? item.originalBatchNo
                                : ""
                            }
                            onType={(v) => onBatchType(item, v)}
                            onSelect={(b) => onBatchSelect(item, b)}
                          />
                        </Field>
                        <Field label="Mfg Date">
                          <input
                            type="date"
                            value={item.mfgDate || ""}
                            onChange={(e) => set("mfgDate", e.target.value)}
                            className={box}
                          />
                        </Field>
                        <Field label="Expiry Date">
                          <input
                            type="date"
                            value={item.expiryDate || ""}
                            min={item.mfgDate || undefined}
                            onChange={(e) => set("expiryDate", e.target.value)}
                            className={box}
                          />
                          <ExpiryBadge
                            expiryDate={item.expiryDate}
                            statusOnly
                          />
                        </Field>
                      </>
                    ) : isBatchEnabled ? (
                      <td colSpan={isBarcodeEnabled ? 4 : 3}>-</td>
                    ) : null}

                    {isNew ? (
                      <>
                        <td aria-label="Unit">
                          <UnitSection
                            value={item.unit}
                            onChange={(v) => set("unit", v)}
                          />
                        </td>
                        <td aria-label="Category">
                          <CategorySection
                            value={item.category}
                            onChange={(v) => set("category", v)}
                          />
                        </td>
                      </>
                    ) : (
                      <>
                        <Field label="Unit">
                          <p className="h-9 leading-9 text-sm">
                            {item.unit || "PCS"}
                          </p>
                        </Field>
                        <Field label="Category">
                          <p className="max-w-40 truncate">
                            {/^[a-f\d]{24}$/i.test(category)
                              ? "-"
                              : category || "-"}
                          </p>
                        </Field>
                      </>
                    )}

                    <Field label="HSN Code">
                      <input
                        value={item.hsn || ""}
                        onChange={(e) => set("hsn", e.target.value)}
                        className={box}
                      />
                    </Field>
                    {isMrpEnabled && (
                      <Field label="MRP">
                        <input
                          {...decimal("mrp")}
                          value={item.mrp || ""}
                          placeholder="Optional"
                        />
                      </Field>
                    )}

                    <Field label="Purchase Rate">
                      <input {...decimal("costPrice")} />
                    </Field>
                    <Field label="Purchase Tax">
                      <GstToggle
                        value={item.isPurchaseTaxInclusive}
                        onChange={(v) => set("isPurchaseTaxInclusive", v)}
                      />
                    </Field>
                    <Field label="Purchase Disc.">
                      <WithType
                        value={item.purchaseDiscount ?? 0}
                        type={item.purchaseDiscountType}
                        onValue={(v) => set("purchaseDiscount", v)}
                        onType={(v) => set("purchaseDiscountType", v)}
                        onBlur={(e) =>
                          set(
                            "purchaseDiscount",
                            parseFloat(e.target.value) || 0,
                          )
                        }
                      />
                    </Field>
                    <Field label="GST Rate %">
                      <input
                        {...decimal("gstRate")}
                        onBlur={(e) =>
                          set(
                            "gstRate",
                            Math.min(parseFloat(e.target.value) || 0, 100),
                          )
                        }
                      />
                    </Field>

                    {showSale ? (
                      <>
                        <Field label="Selling Rate">
                          <input
                            inputMode="decimal"
                            className={box}
                            value={item.saleSellingPrice ?? ""}
                            placeholder={String(product?.sellingPrice ?? 0)}
                            onChange={(e) =>
                              set("saleSellingPrice", clean(e.target.value))
                            }
                          />
                        </Field>
                        <Field label="Selling Tax">
                          <GstToggle
                            value={
                              item.saleIsTaxInclusive ??
                              Boolean(product?.isTaxInclusive)
                            }
                            onChange={(v) => set("saleIsTaxInclusive", v)}
                          />
                        </Field>
                        <Field label="Sale GST %">
                          <input
                            inputMode="decimal"
                            className={box}
                            value={item.saleGstRate ?? ""}
                            placeholder={String(product?.gstRate ?? 0)}
                            onChange={(e) =>
                              set("saleGstRate", clean(e.target.value))
                            }
                          />
                        </Field>
                        <Field label="Sell Discount">
                          <WithType
                            value={item.saleDiscountValue ?? ""}
                            type={item.saleDiscountType}
                            onValue={(v) => set("saleDiscountValue", v)}
                            onType={(v) => set("saleDiscountType", v)}
                          />
                        </Field>
                      </>
                    ) : (
                      <td colSpan={4} className="text-slate-400">
                        -
                      </td>
                    )}
                    <td
                      aria-label="Total"
                      className="whitespace-nowrap text-base font-bold text-blue-700"
                      title={`Taxable ${money(item.taxableValue)} + GST ${money(
                        item.gstAmount,
                      )}`}
                    >
                      {Number(item.total || 0).toFixed(2)}
                      <button
                        type="button"
                        className={styles.removeRow}
                        aria-label={`Remove item ${i + 1}: ${item.name || ""}`}
                        title="Remove item"
                        onClick={() => onRemove(item._id)}
                      >
                        <Minus aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className={styles.addBar}>
        <button
          type="button"
          className="flex items-center gap-2 rounded-lg border border-blue-600 bg-white px-4 py-2 text-sm font-bold text-blue-700 hover:bg-blue-100"
          onClick={(e) =>
            e.currentTarget.nextElementSibling.querySelector("input").focus()
          }
        >
          <CirclePlus className="size-4" /> Add Item
        </button>
        <div className={styles.search}>
          <ProductNameInput
            value={search}
            products={products}
            placeholder="Search or add a product"
            onType={setSearch}
            onSelect={(p) => {
              addToCart(p);
              setSearch("");
            }}
            onCommit={(name) => {
              addNewLine(name);
              setSearch("");
            }}
          />
        </div>
      </div>
    </div>
  );
}
