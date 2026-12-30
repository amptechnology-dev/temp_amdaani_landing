"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { useTheme } from "../../context/ThemeContext";
import { themeConfig } from "../../utils/ThemeConfig";
import api from "../../utils/api";
import { motion } from "framer-motion";
import { Formik, Form, ErrorMessage } from "formik";
import * as Yup from "yup";
import { toast } from "sonner";

// Icons
import {
  Loader2,
  ArrowLeft,
  Store,
  Phone,
  MapPin,
  FileText,
  CheckCircle,
  Clock,
  AlertCircle,
  IndianRupee,
  RefreshCw,
  Banknote,
  CreditCard,
  Smartphone,
  Landmark,
  Info,
} from "lucide-react";

// shadcn components
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";

const extractErrorMessage = (error) => {
  if (error.response?.data?.errors?.[0]?.message)
    return error.response.data.errors[0].message;
  if (error.response?.data?.message) return error.response.data.message;
  if (error.message) return error.message;
  return "An unexpected error occurred";
};

const formatCurrency = (amount) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
  }).format(amount || 0);

const formatDate = (dateString) =>
  dateString
    ? new Date(dateString).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";

// Date field name backend-er upor depend kore, tai kichu fallback
const getPurchaseDate = (p) =>
  p.date || p.purchaseDate || p.invoiceDate || p.createdAt || null;

const PAYMENT_METHODS = [
  { value: "cash", label: "Cash", icon: Banknote },
  { value: "card", label: "Card", icon: CreditCard },
  { value: "upi", label: "UPI", icon: Smartphone },
  { value: "bank_transfer", label: "Bank Transfer", icon: Landmark },
];

const getStatusMeta = (status) => {
  switch (status?.toLowerCase()) {
    case "paid":
      return {
        color: "text-emerald-700",
        bg: "bg-emerald-50 border-emerald-200",
        icon: CheckCircle,
      };
    case "partial":
      return {
        color: "text-orange-700",
        bg: "bg-orange-50 border-orange-200",
        icon: Clock,
      };
    case "unpaid":
      return {
        color: "text-red-700",
        bg: "bg-red-50 border-red-200",
        icon: AlertCircle,
      };
    default:
      return {
        color: "text-slate-600",
        bg: "bg-slate-50 border-slate-200",
        icon: Info,
      };
  }
};

// Payment form validation
const paymentSchema = (dueAmount) =>
  Yup.object().shape({
    amount: Yup.number()
      .typeError("Amount must be a number")
      .positive("Amount must be positive")
      .required("Amount is required")
      .max(dueAmount, `Amount cannot exceed due amount (₹${dueAmount})`)
      .min(1, "Amount must be at least ₹1"),
    paymentMethod: Yup.string()
      .oneOf(["cash", "card", "upi", "bank_transfer"], "Invalid payment method")
      .required("Payment method is required"),
    note: Yup.string().max(100, "Note cannot exceed 100 characters"),
  });

export default function VendorDueDetailsPage() {
  const { theme } = useTheme();
  const currentTheme = themeConfig[theme];
  const router = useRouter();
  const params = useParams();
  const id = params?.id;

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [vendor, setVendor] = useState(null);
  const [invoices, setInvoices] = useState([]);
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [isPaymentDialogOpen, setIsPaymentDialogOpen] = useState(false);

  const fetchDueDetails = useCallback(async () => {
    if (!id) return;
    try {
      const res = await api.get(`/vendor/due/${id}`);
      if (res.success || res.data?.success) {
        setVendor(res.data.vendor);
        setInvoices(res.data.purchases || []);
      }
    } catch (error) {
      toast.error(`Failed to load due details: ${extractErrorMessage(error)}`);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [id]);

  useEffect(() => {
    fetchDueDetails();
  }, [fetchDueDetails]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchDueDetails();
    toast.success("Due details refreshed!");
  };

  const openPaymentDialog = (invoice) => {
    setSelectedInvoice(invoice);
    setIsPaymentDialogOpen(true);
  };

  const handlePaymentSubmit = async (values, { setSubmitting, resetForm }) => {
    try {
      const response = await api.post(
        `/purchase/add-payment/${selectedInvoice._id}`,
        {
          amount: parseFloat(values.amount),
          paymentMethod: values.paymentMethod,
          note: values.note || "",
        },
      );

      if (response.success || response.data?.success) {
        toast.success("Payment sent successfully!");
        resetForm();
        setIsPaymentDialogOpen(false);
        setSelectedInvoice(null);
        await fetchDueDetails();
      } else {
        throw new Error(
          response.data?.message || response.message || "Payment failed",
        );
      }
    } catch (error) {
      toast.error(extractErrorMessage(error) || "Failed to process payment.");
    } finally {
      setSubmitting(false);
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

  if (!vendor) {
    return (
      <div className={`min-h-screen w-full ${currentTheme.background}`}>
        <div className="w-full max-w-[1600px] mx-auto p-4 lg:p-6">
          <div className="flex flex-col items-center justify-center py-24 text-center bg-white rounded-2xl border border-slate-200">
            <AlertCircle className="w-16 h-16 text-red-400 mb-4" />
            <h3 className="text-lg font-bold text-slate-800 mb-1">
              Vendor Not Found
            </h3>
            <p className="text-sm text-slate-400 max-w-sm mb-4">
              Unable to load vendor due details. Please try again.
            </p>
            <Button onClick={fetchDueDetails}>
              <RefreshCw className="w-4 h-4 mr-2" />
              Retry
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const totalDue = invoices.reduce((s, i) => s + (i.amountDue || 0), 0);
  const totalGrand = invoices.reduce((s, i) => s + (i.grandTotal || 0), 0);
  const totalPaid = invoices.reduce((s, i) => s + (i.amountPaid || 0), 0);
  const unpaidCount = invoices.filter(
    (inv) => inv.paymentStatus === "unpaid",
  ).length;
  const partialCount = invoices.filter(
    (inv) => inv.paymentStatus === "partial",
  ).length;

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
                Vendor Due Details
              </h1>
              <p className="text-sm text-slate-500 hidden sm:block">
                Outstanding purchases and payment settlement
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
              <Store className="w-6 h-6 text-blue-600" />
            </div>
            <div className="min-w-0">
              <h2
                className={`text-xl font-bold capitalize truncate ${currentTheme.text}`}
              >
                {vendor.name}
              </h2>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-500 mt-0.5">
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5" />
                  {vendor.mobile || "—"}
                </span>
                {vendor.address && (
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate max-w-[320px]">
                      {vendor.address}
                    </span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Stat cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 lg:min-w-[640px]">
            <div className="rounded-xl bg-red-50 border border-red-100 px-4 py-2.5">
              <p className="text-[11px] font-semibold text-red-400 uppercase tracking-wide">
                Total Due
              </p>
              <p className="text-xl font-extrabold text-red-600 leading-tight mt-0.5">
                {formatCurrency(totalDue)}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-100 px-4 py-2.5">
              <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide">
                Purchases
              </p>
              <p className="text-xl font-bold text-slate-800 leading-tight mt-0.5">
                {invoices.length}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-100 px-4 py-2.5">
              <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide">
                Unpaid
              </p>
              <p className="text-xl font-bold text-red-600 leading-tight mt-0.5">
                {unpaidCount}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-100 px-4 py-2.5">
              <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide">
                Partial
              </p>
              <p className="text-xl font-bold text-orange-600 leading-tight mt-0.5">
                {partialCount}
              </p>
            </div>
          </div>
        </motion.div>

        {/* ---------------- PURCHASES TABLE ---------------- */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden"
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 bg-slate-50">
            <h2 className="text-base font-semibold text-slate-700">
              Due Purchases
            </h2>
            <Badge variant="outline" className="bg-white">
              <FileText className="w-3.5 h-3.5 mr-1.5" />
              {invoices.length} total
            </Badge>
          </div>

          {invoices.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <CheckCircle className="w-14 h-14 text-emerald-400 mb-3" />
              <h3 className="text-base font-bold text-slate-800 mb-1">
                No Due Purchases
              </h3>
              <p className="text-sm text-slate-400">
                All purchases for this vendor are fully paid.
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
                      Purchase
                    </th>
                    <th className="text-left font-semibold px-4 py-2.5">
                      Date
                    </th>
                    <th className="text-left font-semibold px-4 py-2.5">
                      Status
                    </th>
                    <th className="text-right font-semibold px-4 py-2.5">
                      Grand Total
                    </th>
                    <th className="text-right font-semibold px-4 py-2.5">
                      Paid
                    </th>
                    <th className="text-right font-semibold px-4 py-2.5">
                      Due
                    </th>
                    <th className="text-center font-semibold px-4 py-2.5 w-36">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((invoice, index) => {
                    const statusMeta = getStatusMeta(invoice.paymentStatus);
                    const StatusIcon = statusMeta.icon;
                    const progressPct =
                      invoice.grandTotal > 0
                        ? Math.min(
                            100,
                            (invoice.amountPaid / invoice.grandTotal) * 100,
                          )
                        : 0;

                    return (
                      <motion.tr
                        key={invoice._id}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ duration: 0.15, delay: index * 0.02 }}
                        className={`border-b border-slate-100 hover:bg-blue-50/50 transition-colors ${
                          index % 2 === 1 ? "bg-slate-50/40" : "bg-white"
                        }`}
                      >
                        <td className="px-4 py-2.5 text-slate-400">
                          {index + 1}
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-slate-800 whitespace-nowrap">
                          {invoice.invoiceNumber}
                        </td>
                        <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">
                          {formatDate(getPurchaseDate(invoice))}
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-bold whitespace-nowrap ${statusMeta.bg} ${statusMeta.color}`}
                            >
                              <StatusIcon className="w-3 h-3" />
                              {invoice.paymentStatus?.toUpperCase()}
                            </span>
                            {invoice.paymentStatus === "partial" && (
                              <span className="text-[11px] text-slate-400 whitespace-nowrap">
                                {progressPct.toFixed(0)}% paid
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-right text-slate-700 whitespace-nowrap">
                          {formatCurrency(invoice.grandTotal)}
                          {invoice.returnedAmount > 0 && (
                            <p className="text-[10px] text-red-600">
                              Returned {formatCurrency(invoice.returnedAmount)}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right font-medium text-blue-600 whitespace-nowrap">
                          {formatCurrency(invoice.amountPaid)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-extrabold text-red-600 whitespace-nowrap">
                          {formatCurrency(invoice.amountDue)}
                        </td>
                        <td className="px-4 py-2.5 text-center">
                          <Button
                            size="sm"
                            className="h-8"
                            disabled={invoice.paymentStatus === "paid"}
                            onClick={() => openPaymentDialog(invoice)}
                          >
                            <IndianRupee className="w-3.5 h-3.5 mr-1" />
                            Send
                          </Button>
                        </td>
                      </motion.tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-50 border-t-2 border-slate-200 text-sm font-bold">
                    <td className="px-4 py-3" colSpan={4}>
                      <span className="text-slate-600 uppercase text-xs tracking-wide">
                        Total
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right text-slate-800 whitespace-nowrap">
                      {formatCurrency(totalGrand)}
                    </td>
                    <td className="px-4 py-3 text-right text-blue-600 whitespace-nowrap">
                      {formatCurrency(totalPaid)}
                    </td>
                    <td className="px-4 py-3 text-right text-red-600 whitespace-nowrap">
                      {formatCurrency(totalDue)}
                    </td>
                    <td className="px-4 py-3" />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </motion.div>
      </div>

      {/* ---------------- SEND PAYMENT DIALOG ---------------- */}
      <Dialog
        open={isPaymentDialogOpen}
        onOpenChange={(open) => {
          if (!open) {
            setIsPaymentDialogOpen(false);
            setSelectedInvoice(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle>Send Payment</DialogTitle>
            <DialogDescription>
              Record a payment against this purchase invoice.
            </DialogDescription>
          </DialogHeader>

          {selectedInvoice && (
            <>
              <div className="rounded-xl bg-slate-50 border border-slate-100 p-3.5 space-y-1.5">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-500">Purchase Number</span>
                  <span className="font-medium text-slate-800">
                    {selectedInvoice.invoiceNumber || "N/A"}
                  </span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-500">Grand Total</span>
                  <span className="font-medium text-slate-800">
                    {formatCurrency(
                      Math.round(selectedInvoice.grandTotal) || 0,
                    )}
                  </span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-500">Already Paid</span>
                  <span className="font-medium text-blue-600">
                    {formatCurrency(selectedInvoice.amountPaid || 0)}
                  </span>
                </div>
                <Separator className="my-1.5" />
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-red-600">
                    Due Amount
                  </span>
                  <span className="text-base font-bold text-red-600">
                    {formatCurrency(selectedInvoice.amountDue)}
                  </span>
                </div>
              </div>

              <Formik
                initialValues={{
                  amount:
                    selectedInvoice.amountDue > 0
                      ? String(Math.round(selectedInvoice.amountDue))
                      : "",
                  paymentMethod: "cash",
                  note: "",
                }}
                validationSchema={paymentSchema(selectedInvoice.amountDue)}
                onSubmit={handlePaymentSubmit}
                enableReinitialize
              >
                {({
                  isSubmitting,
                  values,
                  errors,
                  touched,
                  handleChange,
                  handleBlur,
                  setFieldValue,
                }) => (
                  <Form className="space-y-4">
                    <div>
                      <Label htmlFor="amount">Payment Amount</Label>
                      <div className="relative mt-1">
                        <IndianRupee className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                        <Input
                          id="amount"
                          name="amount"
                          value={values.amount}
                          onChange={(e) =>
                            setFieldValue(
                              "amount",
                              e.target.value.replace(/[^0-9.]/g, ""),
                            )
                          }
                          onBlur={handleBlur}
                          placeholder="0"
                          disabled={selectedInvoice.amountDue <= 0}
                          className={`pl-9 pr-16 ${
                            errors.amount && touched.amount
                              ? "border-red-500"
                              : ""
                          }`}
                        />
                        {selectedInvoice.amountDue > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setFieldValue(
                                "amount",
                                String(selectedInvoice.amountDue),
                              )
                            }
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-semibold text-blue-600 hover:text-blue-700 px-2 py-1 rounded-md hover:bg-blue-50"
                          >
                            Full
                          </button>
                        )}
                      </div>
                      <ErrorMessage
                        name="amount"
                        component="div"
                        className="text-red-500 text-sm mt-1"
                      />
                      {selectedInvoice.amountDue <= 0 && (
                        <p className="text-xs text-slate-400 italic mt-1">
                          This purchase is already fully paid.
                        </p>
                      )}
                    </div>

                    <div>
                      <Label>Payment Method</Label>
                      <div className="grid grid-cols-4 gap-2 mt-1.5">
                        {PAYMENT_METHODS.map((m) => {
                          const MethodIcon = m.icon;
                          const isActive = values.paymentMethod === m.value;
                          return (
                            <button
                              key={m.value}
                              type="button"
                              onClick={() =>
                                setFieldValue("paymentMethod", m.value)
                              }
                              className={`flex flex-col items-center gap-1 py-2.5 rounded-xl border text-xs font-medium transition-colors ${
                                isActive
                                  ? "bg-blue-600 border-blue-600 text-white"
                                  : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                              }`}
                            >
                              <MethodIcon className="w-4 h-4" />
                              {m.label}
                            </button>
                          );
                        })}
                      </div>
                      <ErrorMessage
                        name="paymentMethod"
                        component="div"
                        className="text-red-500 text-sm mt-1"
                      />
                    </div>

                    <div>
                      <Label htmlFor="note">Payment Reference / Note</Label>
                      <Textarea
                        id="note"
                        name="note"
                        value={values.note}
                        onChange={handleChange}
                        onBlur={handleBlur}
                        placeholder="Optional note (max 100 characters)"
                        className="mt-1"
                        rows={2}
                      />
                      <ErrorMessage
                        name="note"
                        component="div"
                        className="text-red-500 text-sm mt-1"
                      />
                    </div>

                    <DialogFooter>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setIsPaymentDialogOpen(false)}
                        disabled={isSubmitting}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="submit"
                        disabled={
                          isSubmitting ||
                          !values.amount ||
                          selectedInvoice.amountDue <= 0
                        }
                      >
                        {isSubmitting ? (
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        ) : (
                          <CheckCircle className="w-4 h-4 mr-2" />
                        )}
                        Send Payment
                      </Button>
                    </DialogFooter>
                  </Form>
                )}
              </Formik>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
