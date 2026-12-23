"use client";

import { useState, useMemo, useRef, useEffect } from "react";
import { toast } from "sonner";
import {
  ArrowLeft,
  Calendar,
  CalendarClock,
  Hash,
  Sparkles,
  UserCircle2,
  UserPlus,
  ShoppingBag,
  Search,
  Phone,
  X,
  Trash2,
  Loader2,
  Save,
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import api from "../../utils/api";
import { useAuth } from "../../context/AuthContext";
import AddItemFormModal from "../invoice/AddItemFormModal";
// Path ta tomar folder structure onujayi thik koro
import {
  currency,
  formatQty,
  StockBadge,
  PurchaseRateInfo,
  showApiError,
  toInputDate,
  inputCls,
  CustomerFormModal,
  InlineProductCombobox,
} from "../orders/NewOrderFormPage";

const labelCls =
  "text-xs font-medium text-slate-500 mb-1 flex items-center gap-1";
const thCls = "font-semibold px-3 py-2.5 border-b border-blue-100";
const tdCls = "px-3 py-1.5 border-b border-slate-100";
const cellInput =
  "h-8 px-2 border border-slate-200 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500 block";

// Digit ar ekta matro decimal point rakhe
const toDecimal = (value) => {
  const [int, ...rest] = value.replace(/[^\d.]/g, "").split(".");
  return rest.length ? `${int}.${rest.join("")}` : int;
};

// Backend er moto same hisab
const lineAmounts = (i) => {
  const net = Number(i.sellingPrice || 0) * Number(i.quantity || 0);
  const rate = Number(i.gstRate || 0) / 100;
  const total = i.isTaxInclusive ? net : net * (1 + rate);
  const base = i.isTaxInclusive ? net / (1 + rate) : net;
  return { base, tax: total - base, total };
};

export default function NewQuotationFormPage({
  customers = [],
  products = [],
  editQuotation = null,
  nextNumber,
  onBack,
  onSaved,
  onCustomerCreated,
  isProforma = false,
}) {
  const isEdit = Boolean(editQuotation);
  const docName = isProforma ? "Proforma Invoice" : "Quotation";
  const { storeSettings } = useAuth();
  // Order er setting tai use hocche
  const showPurchaseRate = Boolean(storeSettings?.showPurchaseRateInOrder);

  // ── state ──
  const [customerId, setCustomerId] = useState(
    String(editQuotation?.customer?._id || editQuotation?.customer || ""),
  );
  const [customerQuery, setCustomerQuery] = useState("");
  const [customerOpen, setCustomerOpen] = useState(false);
  const [showCustomerModal, setShowCustomerModal] = useState(false);
  const [extraCustomers, setExtraCustomers] = useState([]);
  const customerBoxRef = useRef(null);

  const [number, setNumber] = useState(
    editQuotation?.quotationNumber || nextNumber || "",
  );
  const [date, setDate] = useState(
    toInputDate(editQuotation?.quotationDate || new Date()),
  );
  const [validTill, setValidTill] = useState(
    toInputDate(editQuotation?.validTill),
  );

  const [createdProducts, setCreatedProducts] = useState([]);
  const [showProductModal, setShowProductModal] = useState(false);
  const [newItemName, setNewItemName] = useState("");
  const [saving, setSaving] = useState(false);

  const [items, setItems] = useState(() =>
    (editQuotation?.items || []).map((it) => {
      const p = typeof it.product === "object" ? it.product : null;
      const id = String(p?._id || it.product || "");
      const master = products.find((x) => x._id === id);
      return {
        product: id,
        name: it.name || p?.name || master?.name || "Item",
        unit: it.unit || p?.unit || master?.unit || "",
        gstRate: it.gstRate ?? master?.gstRate ?? 0,
        isTaxInclusive: Boolean(it.isTaxInclusive ?? master?.isTaxInclusive),
        productPrice: Number(
          it.productPrice ?? master?.sellingPrice ?? it.sellingPrice ?? 0,
        ),
        sellingPrice: String(it.sellingPrice ?? master?.sellingPrice ?? 0),
        quantity: String(it.quantity ?? 1),
      };
    }),
  );

  // ── customer ──
  const allCustomers = useMemo(() => {
    const ids = new Set(extraCustomers.map((c) => c._id));
    return [...extraCustomers, ...customers.filter((c) => !ids.has(c._id))];
  }, [customers, extraCustomers]);

  const selectedCustomer = useMemo(() => {
    if (!customerId) return null;
    const found = allCustomers.find((c) => c._id === customerId);
    if (found) return found;
    const saved = editQuotation?.customer;
    return saved && typeof saved === "object" ? saved : { _id: customerId };
  }, [customerId, allCustomers, editQuotation]);

  const query = customerQuery.trim();
  const customerSuggestions = allCustomers
    .filter(
      (c) =>
        !query ||
        c.name?.toLowerCase().includes(query.toLowerCase()) ||
        c.mobile?.includes(query),
    )
    .slice(0, 8);

  const customerPrefill = useMemo(
    () =>
      /^\d+$/.test(query)
        ? { name: "", mobile: query.slice(0, 10) }
        : { name: query, mobile: "" },
    [query],
  );

  useEffect(() => {
    const onClickOutside = (e) => {
      if (!customerBoxRef.current?.contains(e.target)) setCustomerOpen(false);
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  const pickCustomer = (c) => {
    setCustomerId(c._id);
    setCustomerQuery("");
    setCustomerOpen(false);
  };

  const openCustomerModal = () => {
    setCustomerOpen(false);
    setShowCustomerModal(true);
  };

  const handleCustomerCreated = (created) => {
    setExtraCustomers((prev) => [
      created,
      ...prev.filter((c) => c._id !== created._id),
    ]);
    onCustomerCreated?.(created);
    pickCustomer(created);
  };

  // ── products ──
  const allProducts = useMemo(() => {
    const ids = new Set(products.map((p) => p._id));
    return [...createdProducts.filter((p) => !ids.has(p._id)), ...products];
  }, [products, createdProducts]);

  const productById = useMemo(
    () => new Map(allProducts.map((p) => [String(p._id), p])),
    [allProducts],
  );

  const addProduct = (p) =>
    setItems((prev) =>
      prev.some((i) => i.product === p._id)
        ? prev.map((i) =>
            i.product === p._id
              ? { ...i, quantity: String(Number(i.quantity || 0) + 1) }
              : i,
          )
        : [
            ...prev,
            {
              product: p._id,
              name: p.name,
              unit: p.unit || "",
              gstRate: p.gstRate || 0,
              isTaxInclusive: Boolean(p.isTaxInclusive),
              productPrice: Number(p.sellingPrice ?? 0),
              sellingPrice: String(p.sellingPrice ?? 0),
              quantity: "1",
            },
          ],
    );

  const handleCreateNewProduct = (typedName) => {
    setNewItemName(typedName || "");
    setShowProductModal(true);
  };

  const handleProductCreated = (p) => {
    if (!p?._id) return;
    setCreatedProducts((prev) => [p, ...prev]);
    addProduct(p);
    setNewItemName("");
  };

  const updateItem = (id, field, value) =>
    setItems((prev) =>
      prev.map((i) => (i.product === id ? { ...i, [field]: value } : i)),
    );

  // ── totals ──
  const sums = items.reduce(
    (s, i) => {
      const a = lineAmounts(i);
      return {
        qty: s.qty + Number(i.quantity || 0),
        base: s.base + a.base,
        tax: s.tax + a.tax,
        total: s.total + a.total,
      };
    },
    { qty: 0, base: 0, tax: 0, total: 0 },
  );
  const grandTotal = Math.round(sums.total);
  const roundOff = grandTotal - sums.total;

  // ── submit ──
  const handleSubmit = async () => {
    if (!customerId) return toast.error("Please select a customer");
    if (!number.trim()) return toast.error(`${docName} number is required`);
    if (!date) return toast.error(`${docName} date is required`);
    if (validTill && validTill < date)
      return toast.error(
        `Valid till cannot be before ${docName.toLowerCase()} date`,
      );
    if (!items.length) return toast.error("Add at least one product");
    if (items.some((i) => !(Number(i.quantity) >= 1)))
      return toast.error("Quantity must be at least 1");

    const payload = {
      customer: customerId,
      quotationNumber: number.trim(),
      quotationDate: date,
      validTill: validTill || null,
      items: items.map((i) => ({
        product: i.product,
        sellingPrice: Number(i.sellingPrice) || 0,
        quantity: Number(i.quantity),
      })),
    };

    try {
      setSaving(true);
      const base = isProforma ? "/proforma" : "/quotation";
      const res = isEdit
        ? await api.put(`${base}/id/${editQuotation._id}`, payload)
        : await api.post(base, payload);
      if (res?.success === false)
        return showApiError(res, `Failed to save ${docName}`);
      toast.success(`${docName} ${isEdit ? "updated" : "created"}!`);
      onSaved?.();
    } catch (err) {
      showApiError(err, `Failed to save ${docName}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-5 pb-10">
        {/* Header */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="h-1 w-full bg-gradient-to-r from-blue-600 via-blue-500 to-indigo-500" />
          <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Button
                variant="outline"
                size="icon"
                onClick={onBack}
                className="rounded-full h-8 w-8"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
              </Button>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-base sm:text-lg font-bold text-slate-900">
                    {isEdit ? "Edit" : "New"} {docName}
                  </h1>
                  {isEdit && (
                    <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100 border border-amber-200">
                      Editing
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-slate-400 flex items-center gap-1 mt-0.5">
                  <Sparkles className="w-3 h-3 text-blue-500" />
                  Select a customer and add products to{" "}
                  {isEdit ? "update" : "create"} the {docName.toLowerCase()}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 bg-blue-600 px-2.5 py-1 rounded-full text-sm text-white font-semibold">
              <Hash className="w-3.5 h-3.5 text-blue-200" />
              {number || "-"}
            </div>
          </div>
        </div>

        {/* Details + Customer */}
        <Card className="rounded-2xl border-slate-200 shadow-sm overflow-visible">
          <CardHeader className="bg-gradient-to-r from-blue-50 to-transparent border-b border-slate-100 py-2 px-4 rounded-t-2xl">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold text-slate-700">
              <span className="w-6 h-6 rounded-lg bg-blue-600 flex items-center justify-center">
                <UserCircle2 className="w-3 h-3 text-white" />
              </span>
              {docName} Details
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="sm:col-span-2 relative" ref={customerBoxRef}>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-500">
                    Customer *
                  </label>
                  <button
                    type="button"
                    onClick={openCustomerModal}
                    className="text-xs font-semibold text-blue-600 flex items-center gap-1"
                  >
                    <UserPlus className="w-3 h-3" /> Add Customer
                  </button>
                </div>

                {selectedCustomer ? (
                  <div className="h-9 px-3 flex items-center justify-between rounded-lg border border-blue-200 bg-blue-50/60">
                    <div className="min-w-0 flex items-center gap-2 text-sm">
                      <span className="font-semibold text-slate-800 truncate">
                        {selectedCustomer.name || "Unnamed"}
                      </span>
                      {selectedCustomer.mobile && (
                        <span className="flex items-center gap-1 text-xs text-slate-500 shrink-0">
                          <Phone className="w-3 h-3" />{" "}
                          {selectedCustomer.mobile}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setCustomerId("")}
                      className="text-xs text-rose-500 font-medium flex items-center gap-1 shrink-0"
                    >
                      <X className="w-3 h-3" /> Change
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="relative">
                      <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                      <input
                        value={customerQuery}
                        onChange={(e) => {
                          setCustomerQuery(e.target.value);
                          setCustomerOpen(true);
                        }}
                        onFocus={() => setCustomerOpen(true)}
                        placeholder="Search customer by name or mobile…"
                        className={`${inputCls} pl-8`}
                      />
                    </div>
                    {customerOpen && (
                      <div className="absolute z-30 left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-lg shadow-xl max-h-60 overflow-y-auto">
                        {customerSuggestions.length === 0 && (
                          <p className="text-xs text-slate-400 text-center py-3">
                            No customers found
                          </p>
                        )}
                        {customerSuggestions.map((c) => (
                          <button
                            key={c._id}
                            type="button"
                            onClick={() => pickCustomer(c)}
                            className="block w-full text-left px-3 py-2 text-sm border-b border-slate-50 hover:bg-blue-50"
                          >
                            <p className="font-medium text-slate-800 truncate">
                              {c.name || "Unnamed"}
                            </p>
                            <p className="text-xs text-slate-400">{c.mobile}</p>
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={openCustomerModal}
                          className="w-full flex items-center gap-2 px-3 py-2.5 text-sm font-medium text-blue-600 hover:bg-blue-50"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          {query
                            ? `Add "${query}" as new customer`
                            : "Add new customer"}
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>

              <div>
                <label className={labelCls}>{docName} Number *</label>
                <input
                  value={number}
                  onChange={(e) => setNumber(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>
                  <Calendar className="w-3 h-3" /> {docName} Date *
                </label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>
                  <CalendarClock className="w-3 h-3" /> Valid Till
                </label>
                <input
                  type="date"
                  min={date || undefined}
                  value={validTill}
                  onChange={(e) => setValidTill(e.target.value)}
                  className={inputCls}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Items */}
        <Card className="rounded-2xl border-slate-200 shadow-sm overflow-hidden">
          <CardHeader className="bg-gradient-to-r from-blue-50 to-transparent border-b border-slate-100 py-3 px-4">
            <CardTitle className="flex items-center gap-2.5 text-base font-semibold text-slate-700">
              <span className="w-7 h-7 rounded-lg bg-blue-600 flex items-center justify-center">
                <ShoppingBag className="w-3.5 h-3.5 text-white" />
              </span>
              Items
              {items.length > 0 && (
                <Badge className="bg-blue-600 hover:bg-blue-600 text-xs">
                  {formatQty(sums.qty)} qty
                </Badge>
              )}
            </CardTitle>
          </CardHeader>

          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-sm border-collapse min-w-[860px]">
              <thead>
                <tr className="bg-blue-50/70 text-blue-900/70 text-xs uppercase tracking-wide">
                  <th className={`${thCls} text-left w-10`}>#</th>
                  <th className={`${thCls} text-left`}>Product</th>
                  <th className={`${thCls} text-left w-16`}>Unit</th>
                  <th className={`${thCls} text-center w-24`}>Qty</th>
                  <th className={`${thCls} text-right w-28`}>Product Price</th>
                  <th className={`${thCls} text-right w-32`}>
                    {isProforma ? "Rate" : "Quote Price"}
                  </th>
                  <th className={`${thCls} text-center w-24`}>GST</th>
                  <th className={`${thCls} text-right w-28`}>Total</th>
                  <th className="w-12 border-b border-blue-100" />
                </tr>
              </thead>
              <tbody>
                {items.map((item, n) => {
                  const product = productById.get(String(item.product));
                  const diff =
                    Number(item.sellingPrice || 0) - item.productPrice;
                  return (
                    <tr
                      key={item.product}
                      className="hover:bg-blue-50/50 even:bg-slate-50/40"
                    >
                      <td className={`${tdCls} text-slate-400`}>{n + 1}</td>
                      <td className={`${tdCls} font-medium text-slate-800`}>
                        <div className="mb-1">{item.name}</div>
                        <StockBadge stock={product?.currentStock} />
                        {showPurchaseRate && (
                          <PurchaseRateInfo product={product} />
                        )}
                      </td>
                      <td className={`${tdCls} text-slate-500`}>
                        {item.unit || "-"}
                      </td>
                      <td className={tdCls}>
                        <input
                          inputMode="decimal"
                          value={item.quantity}
                          onChange={(e) =>
                            updateItem(
                              item.product,
                              "quantity",
                              toDecimal(e.target.value),
                            )
                          }
                          onBlur={() => {
                            if (!(Number(item.quantity) >= 1))
                              updateItem(item.product, "quantity", "1");
                          }}
                          className={`${cellInput} w-16 text-center mx-auto`}
                        />
                      </td>
                      <td className={`${tdCls} text-right text-slate-500`}>
                        {currency(item.productPrice)}
                      </td>
                      <td className={tdCls}>
                        <input
                          inputMode="decimal"
                          value={item.sellingPrice}
                          onChange={(e) =>
                            updateItem(
                              item.product,
                              "sellingPrice",
                              toDecimal(e.target.value),
                            )
                          }
                          onBlur={() =>
                            updateItem(
                              item.product,
                              "sellingPrice",
                              String(Number(item.sellingPrice) || 0),
                            )
                          }
                          className={`${cellInput} w-24 text-right ml-auto`}
                        />
                        {diff !== 0 && (
                          <p
                            className={`text-[10px] text-right mt-0.5 font-medium ${diff < 0 ? "text-emerald-600" : "text-amber-600"}`}
                          >
                            {diff < 0 ? "↓" : "↑"} {currency(Math.abs(diff))}
                            {item.productPrice > 0 &&
                              ` (${((Math.abs(diff) / item.productPrice) * 100).toFixed(1)}%)`}
                          </p>
                        )}
                      </td>
                      <td
                        className={`${tdCls} text-center text-xs text-slate-500`}
                      >
                        {item.gstRate}%{" "}
                        {item.isTaxInclusive ? "incl." : "extra"}
                      </td>
                      <td
                        className={`${tdCls} text-right font-bold text-blue-600`}
                      >
                        {currency(lineAmounts(item).total)}
                      </td>
                      <td className={tdCls}>
                        <button
                          type="button"
                          title="Remove item"
                          onClick={() =>
                            setItems((prev) =>
                              prev.filter((i) => i.product !== item.product),
                            )
                          }
                          className="w-7 h-7 flex items-center justify-center rounded-full text-rose-400 hover:bg-rose-50 mx-auto"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}

                <tr className="bg-blue-50/30">
                  <td className="px-3 py-2.5 text-blue-300 font-medium">
                    {items.length + 1}
                  </td>
                  <td className="px-2 py-2.5">
                    <InlineProductCombobox
                      products={allProducts}
                      onSelect={addProduct}
                      onCreateNew={handleCreateNewProduct}
                      showPurchaseRate={showPurchaseRate}
                    />
                  </td>
                  <td colSpan={7} />
                </tr>
              </tbody>
            </table>

            {items.length === 0 ? (
              <div className="flex flex-col items-center py-8 border-t border-slate-100">
                <ShoppingBag className="w-8 h-8 text-slate-200 mb-2" />
                <p className="text-base font-medium text-slate-500">
                  No items added yet
                </p>
                <p className="text-sm text-slate-400">
                  Start typing a product name above to add it
                </p>
              </div>
            ) : (
              <div className="border-t border-slate-100 bg-slate-50 px-5 py-3 flex flex-wrap items-end justify-between gap-3">
                <span className="text-xs text-slate-400">
                  {items.length} product{items.length > 1 ? "s" : ""} ·{" "}
                  {formatQty(sums.qty)} qty
                </span>
                <div className="w-full sm:w-64 text-sm text-slate-500 space-y-1">
                  <p className="flex justify-between">
                    <span>Subtotal</span>
                    <span>{currency(sums.base)}</span>
                  </p>
                  <p className="flex justify-between">
                    <span>GST</span>
                    <span>{currency(sums.tax)}</span>
                  </p>
                  <p className="flex justify-between">
                    <span>Round off</span>
                    <span>{currency(roundOff)}</span>
                  </p>
                  <p className="flex justify-between items-center border-t pt-1 font-bold text-slate-800">
                    <span>Grand Total</span>
                    <span className="text-xl font-extrabold text-blue-600">
                      {currency(grandTotal)}
                    </span>
                  </p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Actions */}
        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            onClick={onBack}
            disabled={saving}
            className="rounded-lg"
          >
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={saving}
            className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-6"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            ) : (
              <Save className="w-4 h-4 mr-2" />
            )}
            {isEdit ? "Update" : "Save"} {docName}
          </Button>
        </div>
      </div>

      <AddItemFormModal
        open={showProductModal}
        onOpenChange={setShowProductModal}
        editItem={null}
        initialItemName={newItemName}
        onItemCreated={handleProductCreated}
      />
      <CustomerFormModal
        open={showCustomerModal}
        onClose={() => setShowCustomerModal(false)}
        onCreated={handleCustomerCreated}
        prefill={customerPrefill}
      />
    </div>
  );
}