"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { format, startOfToday, startOfWeek, startOfMonth } from "date-fns";
import { toast } from "sonner";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  Receipt,
  Truck,
  Calendar,
  Loader2,
  WalletCards,
  XCircle,
  RefreshCw,
  FileText,
  CreditCard,
  Smartphone,
  Landmark,
  Banknote,
  Wallet,
} from "lucide-react";
import api from "../../utils/api";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const DATE_FILTERS = [
  { label: "All", value: "all" },
  { label: "Today", value: "today" },
  { label: "This Week", value: "this_week" },
  { label: "This Month", value: "this_month" },
];

function getStartDate(filter) {
  switch (filter) {
    case "today":
      return startOfToday();
    case "this_week":
      return startOfWeek(new Date());
    case "this_month":
      return startOfMonth(new Date());
    default:
      return null;
  }
}

// invoice => customer theke payment RECEIVE, purchase => vendor-ke payment PAID
const MODE_CONFIG = {
  invoice: {
    title: "Invoice Payments",
    subtitle: "Track every payment received for this invoice",
    docUrl: (id) => `/invoice/id/${id}`,
    txUrl: (id) => `/invoice/transactions/${id}`,
    reverseUrl: (txId) => `/invoice/payment/${txId}/reverse`,
    partyKey: "customerName",
    numberLabel: "Invoice",
    flowLabel: "Received",
    icon: Receipt,
    color: "#059669",
    softBg: "bg-emerald-50",
    softBorder: "border-emerald-100",
    softText: "text-emerald-500",
    sign: "+",
    dueWord: "invoice",
  },
  purchase: {
    title: "Purchase Payments",
    subtitle: "Track every payment made for this purchase",
    docUrl: (id) => `/purchase/id/${id}`,
    txUrl: (id) => `/purchase/transactions/${id}`,
    reverseUrl: (txId) => `/purchase/payment/${txId}/reverse`,
    partyKey: "vendorName",
    numberLabel: "Purchase",
    flowLabel: "Paid",
    icon: Truck,
    color: "#DC2626",
    softBg: "bg-red-50",
    softBorder: "border-red-100",
    softText: "text-red-400",
    sign: "-",
    dueWord: "purchase",
  },
};

const PAYMENT_ICONS = {
  card: CreditCard,
  upi: Smartphone,
  bank_transfer: Landmark,
  "bank transfer": Landmark,
  cash: Banknote,
};
const getPaymentIcon = (m) => PAYMENT_ICONS[m?.toLowerCase()] || Wallet;

const getStatusColor = (status) => {
  switch (status?.toLowerCase()) {
    case "completed":
      return { bg: "#ECFDF5", text: "#059669", border: "#6EE7B7" };
    case "pending":
      return { bg: "#FFF7ED", text: "#F57C00", border: "#FDBA74" };
    case "failed":
    case "cancelled":
      return { bg: "#FEF2F2", text: "#DC2626", border: "#FCA5A5" };
    default:
      return { bg: "#F1F5F9", text: "#64748B", border: "#CBD5E1" };
  }
};

const formatAmount = (amount) =>
  `₹${Number(amount || 0).toLocaleString("en-IN")}`;

const formatDateTime = (d) =>
  d ? format(new Date(d), "dd MMM yy, hh:mm a") : "—";

/**
 * Props:
 *  - type: "invoice" | "purchase"
 *  - recordId: invoice/purchase er _id
 *  - recordNumber: invoiceNumber (header-e dekhanor jonno)
 *  - onBack: back button click
 */
export default function PaymentTransactionsPage({
  type = "invoice",
  recordId,
  recordNumber,
  onBack,
}) {
  const cfg = MODE_CONFIG[type] || MODE_CONFIG.invoice;
  const RecordIcon = cfg.icon;

  const [doc, setDoc] = useState(null);
  const [isFetchingDoc, setIsFetchingDoc] = useState(true);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeDateFilter, setActiveDateFilter] = useState("all");

  // cancel payment dialog
  const [reverseOpen, setReverseOpen] = useState(false);
  const [reverseTarget, setReverseTarget] = useState(null);
  const [reverseReason, setReverseReason] = useState("");
  const [reversing, setReversing] = useState(false);

  const grandTotal = Number(doc?.grandTotal ?? 0);
  const amountPaid = Number(doc?.amountPaid ?? doc?.paidAmount ?? 0);
  const amountDue = Number(
    doc?.amountDue ?? doc?.dueAmount ?? Math.max(grandTotal - amountPaid, 0),
  );

  // Always FRESH invoice/purchase data (paid/due change hoy cancel korle)
  const fetchDoc = useCallback(async () => {
    if (!recordId) return;
    try {
      setIsFetchingDoc(true);
      const res = await api.get(cfg.docUrl(recordId));
      const data = res?.data?.data || res?.data;
      if (data) setDoc(data);
    } catch (err) {
      console.error("Failed to fetch record:", err);
    } finally {
      setIsFetchingDoc(false);
    }
  }, [recordId, cfg]);

  const fetchTransactions = useCallback(async () => {
    if (!recordId) return;
    try {
      setLoading(true);
      const res = await api.get(cfg.txUrl(recordId));
      setTransactions(res?.success ? res?.data || [] : []);
    } catch (err) {
      console.error("Failed to fetch payments:", err);
      toast.error("Failed to load payments");
      setTransactions([]);
    } finally {
      setLoading(false);
    }
  }, [recordId, cfg]);

  useEffect(() => {
    fetchDoc();
  }, [fetchDoc]);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([fetchDoc(), fetchTransactions()]);
    setRefreshing(false);
  };

  const filtered = useMemo(() => {
    const start = getStartDate(activeDateFilter);
    return transactions
      .filter((t) => !start || new Date(t.createdAt) >= start)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }, [transactions, activeDateFilter]);

  // summary stats (filtered list er upor based)
  const stats = useMemo(() => {
    const active = filtered.filter((t) => t.status !== "cancelled");
    return {
      totalAmount: active.reduce((sum, t) => sum + Number(t.amount || 0), 0),
      paymentCount: active.length,
      cancelledCount: filtered.length - active.length,
    };
  }, [filtered]);

  // ---- cancel payment ----
  const openReverseDialog = (item) => {
    setReverseTarget(item);
    setReverseReason("");
    setReverseOpen(true);
  };

  const closeReverseDialog = () => {
    if (reversing) return;
    setReverseOpen(false);
    setReverseTarget(null);
    setReverseReason("");
  };

  const handleReverseSubmit = async () => {
    const reason = reverseReason.trim();
    if (reason.length < 3) {
      toast.error("Please enter a reason (minimum 3 characters).");
      return;
    }
    setReversing(true);
    try {
      const res = await api.put(cfg.reverseUrl(reverseTarget._id), { reason });
      if (res?.success || res?.data?.success) {
        toast.success("Payment cancelled successfully.");
        setReverseOpen(false);
        setReverseTarget(null);
        setReverseReason("");
        await Promise.all([fetchTransactions(), fetchDoc()]);
      } else {
        throw new Error(res?.message || res?.data?.message || "Cancel failed");
      }
    } catch (error) {
      toast.error(
        error.response?.data?.errors?.[0]?.message ||
          error.response?.data?.message ||
          error.message ||
          "Failed to cancel payment.",
      );
    } finally {
      setReversing(false);
    }
  };

  const isDocCancelled = (doc?.status || "").toLowerCase() === "cancelled";

  return (
    <div className="min-h-screen w-full bg-slate-50">
      <div className="w-full max-w-[1600px] mx-auto p-4 lg:p-6 space-y-4">
        {/* ---------------- TOP BAR ---------------- */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Button variant="outline" size="sm" onClick={onBack}>
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back
            </Button>
            <div className="min-w-0">
              <h1 className="text-xl lg:text-2xl font-bold leading-tight text-slate-900">
                {cfg.title}
              </h1>
              <p className="text-sm text-slate-500 hidden sm:block">
                {cfg.subtitle}
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={onRefresh}
            disabled={refreshing}
          >
            <RefreshCw
              className={`w-4 h-4 mr-2 ${refreshing ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
        </div>

        {/* ---------------- SUMMARY STRIP ---------------- */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 lg:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
        >
          {/* Record info */}
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-14 h-14 rounded-full bg-blue-50 flex items-center justify-center shrink-0">
              <RecordIcon className="w-6 h-6 text-blue-600" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xl font-bold truncate text-slate-900">
                {cfg.numberLabel} #
                {doc?.invoiceNumber || recordNumber || "..."}
              </h2>
              <p className="text-sm text-slate-500 mt-0.5 truncate capitalize">
                {doc?.[cfg.partyKey] || "—"}
                {isDocCancelled && (
                  <span className="ml-2 text-red-500 font-semibold">
                    (Cancelled)
                  </span>
                )}
              </p>
            </div>
          </div>

          {/* Stat cards — Total / Paid / Due */}
          <div className="grid grid-cols-3 gap-3 lg:min-w-[520px]">
            <div className="rounded-xl bg-slate-50 border border-slate-100 px-4 py-2.5">
              <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide">
                Total
              </p>
              {isFetchingDoc ? (
                <Skeleton className="h-6 w-20 mt-1" />
              ) : (
                <p className="text-xl font-bold text-slate-800 leading-tight mt-0.5">
                  {formatAmount(grandTotal)}
                </p>
              )}
            </div>
            <div
              className={`rounded-xl border px-4 py-2.5 ${cfg.softBg} ${cfg.softBorder}`}
            >
              <p
                className={`text-[11px] font-semibold uppercase tracking-wide ${cfg.softText}`}
              >
                {cfg.flowLabel}
              </p>
              {isFetchingDoc ? (
                <Skeleton className="h-6 w-20 mt-1" />
              ) : (
                <p
                  className="text-xl font-extrabold leading-tight mt-0.5"
                  style={{ color: cfg.color }}
                >
                  {formatAmount(amountPaid)}
                </p>
              )}
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-100 px-4 py-2.5">
              <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide">
                Due
              </p>
              {isFetchingDoc ? (
                <Skeleton className="h-6 w-20 mt-1" />
              ) : (
                <p
                  className={`text-xl font-bold leading-tight mt-0.5 ${
                    amountDue > 0 ? "text-red-600" : "text-emerald-600"
                  }`}
                >
                  {formatAmount(amountDue)}
                </p>
              )}
            </div>
          </div>
        </motion.div>

        {/* ---------------- DATE FILTERS ---------------- */}
        <div className="flex gap-2 overflow-x-auto pb-1">
          {DATE_FILTERS.map((f) => (
            <button
              key={f.value}
              onClick={() => setActiveDateFilter(f.value)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap border transition-colors ${
                activeDateFilter === f.value
                  ? "bg-blue-600 text-white border-blue-600"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* ---------------- TRANSACTIONS TABLE ---------------- */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden"
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 bg-slate-50">
            <h2 className="text-base font-semibold text-slate-700">
              Payment Transactions
            </h2>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="bg-white">
                <FileText className="w-3.5 h-3.5 mr-1.5" />
                {filtered.length} total
              </Badge>
              {stats.cancelledCount > 0 && (
                <Badge
                  variant="outline"
                  className="bg-white text-red-600 border-red-200"
                >
                  {stats.cancelledCount} cancelled
                </Badge>
              )}
            </div>
          </div>

          {loading ? (
            <div className="flex flex-col items-center justify-center py-20 text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin mb-2" />
              <p className="text-sm">Loading payments...</p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center px-6">
              <WalletCards className="w-12 h-12 text-slate-200 mb-3" />
              <p className="text-sm font-semibold text-slate-600">
                No Payments
              </p>
              <p className="text-xs text-slate-400 mt-1">
                {activeDateFilter !== "all"
                  ? `No payments found for ${
                      DATE_FILTERS.find((f) => f.value === activeDateFilter)
                        ?.label
                    }`
                  : `No payments recorded for this ${cfg.dueWord} yet`}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide border-b border-slate-200">
                    <th className="text-left font-semibold px-4 py-2.5 w-10">
                      #
                    </th>
                    <th className="text-left font-semibold px-4 py-2.5">
                      Method
                    </th>
                    <th className="text-left font-semibold px-4 py-2.5">
                      {cfg.flowLabel} On
                    </th>
                    <th className="text-left font-semibold px-4 py-2.5">
                      Note
                    </th>
                    <th className="text-left font-semibold px-4 py-2.5">
                      Status
                    </th>
                    <th className="text-right font-semibold px-4 py-2.5">
                      Amount
                    </th>
                    <th className="text-center font-semibold px-4 py-2.5 w-32">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((item, index) => {
                    const PayIcon = getPaymentIcon(item.paymentMethod);
                    const status = getStatusColor(item.status);
                    const cancelled = item.status === "cancelled";
                    const noteText =
                      cancelled && item.cancelReason
                        ? `Cancel reason: ${item.cancelReason}`
                        : item.remarks || item.note;

                    return (
                      <motion.tr
                        key={item._id}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ duration: 0.15, delay: index * 0.02 }}
                        className={`border-b border-slate-100 hover:bg-blue-50/50 transition-colors ${
                          index % 2 === 1 ? "bg-slate-50/40" : "bg-white"
                        }`}
                      >
                        <td className="px-4 py-2.5 text-slate-400 align-middle">
                          {index + 1}
                        </td>

                        <td className="px-4 py-2.5 align-middle whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 text-slate-600 capitalize">
                            <PayIcon className="w-3.5 h-3.5 text-slate-400" />
                            {(item.paymentMethod || "payment").replace(
                              "_",
                              " ",
                            )}
                          </span>
                        </td>

                        <td className="px-4 py-2.5 align-middle whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5 text-slate-600">
                            <Calendar className="w-3.5 h-3.5 text-slate-400" />
                            {formatDateTime(item.createdAt)}
                          </div>
                          {cancelled && item.cancelledAt && (
                            <div className="flex items-center gap-1.5 text-[11px] text-red-500 mt-0.5">
                              <XCircle className="w-3 h-3" />
                              Cancelled: {formatDateTime(item.cancelledAt)}
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-2.5 align-middle max-w-[260px]">
                          {noteText ? (
                            <span
                              title={noteText}
                              className={`block truncate text-xs ${
                                cancelled ? "text-red-500" : "text-slate-500"
                              }`}
                            >
                              {noteText}
                            </span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>

                        <td className="px-4 py-2.5 align-middle">
                          <span
                            className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-full border uppercase"
                            style={{
                              backgroundColor: status.bg,
                              color: status.text,
                              borderColor: status.border,
                            }}
                          >
                            {item.status || "—"}
                          </span>
                        </td>

                        <td className="px-4 py-2.5 text-right align-middle whitespace-nowrap">
                          <span
                            className={`font-bold ${
                              cancelled ? "line-through opacity-50" : ""
                            }`}
                            style={{ color: cfg.color }}
                          >
                            {cfg.sign}
                            {formatAmount(item.amount)}
                          </span>
                        </td>

                        <td className="px-4 py-2.5 text-center align-middle">
                          {!cancelled && Number(item.amount) > 0 ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 px-2 text-xs text-red-600 hover:text-red-700 hover:bg-red-50"
                              onClick={() => openReverseDialog(item)}
                            >
                              <XCircle className="w-3.5 h-3.5 mr-1" />
                              Cancel
                            </Button>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                      </motion.tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </motion.div>
      </div>

      {/* Cancel Payment Dialog */}
      <Dialog
        open={reverseOpen}
        onOpenChange={(open) => !open && closeReverseDialog()}
      >
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Cancel Payment</DialogTitle>
            <DialogDescription>
              Cancel {formatAmount(reverseTarget?.amount)} and restore{" "}
              {cfg.dueWord} dues.
            </DialogDescription>
          </DialogHeader>

          <div>
            <Textarea
              value={reverseReason}
              onChange={(e) => setReverseReason(e.target.value.slice(0, 200))}
              placeholder="Reason *"
              rows={3}
              disabled={reversing}
            />
            <p className="text-xs text-slate-400 mt-1 text-right">
              {reverseReason.length}/200
            </p>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={closeReverseDialog}
              disabled={reversing}
            >
              Close
            </Button>
            <Button
              variant="destructive"
              onClick={handleReverseSubmit}
              disabled={reversing || reverseReason.trim().length < 3}
            >
              {reversing ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <XCircle className="w-4 h-4 mr-2" />
              )}
              Cancel Payment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}