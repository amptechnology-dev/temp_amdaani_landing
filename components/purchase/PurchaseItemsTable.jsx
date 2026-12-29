"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { BarcodeField, BatchNoSuggestInput, ExpiryBadge } from "../batch/BatchWidgets";
import { CategorySection, UnitSection } from "../../components/invoice/AddItemFormModal";
import { useAuth } from "../../context/AuthContext";
import ProductNameInput from "./ProductNameInput";

const box = "w-full h-9 px-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30";
const clean = (v) => v.replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1");
const money = (v) => `₹${Number(v || 0).toFixed(2)}`;

const Field = ({ label, className = "", children }) => (
  <div className={`min-w-0 ${className}`}>
    <span className="block mb-0.5 text-[10px] font-semibold uppercase text-slate-400">{label}</span>
    {children}
  </div>
);

const GstToggle = ({ value, onChange }) => (
  <button
    type="button"
    onClick={() => onChange(!value)}
    className={`mt-1 w-full rounded-md py-0.5 text-[10px] font-bold ring-1 ${
      value ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-amber-50 text-amber-700 ring-amber-200"
    }`}
  >
    {value ? "Including GST" : "Excluding GST"}
  </button>
);

const WithType = ({ value, type, onValue, onType, onBlur }) => (
  <div className="flex gap-1">
    <input inputMode="decimal" value={value} onChange={(e) => onValue(clean(e.target.value))} onBlur={onBlur} className={box} />
    <button type="button" onClick={() => onType(type === "percentage" ? "amount" : "percentage")} className="w-8 shrink-0 rounded-lg border border-slate-200 text-xs font-bold">
      {type === "percentage" ? "%" : "₹"}
    </button>
  </div>
);

export default function PurchaseItemsTable({
  items, products, isMrpEnabled, isBatchEnabled, isBarcodeEnabled, isEditMode,
  typeLineName, bindLineProduct, onUpdate, onRemove, addToCart, addNewLine,
  onBatchType, onBatchSelect,
}) {
  const { isStockEnabled } = useAuth();
  const [search, setSearch] = useState("");

  return (
    <div className="p-3 space-y-3">
      {items.map((item, i) => {
        const product = products.find((p) => String(p._id) === String(item.product ?? item._id));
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
          <div key={item._id} className="rounded-xl border border-slate-200 bg-slate-50/50">
            <div className="flex items-center gap-2 px-3 py-1.5 border-b border-slate-200">
              <span className="text-xs font-bold text-slate-400">#{i + 1}</span>
              {isNew && (
                <select value={item.type || "product"} onChange={(e) => set("type", e.target.value)} className="text-xs rounded-md border border-emerald-200 bg-emerald-50 text-emerald-700">
                  <option value="product">New Product</option>
                  <option value="service">New Service</option>
                </select>
              )}
              {isStockEnabled && !isService && stock != null && (
                <span className="text-[11px] text-slate-500">Stock: {Number(stock)}</span>
              )}
              <span className="ml-auto hidden sm:inline text-[11px] text-slate-500">
                Taxable {money(item.taxableValue)} + GST {money(item.gstAmount)}
              </span>
              <span className="ml-auto sm:ml-2 text-sm font-extrabold text-blue-600">{money(item.total)}</span>
              <button type="button" onClick={() => onRemove(item._id)} aria-label="Remove item" className="text-rose-400 hover:text-rose-600">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 p-3 items-start">
              <Field label="Item Name" className="col-span-2">
                <ProductNameInput value={item.name} products={products} onType={(v) => typeLineName(item._id, v)} onSelect={(p) => bindLineProduct(item._id, p)} />
              </Field>

              {batchOn && (
                <>
                  {isBarcodeEnabled && (
                    <Field label="Barcode" className="col-span-2">
                      <BarcodeField compact value={item.barcode} productName={item.name} onChange={(v) => set("barcode", v)} />
                    </Field>
                  )}
                  <Field label="Batch No">
                    <BatchNoSuggestInput
                      value={item.batchNo}
                      productId={item.product}
                      renameFrom={isEditMode && item.product === item.originalProduct ? item.originalBatchNo : ""}
                      onType={(v) => onBatchType(item, v)}
                      onSelect={(b) => onBatchSelect(item, b)}
                    />
                  </Field>
                  <Field label="Mfg Date">
                    <input type="date" value={item.mfgDate || ""} onChange={(e) => set("mfgDate", e.target.value)} className={box} />
                  </Field>
                  <Field label="Expiry Date">
                    <input type="date" value={item.expiryDate || ""} min={item.mfgDate || undefined} onChange={(e) => set("expiryDate", e.target.value)} className={box} />
                    <ExpiryBadge expiryDate={item.expiryDate} />
                  </Field>
                </>
              )}

              <Field label="Quantity">
                <input {...decimal("qty")} onBlur={(e) => set("qty", Math.round((parseFloat(e.target.value) || 1) * 1000) / 1000)} />
              </Field>

              {isNew ? (
                <>
                  <div className="col-span-2"><UnitSection value={item.unit} onChange={(v) => set("unit", v)} /></div>
                  <div className="col-span-2"><CategorySection value={item.category} onChange={(v) => set("category", v)} /></div>
                </>
              ) : (
                <>
                  <Field label="Unit"><p className="h-9 leading-9 text-sm">{item.unit || "PCS"}</p></Field>
                  <Field label="Category">
                    <p className="h-9 leading-9 text-sm truncate">{/^[a-f\d]{24}$/i.test(category) ? "-" : category || "-"}</p>
                  </Field>
                </>
              )}

              <Field label="HSN Code">
                <input value={item.hsn || ""} onChange={(e) => set("hsn", e.target.value)} className={box} />
              </Field>
              {isMrpEnabled && <Field label="MRP"><input {...decimal("mrp")} /></Field>}

              <Field label="Purchase Rate">
                <input {...decimal("costPrice")} />
                <GstToggle value={item.isPurchaseTaxInclusive} onChange={(v) => set("isPurchaseTaxInclusive", v)} />
              </Field>
              <Field label="Discount">
                <WithType
                  value={item.purchaseDiscount ?? 0}
                  type={item.purchaseDiscountType}
                  onValue={(v) => set("purchaseDiscount", v)}
                  onType={(v) => set("purchaseDiscountType", v)}
                  onBlur={(e) => set("purchaseDiscount", parseFloat(e.target.value) || 0)}
                />
              </Field>
              <Field label="GST Rate %">
                <input {...decimal("gstRate")} onBlur={(e) => set("gstRate", Math.min(parseFloat(e.target.value) || 0, 100))} />
              </Field>

              {showSale && (
                <>
                  <Field label="Selling Rate">
                    <input inputMode="decimal" className={box} value={item.saleSellingPrice ?? ""} placeholder={String(product?.sellingPrice ?? 0)} onChange={(e) => set("saleSellingPrice", clean(e.target.value))} />
                    <GstToggle value={item.saleIsTaxInclusive ?? Boolean(product?.isTaxInclusive)} onChange={(v) => set("saleIsTaxInclusive", v)} />
                  </Field>
                  <Field label="Sale GST %">
                    <input inputMode="decimal" className={box} value={item.saleGstRate ?? ""} placeholder={String(product?.gstRate ?? 0)} onChange={(e) => set("saleGstRate", clean(e.target.value))} />
                  </Field>
                  <Field label="Sell Discount">
                    <WithType value={item.saleDiscountValue ?? ""} type={item.saleDiscountType} onValue={(v) => set("saleDiscountValue", v)} onType={(v) => set("saleDiscountType", v)} />
                  </Field>
                </>
              )}
            </div>
          </div>
        );
      })}

      <div className="rounded-xl border border-dashed border-blue-200 bg-blue-50/40 p-2">
        <ProductNameInput
          value={search}
          products={products}
          placeholder="Search or add a product"
          onType={setSearch}
          onSelect={(p) => { addToCart(p); setSearch(""); }}
          onCommit={(name) => { addNewLine(name); setSearch(""); }}
        />
      </div>
    </div>
  );
}