"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { format } from "date-fns";
import { toast } from "sonner";
import { motion } from "framer-motion";
import {
  Loader2,
  ArrowLeft,
  User,
  Store,
  Phone,
  MapPin,
  RefreshCw,
  XCircle,
  Calendar,
  WalletCards,
  AlertCircle,
  FileText,
  CreditCard,
  Smartphone,
  Landmark,
  Banknote,
  Wallet,
} from "lucide-react";
import { useTheme } from "../../context/ThemeContext";
import { themeConfig } from "../../utils/ThemeConfig";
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

const MODE = {
  customer: {
    title: "Due Received",
    partyLabel: "Customer",
    PartyIcon: User,
    detailUrl: (id) => `/invoice/due-received/customers/${id}`,
    reverseUrl: (txId) => `/invoice/payment/${txId}/reverse`,
    totalLabel: "Total Received",
    flowLabel: "Received",
    refLabel: "Invoice",
    dueWord: "invoice",
    color: "#059669",
    softBg: "bg-emerald-50",
    softBorder: "border-emerald-100",
    softText: "text-emerald-500",
    sign: "+",
  },
  vendor: {
    title: "Due Paid",
    partyLabel: "Vendor",
    PartyIcon: Store,
    detailUrl: (id) => `/purchase/due-paid/vendors/${id}`,
    reverseUrl: (txId) => `/purchase/payment/${txId}/reverse`,
    totalLabel: "Total Paid",
    flowLabel: "Paid",
    refLabel: "Purchase",
    dueWord: "purchase",
    color: "#DC2626",
    softBg: "bg-red-50",
    softBorder: "border-red-100",
    softText: "text-red-400",
    sign: "-",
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

const extractErrorMessage = (error) => {
  if (error?.response?.data?.errors?.[0]?.message)
    return error.response.data.errors[0].message;
  if (error?.response?.data?.message) return error.response.data.message;
  if (error?.message) return error.message;
  return "An unexpected error occurred";
};

export default function DueReceivedDetailsPage({ type = "customer" }) {
  const cfg = MODE[type] || MODE.customer;
  const PartyIcon = cfg.PartyIcon;
  const { theme } = useTheme();
  const currentTheme = themeConfig[theme];
  const router = useRouter();
  const params = useParams();
  const id = params?.id;

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [party, setParty] = useState(null);
  const [summary, setSummary] = useState({
    totalAmount: 0,
    paymentCount: 0,
    cancelledCount: 0,
  });
  const [transactions, setTransactions] = useState([]);

  // cancel payment dialog
  const [reverseOpen, setReverseOpen] = useState(false);
  const [reverseTarget, setReverseTarget] = useState(null);
  const [reverseReason, setReverseReason] = useState("");
  const [reversing, setReversing] = useState(false);

  const fetchData = useCallback(async () => {
    if (!id) return;
    try {
      const res = await api.get(cfg.detailUrl(id));
      const payload = res?.data;
      if (res?.success !== false && payload) {
        setParty(payload.party || null);
        setSummary(
          payload.summary || {
            totalAmount: 0,
            paymentCount: 0,
            cancelledCount: 0,
          },
        );
        setTransactions(payload.transactions || []);
      }
    } catch (error) {
      setParty(null);
      toast.error(`Failed to load details: ${extractErrorMessage(error)}`);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [id, cfg]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchData();
  };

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
        await fetchData();
      } else {
        throw new Error(res?.message || res?.data?.message || "Cancel failed");
      }
    } catch (error) {
      toast.error(extractErrorMessage(error) || "Failed to cancel payment.");
    } finally {
      setReversing(false);
    }
  };

  if (loading) {
    return (
      <div className={`min-h-screen w-full ${currentTheme.background}`}>
        <div className="w-full max-w-[1600px] mx-auto p-4 lg:p-6 space-y-4">
          <Skeleton className="h-10 w-full rounded-xl" />
          <Skeleton className="h-28 w-full rounded-2xl" />
          <Skeleton className="h-72 w-full rounded-2xl" />
        </div>
      </div>
    );
  }

  if (!party) {
    return (
      <div className={`min-h-screen w-full ${currentTheme.background}`}>
        <div className="w-full max-w-[1600px] mx-auto p-4 lg:p-6">
          <div className="flex flex-col items-center justify-center py-24 text-center bg-white rounded-2xl border border-slate-200">
            <AlertCircle className="w-16 h-16 text-red-400 mb-4" />
            <h3 className="text-lg font-bold text-slate-800 mb-1">
              {cfg.partyLabel} Not Found
            </h3>
            <p className="text-sm text-slate-400 max-w-sm mb-4">
              No {cfg.title.toLowerCase()} records found.
            </p>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => router.back()}>
                <ArrowLeft className="w-4 h-4 mr-2" />
                Back
              </Button>
              <Button onClick={fetchData}>
                <RefreshCw className="w-4 h-4 mr-2" />
                Retry
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen w-full ${currentTheme.background}`}>
      <div className="w-full max-w-[1600px] mx-auto p-4 lg:p-6 space-y-4">
        {/* ---------------- TOP BAR ---------------- */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Button variant="outline" size="sm" onClick={() => router.back()}>
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back
            </Button>
            <div className="min-w-0">
              <h1
                className={`text-xl lg:text-2xl font-bold leading-tight ${currentTheme.text}`}
              >
                {cfg.partyLabel} {cfg.title} Details
              </h1>
              <p className="text-sm text-slate-500 hidden sm:block">
                All {cfg.title.toLowerCase()} transactions for this{" "}
                {cfg.partyLabel.toLowerCase()}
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
          {/* Profile */}
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-14 h-14 rounded-full bg-blue-50 flex items-center justify-center shrink-0">
              <PartyIcon className="w-6 h-6 text-blue-600" />
            </div>
            <div className="min-w-0">
              <h2
                className={`text-xl font-bold capitalize truncate ${currentTheme.text}`}
              >
                {party.name || "—"}
              </h2>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-500 mt-0.5">
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5" />
                  {party.mobile || "—"}
                </span>
                {party.address && (
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate max-w-[320px]">
                      {party.address}
                    </span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Stat cards */}
          <div className="grid grid-cols-3 gap-3 lg:min-w-[520px]">
            <div
              className={`rounded-xl border px-4 py-2.5 ${cfg.softBg} ${cfg.softBorder}`}
            >
              <p
                className={`text-[11px] font-semibold uppercase tracking-wide ${cfg.softText}`}
              >
                {cfg.totalLabel}
              </p>
              <p
                className="text-xl font-extrabold leading-tight mt-0.5"
                style={{ color: cfg.color }}
              >
                {formatAmount(summary.totalAmount)}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-100 px-4 py-2.5">
              <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide">
                Payments
              </p>
              <p className="text-xl font-bold text-slate-800 leading-tight mt-0.5">
                {summary.paymentCount}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-100 px-4 py-2.5">
              <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide">
                Cancelled
              </p>
              <p className="text-xl font-bold text-red-600 leading-tight mt-0.5">
                {summary.cancelledCount}
              </p>
            </div>
          </div>
        </motion.div>

        {/* ---------------- TRANSACTIONS TABLE ---------------- */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden"
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 bg-slate-50">
            <h2 className="text-base font-semibold text-slate-700">
              {cfg.title} Transactions
            </h2>
            <Badge variant="outline" className="bg-white">
              <FileText className="w-3.5 h-3.5 mr-1.5" />
              {transactions.length} total
            </Badge>
          </div>

          {transactions.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center px-6">
              <WalletCards className="w-12 h-12 text-slate-200 mb-3" />
              <p className="text-sm font-semibold text-slate-600">
                No Transactions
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
                      {cfg.refLabel}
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
                  {transactions.map((item, index) => {
                    const PayIcon = getPaymentIcon(item.paymentMethod);
                    const status = getStatusColor(item.status);
                    const cancelled = item.status === "cancelled";
                    const noteText =
                      cancelled && item.cancelReason
                        ? `Cancel reason: ${item.cancelReason}`
                        : item.note;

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
                          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                            <FileText className="w-3.5 h-3.5 text-slate-400" />
                            #{item.refNumber || "—"}
                          </span>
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
                          {item.status === "completed" &&
                          Number(item.amount) > 0 ? (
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