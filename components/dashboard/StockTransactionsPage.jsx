"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import {
  format,
  startOfToday,
  startOfWeek,
  startOfMonth,
  subMonths,
} from "date-fns";
import { toast } from "sonner";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  Package,
  ArrowDownCircle,
  ArrowUpCircle,
  SlidersHorizontal,
  Calendar,
  Loader2,
  PackageX,
  Plus,
  RefreshCw,
  FileText,
} from "lucide-react";
import api from "../../utils/api";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import AdjustStockModal from "./AdjustStockModal";

const DATE_FILTERS = [
  { label: "Today", value: "today" },
  { label: "This Week", value: "this_week" },
  { label: "This Month", value: "this_month" },
  { label: "All", value: "all" },
];

function getStartDateFromFilter(filter) {
  switch (filter) {
    case "today":
      return startOfToday();
    case "this_week":
      return startOfWeek(new Date());
    case "this_month":
      return startOfMonth(new Date());
    case "last_month":
      return startOfMonth(subMonths(new Date(), 1));
    default:
      return null; // "all" — no date filter sent to API
  }
}

const TYPE_CONFIG = {
  PURCHASE: {
    icon: ArrowDownCircle,
    color: "#10b981",
    bg: "#ecfdf5",
    label: "Purchase",
  },
  SALE: {
    icon: ArrowUpCircle,
    color: "#ef4444",
    bg: "#fef2f2",
    label: "Sale",
  },
  ADJUSTMENT: {
    icon: SlidersHorizontal,
    color: "#8b5cf6",
    bg: "#f5f3ff",
    label: "Adjustment",
  },
};

function getTypeConfig(type, direction) {
  const base = TYPE_CONFIG[type] || {
    icon: SlidersHorizontal,
    color: "#64748b",
    bg: "#f1f5f9",
    label: type,
  };

  // ADJUSTMENT color/label depends on direction
  if (type === "ADJUSTMENT") {
    const isOut = direction === "OUT";
    return {
      ...base,
      color: isOut ? "#ef4444" : "#10b981",
      bg: isOut ? "#fef2f2" : "#ecfdf5",
      label: isOut ? "Stock Out" : "Stock In",
    };
  }
  return base;
}

const formatAmount = (amount) =>
  `₹${Number(amount || 0).toLocaleString("en-IN")}`;

const formatDateTime = (d) =>
  d ? format(new Date(d), "dd MMM yy, hh:mm a") : "—";

const TONES = {
  neutral: {
    box: "bg-slate-50 border-slate-100",
    label: "text-slate-400",
    value: "text-slate-800",
  },
  green: {
    box: "bg-emerald-50 border-emerald-100",
    label: "text-emerald-500",
    value: "text-emerald-600",
  },
  amber: {
    box: "bg-amber-50 border-amber-100",
    label: "text-amber-500",
    value: "text-amber-600",
  },
  blue: {
    box: "bg-blue-50 border-blue-100",
    label: "text-blue-400",
    value: "text-blue-600",
  },
};

function StatCard({ label, value, tone = "neutral", loading = false }) {
  const t = TONES[tone] || TONES.neutral;
  return (
    <div className={`rounded-xl border px-4 py-2.5 min-w-0 ${t.box}`}>
      <p
        className={`text-[11px] font-semibold uppercase tracking-wide ${t.label}`}
      >
        {label}
      </p>
      {loading ? (
        <Skeleton className="h-6 w-20 mt-1" />
      ) : (
        <p
          className={`text-lg lg:text-xl font-extrabold leading-tight mt-0.5 truncate ${t.value}`}
        >
          {value}
        </p>
      )}
    </div>
  );
}

export default function StockTransactionsPage({
  productId,
  productName,
  onBack,
}) {
  const [product, setProduct] = useState(null);
  const [isFetchingProduct, setIsFetchingProduct] = useState(true);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeDateFilter, setActiveDateFilter] = useState("this_month");
  const [adjustModalOpen, setAdjustModalOpen] = useState(false);

  const currentStock = Number(product?.currentStock ?? 0);
  const costPrice = Number(product?.costPrice ?? 0);
  const totalStockValue = currentStock * costPrice;

  // Always pull FRESH product data (currentStock / costPrice stale hote pare)
  const fetchProduct = useCallback(async () => {
    if (!productId) return;
    try {
      setIsFetchingProduct(true);
      const res = await api.get(`/product/id/${productId}`);
      const data = res?.data?.data || res?.data;
      if (data) setProduct(data);
    } catch (err) {
      console.error("Failed to fetch product:", err);
    } finally {
      setIsFetchingProduct(false);
    }
  }, [productId]);

  const fetchTransactions = useCallback(async () => {
    if (!productId) return;
    try {
      setLoading(true);
      const params = {};
      const startDate = getStartDateFromFilter(activeDateFilter);
      // local date use kora hoyeche (toISOString IST te ek din pichiye dey)
      if (startDate) params.startDate = format(startDate, "yyyy-MM-dd");

      const res = await api.get(`/product/stock-transaction/${productId}`, {
        params,
      });
      setTransactions(res?.success ? res?.data?.docs || [] : []);
    } catch (err) {
      console.error("Failed to fetch stock transactions:", err);
      toast.error("Failed to load stock transactions");
      setTransactions([]);
    } finally {
      setLoading(false);
    }
  }, [productId, activeDateFilter]);

  useEffect(() => {
    fetchProduct();
  }, [fetchProduct]);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([fetchProduct(), fetchTransactions()]);
    setRefreshing(false);
  };

  // After a successful adjustment — refresh BOTH list and product
  const handleAdjusted = async () => {
    await Promise.all([fetchTransactions(), fetchProduct()]);
  };

  // table footer totals
  const stats = useMemo(() => {
    return transactions.reduce(
      (acc, t) => {
        const qty = Number(t.quantity || 0);
        const amt = Number(t.totalAmount || 0);
        if (t.direction === "IN") {
          acc.inQty += qty;
          acc.inAmount += amt;
        } else {
          acc.outQty += qty;
          acc.outAmount += amt;
        }
        return acc;
      },
      { inQty: 0, outQty: 0, inAmount: 0, outAmount: 0 },
    );
  }, [transactions]);

  const netQty = stats.inQty - stats.outQty;

  return (
    <div className="min-h-screen w-full min-w-0 max-w-full bg-slate-50">
      <div className="w-full max-w-[1600px] mx-auto p-4 lg:p-6 space-y-4 min-w-0">
        {/* ---------------- TOP BAR ---------------- */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Button variant="outline" size="sm" onClick={onBack}>
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back
            </Button>
            <div className="min-w-0">
              <h1 className="text-xl lg:text-2xl font-bold leading-tight text-slate-900 truncate">
                Stock Transactions
              </h1>
              <p className="text-sm text-slate-500 hidden sm:block truncate">
                Track every stock movement for this product
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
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
            <Button
              size="sm"
              onClick={() => setAdjustModalOpen(true)}
              className="bg-blue-600 hover:bg-blue-700"
            >
              <Plus className="w-4 h-4 mr-1.5" />
              Adjust Stock
            </Button>
          </div>
        </div>

        {/* ---------------- SUMMARY STRIP ---------------- */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 lg:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
        >
          {/* Product info */}
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-14 h-14 rounded-full bg-blue-50 flex items-center justify-center shrink-0">
              <Package className="w-6 h-6 text-blue-600" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xl font-bold truncate capitalize text-slate-900">
                {product?.name || productName || "Loading..."}
              </h2>
              <p className="text-sm text-slate-500 mt-0.5">
                Stock × Unit Cost = Stock Value
              </p>
            </div>
          </div>

          {/* Stat cards */}
          <div className="grid grid-cols-3 gap-3 lg:min-w-[520px]">
            <StatCard
              label="Current Stock"
              value={String(currentStock)}
              tone="amber"
              loading={isFetchingProduct}
            />
            <StatCard
              label="Unit Cost"
              value={formatAmount(costPrice)}
              loading={isFetchingProduct}
            />
            <StatCard
              label="Stock Value"
              value={formatAmount(totalStockValue)}
              tone="green"
              loading={isFetchingProduct}
            />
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
          className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden min-w-0"
        >
          <div className="flex items-center justify-between gap-2 flex-wrap px-4 py-3 border-b border-slate-200 bg-slate-50">
            <h2 className="text-base font-semibold text-slate-700">
              Stock Movements
            </h2>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="bg-white">
                <FileText className="w-3.5 h-3.5 mr-1.5" />
                {transactions.length} total
              </Badge>
              {transactions.length > 0 && (
                <>
                  <Badge
                    variant="outline"
                    className="bg-white text-emerald-600 border-emerald-200"
                  >
                    In: +{stats.inQty}
                  </Badge>
                  <Badge
                    variant="outline"
                    className="bg-white text-red-600 border-red-200"
                  >
                    Out: -{stats.outQty}
                  </Badge>
                </>
              )}
            </div>
          </div>

          {loading ? (
            <div className="flex flex-col items-center justify-center py-20 text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin mb-2" />
              <p className="text-sm">Loading transactions...</p>
            </div>
          ) : transactions.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center px-6">
              <PackageX className="w-12 h-12 text-slate-200 mb-3" />
              <p className="text-sm font-semibold text-slate-600">
                No Transactions
              </p>
              <p className="text-xs text-slate-400 mt-1">
                {activeDateFilter !== "all"
                  ? `No transactions found for ${
                      DATE_FILTERS.find((f) => f.value === activeDateFilter)
                        ?.label
                    }`
                  : "No stock transactions found"}
              </p>
            </div>
          ) : (
            <div className="w-full max-w-full overflow-x-auto">
              <table className="w-full min-w-[760px] text-sm border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide border-b border-slate-200">
                    <th className="text-left font-semibold px-4 py-2.5 w-10">
                      #
                    </th>
                    <th className="text-left font-semibold px-4 py-2.5">
                      Type
                    </th>
                    <th className="text-left font-semibold px-4 py-2.5">
                      Date
                    </th>
                    <th className="text-right font-semibold px-4 py-2.5">
                      Rate
                    </th>
                    <th className="text-left font-semibold px-4 py-2.5">
                      Remarks
                    </th>
                    <th className="text-right font-semibold px-4 py-2.5">
                      Qty
                    </th>
                    <th className="text-right font-semibold px-4 py-2.5">
                      Amount
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {transactions.map((item, index) => {
                    const config = getTypeConfig(
                      item.transactionType,
                      item.direction,
                    );
                    const Icon = config.icon;
                    const isInbound = item.direction === "IN";

                    return (
                      <motion.tr
                        key={item._id}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{
                          duration: 0.15,
                          delay: Math.min(index, 15) * 0.02,
                        }}
                        className={`border-b border-slate-100 hover:bg-blue-50/50 transition-colors ${
                          index % 2 === 1 ? "bg-slate-50/40" : "bg-white"
                        }`}
                      >
                        <td className="px-4 py-2.5 text-slate-400 align-middle">
                          {index + 1}
                        </td>

                        <td className="px-4 py-2.5 align-middle whitespace-nowrap">
                          <span className="inline-flex items-center gap-2">
                            <span
                              className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                              style={{ backgroundColor: config.bg }}
                            >
                              <Icon
                                className="w-4 h-4"
                                style={{ color: config.color }}
                              />
                            </span>
                            <span className="font-semibold text-slate-800">
                              {config.label}
                            </span>
                          </span>
                        </td>

                        <td className="px-4 py-2.5 align-middle whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5 text-slate-600">
                            <Calendar className="w-3.5 h-3.5 text-slate-400" />
                            {formatDateTime(item.updatedAt)}
                          </div>
                        </td>

                        <td className="px-4 py-2.5 text-right text-slate-600 whitespace-nowrap align-middle">
                          {formatAmount(item.rate)}
                        </td>

                        <td className="px-4 py-2.5 align-middle max-w-[260px]">
                          {item.remarks ? (
                            <span
                              title={item.remarks}
                              className="block truncate text-xs text-slate-500"
                            >
                              {item.remarks}
                            </span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>

                        <td className="px-4 py-2.5 text-right align-middle whitespace-nowrap">
                          <span
                            className="font-bold"
                            style={{
                              color: isInbound ? "#10b981" : "#ef4444",
                            }}
                          >
                            {isInbound ? "+" : "-"}
                            {item.quantity}
                          </span>
                        </td>

                        <td className="px-4 py-2.5 text-right font-semibold text-slate-700 whitespace-nowrap align-middle">
                          {formatAmount(item.totalAmount)}
                        </td>
                      </motion.tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-100 border-t-2 border-slate-200 text-sm font-bold text-slate-800">
                    <td colSpan={5} className="px-4 py-3 text-right">
                      Net Movement
                    </td>
                    <td
                      className={`px-4 py-3 text-right whitespace-nowrap ${
                        netQty >= 0 ? "text-emerald-600" : "text-red-600"
                      }`}
                    >
                      {netQty >= 0 ? "+" : ""}
                      {Number(netQty.toFixed(3))}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {formatAmount(stats.inAmount - stats.outAmount)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </motion.div>
      </div>

      <AdjustStockModal
        open={adjustModalOpen}
        onClose={() => setAdjustModalOpen(false)}
        item={
          product
            ? { ...product, _id: productId }
            : { _id: productId, name: productName, costPrice: 0 }
        }
        onAdjusted={handleAdjusted}
      />
    </div>
  );
}
