"use client";

import { useState, useEffect, useMemo } from "react";
import {
  Plus,
  Minus,
  X,
  Loader2,
  ChevronDown,
  ScanBarcode,
} from "lucide-react";
import { toast } from "sonner";
import api from "../../utils/api";
import { useAuth } from "../../context/AuthContext";
import { BarcodeField, BatchNoField } from "../batch/BatchWidgets";
import {
  formatDate,
  isValidObjectId,
  todayInput,
  isValidBatchNo,
  BATCH_NO_FORMAT_MSG,
} from "../../utils/batch";

const todayStr = () => new Date().toISOString().split("T")[0];

// Mirrors the reasons used in the mobile app's SelectStockReasonBottomSheet
// These ids MUST exactly match backend StockTransactionType enum values
const ADD_REASONS = [
  { id: "NEW_PURCHASE", name: "New Purchase" },
  { id: "STOCK_CORRECTION", name: "Stock Correction (Increase)" },
  { id: "SALE_RETURN", name: "Sale Return" },
  { id: "FREE_STOCK", name: "Free Stock / Bonus" },
];

const REMOVE_REASONS = [
  { id: "DAMAGE", name: "Damaged Stock" },
  { id: "EXPIRED", name: "Expired Stock" },
  { id: "STOCK_CORRECTION", name: "Stock Correction (Decrease)" },
  { id: "INTERNAL_USE", name: "Internal Usage" },
  { id: "PURCHASE_RETURN", name: "Purchase Return" },
];

const NEW_BATCH = "__new__";

const batchOptionLabel = (b) =>
  `${b.batchNo || "-"} · Qty ${b.quantity}` +
  (b.expiryDate ? ` · Exp ${formatDate(b.expiryDate)}` : " · No expiry") +
  (b.createdAt ? ` · Added ${formatDate(b.createdAt)}` : "") +
  (b.isExpired ? " (expired)" : "");

export default function AdjustStockModal({ open, onClose, item, onAdjusted }) {
  const { storeSettings } = useAuth();
  const isBarcodeEnabled = Boolean(storeSettings?.batchTracking);
  const isBatchEnabled =
    isBarcodeEnabled || Boolean(storeSettings?.batchNumberTracking);

  const [actionType, setActionType] = useState("add");
  const [date, setDate] = useState(todayStr());
  const [quantity, setQuantity] = useState("");
  const [rate, setRate] = useState("");
  const [reason, setReason] = useState("");
  const [remarks, setRemarks] = useState("");
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  // ---- batch state ----
  const [batches, setBatches] = useState([]);
  const [batchesLoading, setBatchesLoading] = useState(false);
  const [batchChoice, setBatchChoice] = useState(""); // batch _id | NEW_BATCH | ""
  const [barcode, setBarcode] = useState("");
  const [barcodeGenerated, setBarcodeGenerated] = useState(false);
  const [batchNo, setBatchNo] = useState("");
  const [mfgDate, setMfgDate] = useState("");
  const [expiryDate, setExpiryDate] = useState("");

  const reasonOptions = actionType === "add" ? ADD_REASONS : REMOVE_REASONS;

  // Reset form whenever a new item is opened
  useEffect(() => {
    if (open && item) {
      setActionType("add");
      setDate(todayStr());
      setQuantity("");
      setRate(item.costPrice ? String(item.costPrice) : "");
      setReason("");
      setRemarks("");
      setErrors({});
      setBatchChoice("");
      setBarcode("");
      setBarcodeGenerated(false);
      setBatchNo("");
      setMfgDate("");
      setExpiryDate("");
    }
  }, [open, item]);

  // Reset reason + batch choice whenever action type changes
  useEffect(() => {
    setReason("");
    setBatchChoice("");
    setErrors({});
  }, [actionType]);

  // Load batches of this product
  useEffect(() => {
    if (!open || !isBatchEnabled || !isValidObjectId(item?._id)) {
      setBatches([]);
      return;
    }
    let alive = true;
    setBatchesLoading(true);
    api
      .get(`/batch/product/${item._id}?all=true`)
      .then((res) => alive && setBatches(res?.data || []))
      .catch(() => alive && setBatches([]))
      .finally(() => alive && setBatchesLoading(false));
    return () => {
      alive = false;
    };
  }, [open, isBatchEnabled, item?._id]);

  // Reduce → only batches that have stock (expired allowed, for damage/expired removal)
  // Add    → all batches that are not expired
  const batchOptions = useMemo(() => {
    if (actionType === "reduce") return batches.filter((b) => b.quantity > 0);
    return batches.filter((b) => !b.isExpired);
  }, [batches, actionType]);

  const selectedBatch = batches.find((b) => b._id === batchChoice) || null;

  if (!open || !item) return null;

  const validate = () => {
    const errs = {};
    const qtyNum = Number(quantity);

    if (!quantity || !Number.isInteger(qtyNum) || qtyNum <= 0) {
      errs.quantity = "Enter a valid positive whole number";
    }
    // Rate is optional now — only validate if user actually entered something
    if (rate && (isNaN(Number(rate)) || Number(rate) < 0)) {
      errs.rate = "Enter a valid rate";
    }
    if (!reason) {
      errs.reason = "Please select a reason";
    }
    if (remarks && remarks.length > 200) {
      errs.remarks = "Remarks can be up to 200 characters";
    }
    if (!date) {
      errs.date = "Date is required";
    }

    if (isBatchEnabled) {
      if (!batchChoice) {
        errs.batch =
          actionType === "add"
            ? "Select a batch or create a new one"
            : "Select a batch";
      } else if (
        actionType === "reduce" &&
        selectedBatch &&
        qtyNum > Number(selectedBatch.quantity)
      ) {
        errs.quantity = `Only ${selectedBatch.quantity} available in this batch`;
      }

      if (actionType === "add" && batchChoice === NEW_BATCH) {
        if (!batchNo.trim() && !(barcodeGenerated && barcode.trim())) {
          errs.batchNo = "Enter or generate a batch number";
        } else if (batchNo.trim() && !isValidBatchNo(batchNo)) {
          errs.batchNo = BATCH_NO_FORMAT_MSG;
        }
        if (mfgDate && expiryDate && expiryDate < mfgDate) {
          errs.expiryDate = "Expiry date cannot be before manufacture date";
        } else if (expiryDate && expiryDate < todayInput()) {
          errs.expiryDate = "Expiry date is already in the past";
        }
      }
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;

    const finalQuantity =
      actionType === "reduce"
        ? -Math.abs(Number(quantity))
        : Math.abs(Number(quantity));

    const selectedReason = reasonOptions.find((r) => r.id === reason);

    const batchPayload = !isBatchEnabled
      ? {}
      : actionType === "add" && batchChoice === NEW_BATCH
        ? {
            newBatch: true,
            batchNo: batchNo.trim(),
            barcode: barcode.trim(),
            barcodeGenerated: Boolean(barcodeGenerated),
            mfgDate: mfgDate || null,
            expiryDate: expiryDate || null,
          }
        : { batchId: batchChoice };

    // transactionType must be the actual reason id — exactly matching backend enum
    const body = {
      productId: item._id,
      quantity: finalQuantity,
      ...(rate ? { rate: Number(rate) } : {}),
      transactionType: selectedReason?.id,
      remarks: remarks || "",
      date,
      ...batchPayload,
    };

    try {
      setLoading(true);
      const res = await api.post("/product/adjust-stock", body);
      if (!res?.success)
        throw new Error(res?.message || "Failed to adjust stock");

      toast.success(res?.message || "Stock adjusted successfully!");
      onAdjusted?.();
      onClose();
    } catch (error) {
      toast.error(error?.message || "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
      <div
        className="absolute inset-0 bg-black/40"
        onClick={() => !loading && onClose()}
      />
      <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-md p-6 max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between mb-1">
          <div>
            <h3 className="font-bold text-[16px] text-slate-900">
              Adjust Stock
            </h3>
            <p className="text-[12.5px] text-slate-500 mt-0.5">{item.name}</p>
          </div>
          <button
            onClick={() => !loading && onClose()}
            className="text-slate-400 hover:text-slate-600"
          >
            <X size={18} />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {/* Action type */}
          <div>
            <label className="text-[12.5px] font-semibold text-slate-600 mb-1.5 block">
              Select Action
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setActionType("add")}
                className={`flex items-center justify-center gap-1.5 h-10 rounded-lg border text-[13px] font-semibold transition-colors ${
                  actionType === "add"
                    ? "border-blue-500 bg-blue-50 text-blue-700"
                    : "border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                <Plus size={15} /> Add Stock
              </button>
              <button
                type="button"
                onClick={() => setActionType("reduce")}
                className={`flex items-center justify-center gap-1.5 h-10 rounded-lg border text-[13px] font-semibold transition-colors ${
                  actionType === "reduce"
                    ? "border-red-500 bg-red-50 text-red-700"
                    : "border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                <Minus size={15} /> Reduce Stock
              </button>
            </div>
          </div>

          {/* Reason */}
          <div>
            <label className="text-[12.5px] font-semibold text-slate-600 mb-1.5 block">
              Reason
            </label>
            <div className="relative">
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                disabled={loading}
                className="w-full h-10 pl-3 pr-8 rounded-lg border border-slate-200 text-[13.5px] bg-white appearance-none focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              >
                <option value="" disabled>
                  Select a reason
                </option>
                {reasonOptions.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
              <ChevronDown
                size={15}
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
            </div>
            {errors.reason && (
              <p className="text-[11.5px] text-red-600 mt-1">{errors.reason}</p>
            )}
          </div>

          {/* Batch (Barcode mode ba Batch mode ON hole) */}
          {isBatchEnabled && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 space-y-3">
              <div className="flex items-center gap-2 text-slate-700 font-semibold text-[13px]">
                <ScanBarcode className="w-3.5 h-3.5 text-blue-600" />
                Batch
              </div>

              <div>
                <div className="relative">
                  <select
                    value={batchChoice}
                    onChange={(e) => setBatchChoice(e.target.value)}
                    disabled={loading || batchesLoading}
                    className="w-full h-10 pl-3 pr-8 rounded-lg border border-slate-200 text-[13.5px] bg-white appearance-none focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                  >
                    <option value="" disabled>
                      {batchesLoading ? "Loading batches…" : "Select batch"}
                    </option>
                    {actionType === "add" && (
                      <option value={NEW_BATCH}>+ New batch</option>
                    )}
                    {batchOptions.map((b) => (
                      <option key={b._id} value={b._id}>
                        {batchOptionLabel(b)}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    size={15}
                    className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                </div>
                {errors.batch && (
                  <p className="text-[11.5px] text-red-600 mt-1">
                    {errors.batch}
                  </p>
                )}
                {actionType === "reduce" &&
                  !batchesLoading &&
                  batchOptions.length === 0 && (
                    <p className="text-[11.5px] text-amber-600 mt-1">
                      No batch with stock found for this product.
                    </p>
                  )}
                {actionType === "reduce" && selectedBatch && (
                  <p className="text-[11.5px] text-slate-500 mt-1">
                    Available in this batch: {selectedBatch.quantity}
                  </p>
                )}
              </div>

              {actionType === "add" && batchChoice === NEW_BATCH && (
                <div className="space-y-3">
                  <div>
                    <label className="text-[12.5px] font-semibold text-slate-600 mb-1.5 block">
                      Batch No *
                    </label>
                    <BatchNoField
                      value={batchNo}
                      productId={item._id}
                      disabled={loading}
                      onChange={setBatchNo}
                    />
                    {errors.batchNo && (
                      <p className="text-[11.5px] text-red-600 mt-1">
                        {errors.batchNo}
                      </p>
                    )}
                  </div>
                  {isBarcodeEnabled && (
                    <div>
                      <label className="text-[12.5px] font-semibold text-slate-600 mb-1.5 block">
                        Barcode
                      </label>
                      <BarcodeField
                        value={barcode}
                        productName={item.name}
                        onChange={(v, generated) => {
                          setBarcode(v);
                          setBarcodeGenerated(Boolean(generated));
                          if (generated && !batchNo) setBatchNo(v);
                        }}
                      />
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[12.5px] font-semibold text-slate-600 mb-1.5 block">
                        Mfg Date
                      </label>
                      <input
                        type="date"
                        value={mfgDate}
                        max={todayInput()}
                        onChange={(e) => setMfgDate(e.target.value)}
                        disabled={loading}
                        className="w-full h-10 px-2 rounded-lg border border-slate-200 text-[13px] focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="text-[12.5px] font-semibold text-slate-600 mb-1.5 block">
                        Expiry Date
                      </label>
                      <input
                        type="date"
                        value={expiryDate}
                        min={mfgDate || undefined}
                        onChange={(e) => setExpiryDate(e.target.value)}
                        disabled={loading}
                        className="w-full h-10 px-2 rounded-lg border border-slate-200 text-[13px] focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                      />
                    </div>
                  </div>
                  {errors.expiryDate && (
                    <p className="text-[11.5px] text-red-600">
                      {errors.expiryDate}
                    </p>
                  )}
                  <p className="text-[11px] text-slate-400">
                    Enter a batch number or click the wand to generate one.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Date */}
          <div>
            <label className="text-[12.5px] font-semibold text-slate-600 mb-1.5 block">
              Adjustment Date
            </label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              disabled={loading}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-[13.5px] focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
            />
            {errors.date && (
              <p className="text-[11.5px] text-red-600 mt-1">{errors.date}</p>
            )}
          </div>

          {/* Quantity */}
          <div>
            <label className="text-[12.5px] font-semibold text-slate-600 mb-1.5 block">
              Quantity
            </label>
            <input
              type="number"
              min="1"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              disabled={loading}
              placeholder="Enter quantity"
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-[13.5px] focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
            />
            {errors.quantity && (
              <p className="text-[11.5px] text-red-600 mt-1">
                {errors.quantity}
              </p>
            )}
          </div>

          {/* Rate */}
          <div>
            <label className="text-[12.5px] font-semibold text-slate-600 mb-1.5 block">
              Cost Price{" "}
              <span className="text-slate-400 font-normal">(Optional)</span>
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={rate}
              onChange={(e) => setRate(e.target.value)}
              disabled={loading}
              placeholder="Enter cost price (optional)"
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-[13.5px] focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
            />
            {errors.rate && (
              <p className="text-[11.5px] text-red-600 mt-1">{errors.rate}</p>
            )}
          </div>

          {/* Remarks */}
          <div>
            <label className="text-[12.5px] font-semibold text-slate-600 mb-1.5 block">
              Remarks (Optional)
            </label>
            <textarea
              rows={3}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              disabled={loading}
              placeholder="Enter remarks"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-[13.5px] resize-none focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
            />
            {errors.remarks && (
              <p className="text-[11.5px] text-red-600 mt-1">
                {errors.remarks}
              </p>
            )}
          </div>
        </div>

        <div className="flex justify-end gap-2 mt-6">
          <button
            onClick={() => !loading && onClose()}
            disabled={loading}
            className="px-4 py-2 rounded-lg text-[13px] font-medium text-slate-600 hover:bg-slate-100 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={loading}
            className={`px-4 py-2 rounded-lg text-white text-[13px] font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-60 ${
              actionType === "reduce"
                ? "bg-red-600 hover:bg-red-700"
                : "bg-blue-600 hover:bg-blue-700"
            }`}
          >
            {loading && <Loader2 size={14} className="animate-spin" />}
            {actionType === "add" ? "Add Stock" : "Reduce Stock"}
          </button>
        </div>
      </div>
    </div>
  );
}
