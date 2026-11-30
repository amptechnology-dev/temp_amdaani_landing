"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { format, startOfToday, startOfWeek, startOfMonth } from "date-fns";
import { toast } from "sonner";
import {
  ArrowLeft,
  Receipt,
  Truck,
  ArrowDownCircle,
  ArrowUpCircle,
  Calendar,
  Loader2,
  WalletCards,
  XCircle,
  CreditCard,
  Smartphone,
  Landmark,
  Banknote,
  Wallet,
} from "lucide-react";
import api from "../../utils/api";
import { Button } from "@/components/ui/button";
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
    totalLabel: "Total",
    flowLabel: "Received",
    icon: Receipt,
    HeaderIcon: ArrowDownCircle,
    color: "#10b981",
    bg: "#ecfdf5",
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
    totalLabel: "Total",
    flowLabel: "Paid",
    icon: Truck,
    HeaderIcon: ArrowUpCircle,
    color: "#ef4444",
    bg: "#fef2f2",
    sign: "-",
    dueWord: "purchase",
  },
};

const PAYMENT_ICONS = {
  card: CreditCard,
  upi: Smartphone,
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
  const HeaderIcon = cfg.HeaderIcon;
  const RecordIcon = cfg.icon;

  const [doc, setDoc] = useState(null);
  const [isFetchingDoc, setIsFetchingDoc] = useState(true);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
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

  const filtered = useMemo(() => {
    const start = getStartDate(activeDateFilter);
    return transactions
      .filter((t) => !start || new Date(t.createdAt) >= start)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }, [transactions, activeDateFilter]);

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
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-4xl mx-auto p-4 sm:p-6 space-y-4">
        {/* Header */}
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="icon"
            onClick={onBack}
            className="rounded-full h-9 w-9 shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <div>
            <h1 className="text-lg font-bold text-slate-900">{cfg.title}</h1>
            <p className="text-xs text-slate-400">{cfg.subtitle}</p>
          </div>
        </div>

        {/* Overview card — Total − Paid = Due */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-9 h-9 rounded-lg bg-blue-50 flex items-center justify-center shrink-0">
                <RecordIcon className="w-4 h-4 text-blue-600" />
              </span>
              <div className="min-w-0">
                <p className="font-semibold text-slate-800 truncate">
                  {cfg.numberLabel} #{doc?.invoiceNumber || recordNumber || "..."}
                </p>
                <p className="text-xs text-slate-400 truncate">
                  {doc?.[cfg.partyKey] || "—"}
                  {isDocCancelled && (
                    <span className="ml-2 text-red-500 font-semibold">
                      (Cancelled)
                    </span>
                  )}
                </p>
              </div>
            </div>

            <div className="text-right">
              {isFetchingDoc ? (
                <Loader2 className="w-4 h-4 animate-spin text-slate-400 ml-auto" />
              ) : (
                <>
                  <div className="flex items-center gap-1.5 justify-end">
                    <span className="text-sm font-bold text-slate-700">
                      {formatAmount(grandTotal)}
                    </span>
                    <span className="text-xs text-slate-400">−</span>
                    <span className="text-sm font-semibold text-emerald-600">
                      {formatAmount(amountPaid)}
                    </span>
                    <span className="text-xs text-slate-400">=</span>
                    <span
                      className={`text-base font-bold ${
                        amountDue > 0 ? "text-red-600" : "text-emerald-600"
                      }`}
                    >
                      {formatAmount(amountDue)}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Total − {cfg.flowLabel} = Due
                  </p>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Date filters */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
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
        </div>

        {/* Payments list */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin mb-2" />
              <p className="text-sm">Loading payments...</p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center px-6">
              <WalletCards className="w-10 h-10 text-slate-200 mb-3" />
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
            <div className="divide-y divide-slate-100">
              {filtered.map((item) => {
                const PayIcon = getPaymentIcon(item.paymentMethod);
                const status = getStatusColor(item.status);
                const cancelled = item.status === "cancelled";

                return (
                  <div
                    key={item._id}
                    className="px-4 py-3 hover:bg-slate-50/60 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                          style={{ backgroundColor: cfg.bg }}
                        >
                          <HeaderIcon
                            className="w-4 h-4"
                            style={{ color: cfg.color }}
                          />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-800 capitalize flex items-center gap-1.5">
                            <PayIcon className="w-3.5 h-3.5 text-slate-500" />
                            {item.paymentMethod || "Payment"}
                          </p>
                          <div className="flex items-center gap-1 mt-0.5">
                            <Calendar className="w-3 h-3 text-slate-400" />
                            <p className="text-[11px] text-slate-400">
                              {item.createdAt
                                ? format(
                                    new Date(item.createdAt),
                                    "dd MMM yy hh:mm a",
                                  )
                                : "—"}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <p
                          className={`text-sm font-bold ${
                            cancelled ? "line-through opacity-50" : ""
                          }`}
                          style={{ color: cfg.color }}
                        >
                          {cfg.sign}
                          {formatAmount(item.amount)}
                        </p>
                        <span
                          className="inline-block mt-0.5 text-[10px] font-bold px-2 py-0.5 rounded-full border uppercase"
                          style={{
                            backgroundColor: status.bg,
                            color: status.text,
                            borderColor: status.border,
                          }}
                        >
                          {item.status || "—"}
                        </span>
                      </div>
                    </div>

                    {(item.remarks || item.note || (cancelled && item.cancelReason)) && (
                      <p className="text-[11px] text-slate-500 mt-1 ml-12 line-clamp-2">
                        {cancelled && item.cancelReason
                          ? `Cancel reason: ${item.cancelReason}`
                          : item.remarks || item.note}
                      </p>
                    )}

                    {!cancelled && Number(item.amount) > 0 && (
                      <div className="mt-2 ml-12">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-xs text-red-600 hover:text-red-700 hover:bg-red-50"
                          onClick={() => openReverseDialog(item)}
                        >
                          <XCircle className="w-3.5 h-3.5 mr-1" />
                          Cancel Payment
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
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