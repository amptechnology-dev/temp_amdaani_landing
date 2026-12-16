"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { toast } from "sonner";
import {
  Search,
  Plus,
  X,
  Loader2,
  ClipboardList,
  Pencil,
  Calendar,
  Phone,
  RefreshCw,
  Truck,
  FileText,
  CheckCircle2,
  User,
  Printer,
  Layers,
  ScrollText,
} from "lucide-react";

import api from "../../utils/api";
import { useAuth } from "../../context/AuthContext";
import {
  generateRunningSheetHTML,
  generateChallanHTML,
} from "../../utils/runningSheetTemplate";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";

// ── constants ───────────────────────────────────────────────────────────
export const ORDER_STATUS = [
  "order_taken",
  "approved",
  "invoiced",
  "partially_delivered",
  "delivered",
];

const STATUS_META = {
  order_taken: { label: "Order Taken", cls: "bg-amber-500 text-white" },
  approved: { label: "Approved", cls: "bg-blue-600 text-white" },
  invoiced: { label: "Invoiced", cls: "bg-purple-600 text-white" },
  partially_delivered: {
    label: "Partially Delivered",
    cls: "bg-orange-500 text-white",
  },
  delivered: { label: "Delivered", cls: "bg-green-600 text-white" },
};

const EDITABLE_STATUS = ["order_taken", "approved"];
const INVOICEABLE_STATUS = ["approved"];
const DELIVERABLE_STATUS = ["invoiced", "partially_delivered"];
const SHOW_QTY_STATUS = ["invoiced", "partially_delivered", "delivered"];

// ── helpers ─────────────────────────────────────────────────────────────
const currency = (v) => `₹${Number(v || 0).toFixed(2)}`;
const safe = (v) =>
  v === undefined || v === null || v === "" ? "-" : String(v);
const num = (v) => Number(v || 0);
const fmtQty = (n) =>
  Number(n || 0)
    .toFixed(3)
    .replace(/\.?0+$/, "");

const fmtDate = (d) => {
  if (!d) return "-";
  const dt = new Date(d);
  return isNaN(dt.getTime()) ? "-" : format(dt, "dd MMM yyyy");
};

const toInputDate = (date) => {
  if (!date) return "";
  const d = new Date(date);
  if (isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const getStatus = (o) => String(o?.status || "order_taken").toLowerCase();

const getCustomerName = (o) =>
  o?.customerName || o?.customerDetails?.name || o?.customer?.name || "-";
const getCustomerMobile = (o) =>
  o?.customerMobile || o?.customerDetails?.mobile || o?.customer?.mobile || "";

const getCreatedByName = (o) => o?.createdBy?.name || "-";
const getDeliveryDate = (o) => o?.actualDeliveryDate || o?.deliveryDate;

const getItemName = (it) =>
  it?.name || (typeof it?.product === "object" ? it?.product?.name : "") || "-";

const getItemProductPrice = (it) => num(it?.productPrice ?? it?.sellingPrice);

const productIdOf = (it) =>
  String(typeof it?.product === "object" ? it?.product?._id : it?.product);

const itemPending = (it) =>
  Math.max(
    0,
    Math.round((num(it?.invoicedQty) - num(it?.deliveredQty)) * 1000) / 1000,
  );

const sumItems = (o, field) =>
  (o?.items || []).reduce((s, it) => s + num(it?.[field]), 0);

const getOrderTotal = (o) => {
  const direct = o?.grandTotal ?? o?.totalAmount ?? o?.total;
  if (direct !== undefined && direct !== null) return Number(direct);
  return (o?.items || []).reduce(
    (s, it) => s + num(it.sellingPrice) * num(it.quantity),
    0,
  );
};

const errMsg = (err, fb) =>
  err?.response?.data?.errors?.[0]?.message ||
  err?.response?.data?.message ||
  err?.message ||
  fb;

// delivery → order → customer, ei order-e address khoje
const resolveDeliveryAddress = async (order, delivery) => {
  const saved =
    delivery?.deliveryAddress?.trim() ||
    order?.deliveryAddress?.trim() ||
    order?.customer?.deliveryAddress?.trim();
  if (saved) return saved;

  const customerId = order?.customer?._id || order?.customer;
  if (!customerId) return "";

  try {
    const res = await api.get("/customer?limit=500");
    const customer = (res?.data?.docs || []).find((c) => c._id === customerId);
    return customer?.deliveryAddress?.trim() || "";
  } catch {
    return "";
  }
};

function AddedTag() {
  return (
    <span className="ml-1.5 inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded bg-fuchsia-50 text-fuchsia-700 border border-fuchsia-200 align-middle">
      Added at invoice
    </span>
  );
}

const Req = () => <span className="text-red-500 ml-0.5">*</span>;
const FieldError = ({ msg }) =>
  msg ? (
    <p className="mt-1 text-[11px] font-medium text-red-500">{msg}</p>
  ) : null;
const errCls = (on) => (on ? " border-red-400 ring-2 ring-red-200" : "");

// Order item-এর invoice line (invoice number + batch)
function ItemInvoiceInfo({ doc, item }) {
  const pid = productIdOf(item);
  const lines = (doc?.invoiceDetails?.items || []).filter(
    (l) => String(l.product) === pid,
  );
  if (!lines.length) return null;
  const invNo = doc?.invoiceDetails?.invoiceNumber;
  const invQty = lines.reduce((s, l) => s + num(l.quantity), 0);
  return (
    <div className="mt-1 space-y-0.5 text-[11px] font-normal">
      {invNo && (
        <div className="text-blue-600">
          Invoice: {invNo} (Qty {fmtQty(invQty)})
        </div>
      )}
      {lines
        .filter((l) => l.batchNo)
        .map((l, k) => (
          <div key={k} className="text-slate-400">
            Batch {l.batchNo} : {fmtQty(l.quantity)}
          </div>
        ))}
    </div>
  );
}

function StatusBadge({ status }) {
  const meta = STATUS_META[status] || STATUS_META.order_taken;
  return <Badge className={`text-[11px] ${meta.cls}`}>{meta.label}</Badge>;
}

const STATUS_FILTERS = [
  { key: "pending_delivery", label: "Pending Delivery" },
  ...ORDER_STATUS.map((s) => ({ key: s, label: STATUS_META[s].label })),
];

const inputCls =
  "w-full h-9 px-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400 bg-white";

function DeliveryDialog({ open, onClose, orders, saving, onSubmit }) {
  const [form, setForm] = useState({
    deliveredBy: "",
    deliveredByPhone: "",
    lorryNumber: "",
    deliveryAddress: "",
    challanNo: "",
    challanDate: "",
  });
  const [qty, setQty] = useState({});
  const [errors, setErrors] = useState({});
  const fieldRefs = useRef({});
  const setRef = (k) => (el) => {
    if (el) fieldRefs.current[k] = el;
  };

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setForm({
      deliveredBy: "",
      deliveredByPhone: "",
      lorryNumber: "",
      deliveryAddress:
        orders.length === 1
          ? orders[0].deliveryAddress ||
            orders[0].customer?.deliveryAddress ||
            ""
          : "",
      challanNo: "",
      challanDate: toInputDate(new Date()),
    });
    const initial = {};
    orders.forEach((o) =>
      (o.items || []).forEach((it) => {
        const p = itemPending(it);
        if (p > 0) initial[`${o._id}:${productIdOf(it)}`] = String(p);
      }),
    );
    setQty(initial);
  }, [open, orders]);

  const clearErr = (key) =>
    setErrors((p) => {
      if (!p[key]) return p;
      const next = { ...p };
      delete next[key];
      return next;
    });

  // error field-এ scroll + focus
  const fail = (key, msg) => {
    setErrors({ [key]: msg });
    toast.error(msg);
    const el = fieldRefs.current[key];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      setTimeout(() => el.focus?.({ preventScroll: true }), 350);
    }
  };

  const setField = (k) => (e) => {
    setForm((p) => ({ ...p, [k]: e.target.value }));
    clearErr(k);
  };

  const changeQty = (key, raw) => {
    let v = raw.replace(/[^\d.]/g, "");
    const parts = v.split(".");
    if (parts.length > 2) v = parts[0] + "." + parts.slice(1).join("");
    setQty((p) => ({ ...p, [key]: v }));
    clearErr(`qty:${key}`);
  };

  const clampQty = (key, pending) =>
    setQty((p) => {
      const n = parseFloat(p[key]);
      const v = isNaN(n) ? 0 : Math.min(Math.max(n, 0), pending);
      return { ...p, [key]: String(v) };
    });

  const totalQty = Object.values(qty).reduce(
    (s, v) => s + (parseFloat(v) || 0),
    0,
  );

  const submit = () => {
    if (!form.deliveredBy.trim())
      return fail("deliveredBy", "Delivered By is required");
    if (!/^\d{10}$/.test(form.deliveredByPhone.trim()))
      return fail("deliveredByPhone", "Enter a valid 10 digit phone number");

    const entries = [];
    let firstPendingKey = null;
    for (const o of orders) {
      const items = [];
      for (const it of o.items || []) {
        const key = `${o._id}:${productIdOf(it)}`;
        if (!firstPendingKey && itemPending(it) > 0) firstPendingKey = key;
        const q = parseFloat(qty[key]) || 0;
        if (!(q > 0)) continue;
        if (q > itemPending(it) + 1e-9) {
          return fail(
            `qty:${key}`,
            `${getItemName(it)}: only ${fmtQty(itemPending(it))} pending in #${o.orderNumber}`,
          );
        }
        items.push({ product: productIdOf(it), quantity: q });
      }
      if (items.length) entries.push({ order: o._id, items });
    }
    if (!entries.length)
      return fail(
        firstPendingKey ? `qty:${firstPendingKey}` : "deliveredBy",
        "Enter a delivery quantity for at least one item",
      );

    const payload = {
      deliveredBy: form.deliveredBy.trim(),
      deliveredByPhone: form.deliveredByPhone.trim(),
      orders: entries,
    };
    if (form.lorryNumber.trim()) payload.lorryNumber = form.lorryNumber.trim();
    if (form.challanNo.trim()) payload.challanNo = form.challanNo.trim();
    if (form.challanDate) payload.challanDate = form.challanDate;
    if (orders.length === 1 && form.deliveryAddress.trim())
      payload.deliveryAddress = form.deliveryAddress.trim();

    onSubmit(payload);
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && !saving && onClose()}>
      <DialogContent className="max-w-3xl w-full max-h-[92vh] p-0 flex flex-col overflow-hidden gap-0">
        <DialogHeader className="px-5 py-3 border-b shrink-0">
          <DialogTitle className="text-base font-semibold text-slate-800">
            Deliver {orders.length} Order{orders.length !== 1 ? "s" : ""}
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 overflow-auto p-5 space-y-4 bg-slate-50">
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3 bg-white border border-slate-200 rounded-xl p-4">
            <div>
              <label className="text-xs font-medium text-slate-500 mb-1 block">
                Delivered By
                <Req />
              </label>
              <input
                ref={setRef("deliveredBy")}
                value={form.deliveredBy}
                onChange={setField("deliveredBy")}
                placeholder="Delivery person name"
                className={inputCls + errCls(errors.deliveredBy)}
                autoFocus
              />
              <FieldError msg={errors.deliveredBy} />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-500 mb-1 block">
                Phone Number
                <Req />
              </label>
              <input
                ref={setRef("deliveredByPhone")}
                value={form.deliveredByPhone}
                onChange={(e) => {
                  setForm((p) => ({
                    ...p,
                    deliveredByPhone: e.target.value.replace(/\D/g, ""),
                  }));
                  clearErr("deliveredByPhone");
                }}
                maxLength={10}
                inputMode="numeric"
                placeholder="10 digit mobile"
                className={inputCls + errCls(errors.deliveredByPhone)}
              />
              <FieldError msg={errors.deliveredByPhone} />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-500 mb-1 block">
                Vehicle Number{" "}
                <span className="text-slate-300">(optional)</span>
              </label>
              <input
                value={form.lorryNumber}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    lorryNumber: e.target.value.toUpperCase(),
                  }))
                }
                placeholder="e.g. WB23AB1234"
                className={inputCls}
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-500 mb-1 block">
                Challan No{" "}
                <span className="text-slate-300">
                  (single order only, else auto)
                </span>
              </label>
              <input
                value={form.challanNo}
                onChange={setField("challanNo")}
                placeholder="Auto"
                className={inputCls}
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-500 mb-1 block">
                Challan Date <span className="text-slate-300">(optional)</span>
              </label>
              <input
                type="date"
                value={form.challanDate}
                onChange={setField("challanDate")}
                className={inputCls}
              />
            </div>
            {orders.length === 1 && (
              <div className="col-span-2 md:col-span-3">
                <label className="text-xs font-medium text-slate-500 mb-1 block">
                  Delivery Address{" "}
                  <span className="text-slate-300">(optional)</span>
                </label>
                <input
                  value={form.deliveryAddress}
                  onChange={setField("deliveryAddress")}
                  maxLength={150}
                  placeholder="Delivery address"
                  className={inputCls}
                />
              </div>
            )}
          </div>

          {orders.map((o) => {
            const pendingItems = (o.items || []).filter(
              (it) => itemPending(it) > 0,
            );
            return (
              <div
                key={o._id}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden"
              >
                <div className="flex items-center justify-between px-4 py-2.5 bg-slate-50 border-b border-slate-200">
                  <span className="text-sm font-semibold text-slate-800">
                    #{o.orderNumber}
                    <span className="ml-2 font-normal text-slate-500">
                      {getCustomerName(o)}
                    </span>
                  </span>
                  <StatusBadge status={getStatus(o)} />
                </div>
                {orders.length > 1 && o.deliveryAddress && (
                  <p className="px-4 py-1.5 text-xs text-slate-500 border-b border-slate-100">
                    Delivery Address: {o.deliveryAddress}
                  </p>
                )}
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-slate-500 text-xs uppercase tracking-wide">
                        <th className="text-left font-semibold px-4 py-2">
                          Product
                        </th>
                        <th className="text-right font-semibold px-3 py-2">
                          Invoiced
                        </th>
                        <th className="text-right font-semibold px-3 py-2">
                          Delivered
                        </th>
                        <th className="text-right font-semibold px-3 py-2">
                          Pending
                        </th>
                        <th className="text-right font-semibold px-4 py-2 w-36">
                          Deliver Now
                          <Req />
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pendingItems.length === 0 ? (
                        <tr>
                          <td
                            colSpan={5}
                            className="px-4 py-3 text-center text-slate-400 text-xs"
                          >
                            Nothing pending in this order
                          </td>
                        </tr>
                      ) : (
                        pendingItems.map((it) => {
                          const key = `${o._id}:${productIdOf(it)}`;
                          const ek = `qty:${key}`;
                          const pending = itemPending(it);
                          return (
                            <tr key={key}>
                              <td className="px-4 py-2 font-medium text-slate-800">
                                {getItemName(it)}
                                <span className="ml-1 text-xs text-slate-400">
                                  {it.unit}
                                </span>
                                {it.addedInInvoice && <AddedTag />}
                              </td>
                              <td className="px-3 py-2 text-right text-slate-600">
                                {fmtQty(it.invoicedQty)}
                              </td>
                              <td className="px-3 py-2 text-right text-slate-600">
                                {fmtQty(it.deliveredQty)}
                              </td>
                              <td className="px-3 py-2 text-right font-semibold text-orange-600">
                                {fmtQty(pending)}
                              </td>
                              <td className="px-4 py-2">
                                <input
                                  ref={setRef(ek)}
                                  value={qty[key] ?? ""}
                                  onChange={(e) =>
                                    changeQty(key, e.target.value)
                                  }
                                  onBlur={() => clampQty(key, pending)}
                                  inputMode="decimal"
                                  className={`w-24 h-8 text-right px-2 border rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500 ml-auto block ${
                                    errors[ek]
                                      ? "border-red-400 ring-2 ring-red-200"
                                      : "border-slate-200"
                                  }`}
                                />
                                {errors[ek] && (
                                  <p className="mt-1 text-[11px] text-right font-medium text-red-500">
                                    {errors[ek]}
                                  </p>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>

        <DialogFooter className="px-5 py-3 border-t shrink-0 sm:justify-between items-center">
          <span className="text-sm text-slate-500">
            Total delivering:{" "}
            <b className="text-slate-800">{fmtQty(totalQty)}</b>
          </span>
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button
              onClick={submit}
              disabled={saving}
              className="bg-green-600 hover:bg-green-700 text-white"
            >
              {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Deliver & Generate Loading Sheet
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Main list page ──────────────────────────────────────────────────────
export default function OrderListPage({
  orders,
  isLoading,
  onRefresh,
  onCreateNew,
  onEditOrder,
}) {
  const router = useRouter();
  const auth = useAuth();
  const contextStoredata =
    auth?.storedata || auth?.store || auth?.storeData || null;

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [staffFilter, setStaffFilter] = useState("all");
  const [limit, setLimit] = useState(10);
  const [page, setPage] = useState(1);

  const [detailOpen, setDetailOpen] = useState(false);
  const [detail, setDetail] = useState(null);
  const [loadingId, setLoadingId] = useState(null);
  const [statusLoadingId, setStatusLoadingId] = useState(null);

  // multi select
  const [selected, setSelected] = useState([]);

  // delivery dialog
  const [deliverOpen, setDeliverOpen] = useState(false);
  const [deliverOrders, setDeliverOrders] = useState([]);
  const [deliverSaving, setDeliverSaving] = useState(false);

  // running sheet
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetHtml, setSheetHtml] = useState("");
  const sheetRef = useRef(null);

  const [sheetTitle, setSheetTitle] = useState("Loading Sheet");
  const [docBusy, setDocBusy] = useState(null);
  const [sheetsOpen, setSheetsOpen] = useState(false);

  const staffOptions = useMemo(() => {
    const m = new Map();
    orders.forEach((o) => {
      if (o.createdBy?._id)
        m.set(String(o.createdBy._id), o.createdBy.name || "Staff");
    });
    return [...m.entries()];
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((o) => {
      const matchesSearch =
        !q ||
        getCustomerName(o).toLowerCase().includes(q) ||
        getCustomerMobile(o).includes(q) ||
        getCreatedByName(o).toLowerCase().includes(q) ||
        String(o.orderNumber || "")
          .toLowerCase()
          .includes(q);
      if (!matchesSearch) return false;

      const st = getStatus(o);
      if (statusFilter === "pending_delivery") {
        if (!DELIVERABLE_STATUS.includes(st)) return false;
      } else if (statusFilter !== "all" && st !== statusFilter) return false;

      if (staffFilter !== "all" && String(o.createdBy?._id) !== staffFilter)
        return false;
      return true;
    });
  }, [orders, searchQuery, statusFilter, staffFilter]);

  useEffect(() => {
    setPage(1);
  }, [searchQuery, statusFilter, staffFilter, limit]);

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / limit));
  const pagedOrders = filteredOrders.slice((page - 1) * limit, page * limit);

  // ── selection ──
  const deliverableFiltered = useMemo(
    () =>
      filteredOrders.filter((o) => DELIVERABLE_STATUS.includes(getStatus(o))),
    [filteredOrders],
  );
  const allSelected =
    deliverableFiltered.length > 0 &&
    deliverableFiltered.every((o) => selected.includes(o._id));

  const toggleOne = (id) =>
    setSelected((p) =>
      p.includes(id) ? p.filter((x) => x !== id) : [...p, id],
    );

  const toggleAll = () =>
    setSelected(allSelected ? [] : deliverableFiltered.map((o) => o._id));

  const selectedOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          selected.includes(o._id) && DELIVERABLE_STATUS.includes(getStatus(o)),
      ),
    [orders, selected],
  );

  // ── actions ──
  const openDetail = async (o) => {
    try {
      setLoadingId(o._id);
      const res = await api.get(`/order/id/${o._id}`);
      const doc = res?.data?.data || res?.data || o;
      setDetail(doc);
      setDetailOpen(true);
    } catch {
      toast.error("Failed to load order details");
    } finally {
      setLoadingId(null);
    }
  };

  const handleEdit = (orderId) => {
    setDetailOpen(false);
    onEditOrder(orderId);
  };

  const handleCreateInvoice = (orderId) => {
    setDetailOpen(false);
    router.push(`/dashboard/sales?fromOrder=${orderId}`);
  };

  const approveOrder = async (orderId) => {
    try {
      setStatusLoadingId(orderId);
      const res = await api.put(`/order/status/${orderId}`, {
        status: "approved",
      });
      if (res?.success === false) throw new Error(res?.message || "Failed");
      toast.success("Order approved");
      setDetailOpen(false);
      await onRefresh();
    } catch (err) {
      toast.error(
        err?.response?.data?.errors?.[0]?.message ||
          err?.response?.data?.message ||
          err?.message ||
          "Failed to update status",
      );
    } finally {
      setStatusLoadingId(null);
    }
  };

  const openDeliver = (list) => {
    setDeliverOrders(list);
    setDeliverOpen(true);
  };

  const getFreshStore = async () => {
    let store = contextStoredata || {};
    try {
      const r = await api.get("/store");
      const d = r?.data?.data || r?.data;
      if (d && typeof d === "object") store = { ...store, ...d };
    } catch {
      /* use context store */
    }
    return store;
  };

  const showRunningSheet = async (result) => {
    const store = await getFreshStore();
    setSheetTitle(
      result?.sheetNumber
        ? `Loading Sheet #${result.sheetNumber}`
        : "Loading Sheet",
    );
    setSheetHtml(generateRunningSheetHTML({ storedata: store, result }));
    setSheetOpen(true);
  };

  const showChallan = async (challan) => {
    const store = await getFreshStore();
    setSheetTitle(`Delivery Challan #${challan?.challanNumber || ""}`);
    setSheetHtml(generateChallanHTML({ storedata: store, challan }));
    setSheetOpen(true);
  };

  // সব order মিলিয়ে total loading sheet
  const openFullSheet = async (sheetId) => {
    const key = `sheet:${sheetId}`;
    try {
      setDocBusy(key);
      const res = await api.get(`/order/loading-sheet/${sheetId}`);
      if (res?.success === false) throw new Error(res?.message || "Failed");
      await showRunningSheet(res?.data?.data || res?.data);
    } catch (err) {
      toast.error(errMsg(err, "Failed to load loading sheet"));
    } finally {
      setDocBusy(null);
    }
  };

  // Delivery-র challan (পুরোনো delivery হলে backend নতুন বানিয়ে দেয়)
  const openDeliveryChallan = async (d) => {
    if (!detail?._id || !d?._id) return;
    const key = `challan:${d._id}`;
    try {
      setDocBusy(key);
      const res = await api.post(`/order/challan/${detail._id}/${d._id}`);
      if (res?.success === false) throw new Error(res?.message || "Failed");
      const challan = res?.data?.data || res?.data;
      const deliveryAddress =
        challan?.deliveryAddress?.trim() ||
        (await resolveDeliveryAddress(detail, d));
      await showChallan({ ...challan, deliveryAddress });
      if (!d.challan) {
        const r = await api.get(`/order/id/${detail._id}`);
        setDetail(r?.data?.data || r?.data || detail);
      }
    } catch (err) {
      toast.error(errMsg(err, "Failed to load challan"));
    } finally {
      setDocBusy(null);
    }
  };

  const submitDelivery = async (payload) => {
    try {
      setDeliverSaving(true);
      const res = await api.post("/order/deliver", payload);
      if (res?.success === false)
        throw new Error(res?.message || "Delivery failed");
      const result = res?.data?.data || res?.data;

      toast.success("Delivery recorded");
      setDeliverOpen(false);
      setDeliverOrders([]);
      setDetailOpen(false);
      setSelected([]);

      await showRunningSheet(result);
      await onRefresh();
    } catch (err) {
      toast.error(
        err?.response?.data?.errors?.[0]?.message ||
          err?.response?.data?.message ||
          err?.message ||
          "Delivery failed",
      );
    } finally {
      setDeliverSaving(false);
    }
  };

  // শুধু এই order-এর অংশ
  const reprintSheet = (d) =>
    showRunningSheet({
      deliveredAt: d.deliveredAt,
      deliveredBy: d.deliveredBy,
      deliveredByPhone: d.deliveredByPhone,
      lorryNumber: d.lorryNumber,
      orders: [
        {
          orderNumber: detail.orderNumber,
          customerName: detail.customerName,
          deliveryAddress: d.deliveryAddress || detail.deliveryAddress || "",
          invoiceNumber:
            d.invoiceNumber || detail.invoiceDetails?.invoiceNumber || "",
          items: d.items || [],
        },
      ],
    });

  const printSheet = () => {
    const win = sheetRef.current?.contentWindow;
    if (!win) return;
    win.focus();
    win.print();
  };

  const detailStatus = getStatus(detail);
  const canEditDetail = EDITABLE_STATUS.includes(detailStatus);
  const canInvoiceDetail = INVOICEABLE_STATUS.includes(detailStatus);
  const canDeliverDetail = DELIVERABLE_STATUS.includes(detailStatus);
  const showQtyCols = SHOW_QTY_STATUS.includes(detailStatus);
  const isDetailBusy = statusLoadingId === detail?._id;

  return (
    <div className="min-h-screen p-3 md:p-4 bg-slate-50">
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <ClipboardList className="w-5 h-5 text-blue-600" />
          <div>
            <h1 className="text-xl md:text-2xl font-bold text-slate-900">
              Orders
            </h1>
            <p className="text-sm text-slate-400">
              Take, track and invoice customer orders
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="text-sm h-9"
            onClick={() => setSheetsOpen(true)}
          >
            <Layers className="w-4 h-4 mr-1.5" />
            Loading Sheets
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="text-sm h-9"
            onClick={onRefresh}
            disabled={isLoading}
          >
            <RefreshCw
              className={`w-4 h-4 mr-1.5 ${isLoading ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
          <Button onClick={onCreateNew} size="sm" className="text-sm h-9 px-4">
            <Plus className="w-4 h-4 mr-1.5" />
            New Order
          </Button>
        </div>
      </div>

      {/* Search + staff + limit */}
      <div className="flex gap-2 mb-3 flex-wrap">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <Input
            placeholder="Search by customer, phone, order number or created by…"
            className="pl-9 h-9 text-sm rounded-lg"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <X
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 cursor-pointer text-gray-400"
            />
          )}
        </div>

        <Select value={staffFilter} onValueChange={setStaffFilter}>
          <SelectTrigger className="w-[180px] h-9 text-sm">
            <SelectValue placeholder="Created by" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all" className="text-sm">
              All Staff
            </SelectItem>
            {staffOptions.map(([id, name]) => (
              <SelectItem key={id} value={id} className="text-sm">
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={limit} onValueChange={(v) => setLimit(Number(v))}>
          <SelectTrigger className="w-[110px] h-9 text-sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {[10, 25, 50, 100].map((x) => (
              <SelectItem key={x} value={x} className="text-sm">
                {x} / page
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Status chips */}
      <div className="flex gap-2 overflow-x-auto pb-1 mb-3 no-scrollbar">
        {[{ key: "all", label: "All" }, ...STATUS_FILTERS].map((chip) => {
          const active = statusFilter === chip.key;
          return (
            <button
              key={chip.key}
              onClick={() => setStatusFilter(chip.key)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium whitespace-nowrap border transition-colors ${
                active
                  ? "bg-blue-50 text-blue-600 border-blue-200"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
              }`}
            >
              {active && <span>✓</span>}
              {chip.label}
            </button>
          );
        })}
      </div>

      {/* Bulk action bar */}
      {selectedOrders.length > 0 && (
        <div className="flex items-center justify-between bg-blue-50 border border-blue-200 rounded-lg px-3 py-2 mb-3">
          <span className="text-sm font-medium text-blue-700">
            {selectedOrders.length} order
            {selectedOrders.length !== 1 ? "s" : ""} selected
          </span>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              className="h-8 text-sm"
              onClick={() => setSelected([])}
            >
              Clear
            </Button>
            <Button
              size="sm"
              className="h-8 text-sm bg-green-600 hover:bg-green-700 text-white"
              onClick={() => openDeliver(selectedOrders)}
            >
              <Truck className="w-3.5 h-3.5 mr-1.5" />
              Deliver Selected
            </Button>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between px-3 py-2.5 border-b border-slate-200 bg-slate-50">
          <span className="text-base font-semibold text-slate-700">Orders</span>
          <span className="text-sm text-slate-400">
            Showing {pagedOrders.length} of {filteredOrders.length}
          </span>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-14 text-slate-400 text-sm">
            <Loader2 className="w-5 h-5 mr-2 animate-spin" />
            Loading orders...
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 text-center">
            <ClipboardList className="w-11 h-11 text-slate-300 mb-2" />
            <p className="text-base font-semibold text-slate-700">
              No Orders Found
            </p>
            <p className="text-sm text-slate-400 max-w-xs mt-0.5 mb-3">
              {searchQuery
                ? `No orders match "${searchQuery}".`
                : "Start by taking your first order."}
            </p>
            {!searchQuery && (
              <Button onClick={onCreateNew} size="sm" className="text-sm h-9">
                <Plus className="w-4 h-4 mr-1.5" />
                New Order
              </Button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide border-b border-slate-200">
                  <th className="px-3 py-2 w-8">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleAll}
                      disabled={deliverableFiltered.length === 0}
                      title="Select all deliverable orders in this filter"
                      className="w-4 h-4 accent-blue-600"
                    />
                  </th>
                  <th className="text-left font-semibold px-3 py-2 w-14">
                    SL No
                  </th>
                  <th className="text-left font-semibold px-3 py-2">
                    Order No
                  </th>
                  <th className="text-left font-semibold px-3 py-2">
                    Order Date
                  </th>
                  <th className="text-left font-semibold px-3 py-2">
                    Staff Name
                  </th>
                  <th className="text-left font-semibold px-3 py-2">
                    Delivery Date
                  </th>
                  <th className="text-right font-semibold px-3 py-2">Amount</th>
                  <th className="text-center font-semibold px-3 py-2">
                    Status
                  </th>
                  <th className="text-center font-semibold px-3 py-2">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody>
                {pagedOrders.map((o, index) => {
                  const st = getStatus(o);
                  const deliverable = DELIVERABLE_STATUS.includes(st);
                  return (
                    <tr
                      key={o._id}
                      onClick={() => openDetail(o)}
                      className={`cursor-pointer border-b border-slate-100 last:border-0 hover:bg-blue-50/60 transition-colors ${
                        index % 2 === 1 ? "bg-slate-50/40" : "bg-white"
                      }`}
                    >
                      <td
                        className="px-3 py-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {deliverable && (
                          <input
                            type="checkbox"
                            checked={selected.includes(o._id)}
                            onChange={() => toggleOne(o._id)}
                            className="w-4 h-4 accent-blue-600"
                          />
                        )}
                      </td>

                      {/* SL No */}
                      <td className="px-3 py-2 text-slate-400 text-sm align-middle">
                        {(page - 1) * limit + index + 1}
                      </td>

                      {/* Order No (নিচে ছোট করে customer) */}
                      <td className="px-3 py-2 align-middle whitespace-nowrap">
                        <div className="text-slate-800 font-semibold text-sm">
                          #{o.orderNumber}
                        </div>
                        <div className="text-xs text-slate-400 truncate max-w-[180px]">
                          {getCustomerName(o)}
                          {getCustomerMobile(o)
                            ? ` · ${getCustomerMobile(o)}`
                            : ""}
                        </div>
                      </td>

                      {/* Order Date (calendar icon ছাড়া) */}
                      <td className="px-3 py-2 text-slate-600 text-sm align-middle whitespace-nowrap">
                        {fmtDate(o.orderDate || o.createdAt)}
                      </td>

                      {/* Staff Name */}
                      <td className="px-3 py-2 text-slate-600 text-sm align-middle whitespace-nowrap">
                        <span className="flex items-center gap-1.5">
                          <User className="w-3.5 h-3.5 text-slate-400" />
                          {getCreatedByName(o)}
                        </span>
                      </td>

                      {/* Delivery Date */}
                      <td className="px-3 py-2 text-slate-600 text-sm align-middle whitespace-nowrap">
                        <span className="flex items-center gap-1.5">
                          <Truck className="w-3.5 h-3.5 text-slate-400" />
                          {fmtDate(getDeliveryDate(o))}
                        </span>
                      </td>

                      {/* Amount */}
                      <td className="px-3 py-2 text-right align-middle whitespace-nowrap">
                        <span className="text-blue-600 font-bold text-sm">
                          {currency(getOrderTotal(o))}
                        </span>
                      </td>

                      {/* Status */}
                      <td className="px-3 py-2 text-center align-middle">
                        <StatusBadge status={st} />
                      </td>

                      {/* Action */}
                      <td
                        className="px-3 py-2 text-center align-middle whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {loadingId === o._id || statusLoadingId === o._id ? (
                          <Loader2 className="w-4 h-4 animate-spin text-slate-400 mx-auto" />
                        ) : (
                          <div className="flex items-center justify-center gap-1.5">
                            {st === "order_taken" && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-8 px-3 text-sm text-green-700 border-green-200 hover:bg-green-50"
                                onClick={() => approveOrder(o._id)}
                              >
                                <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                                Approve
                              </Button>
                            )}
                            {deliverable && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-8 px-3 text-sm text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                                onClick={() => openDeliver([o])}
                              >
                                <Truck className="w-3.5 h-3.5 mr-1" />
                                Deliver
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 px-3 text-sm"
                              disabled={!EDITABLE_STATUS.includes(st)}
                              onClick={() => onEditOrder(o._id)}
                            >
                              <Pencil className="w-3.5 h-3.5 mr-1" />
                              Edit
                            </Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pagination */}
      {!isLoading && filteredOrders.length > 0 && (
        <div className="flex justify-between items-center mt-3">
          <Button
            variant="outline"
            size="sm"
            className="text-sm h-9"
            disabled={page === 1}
            onClick={() => setPage((p) => p - 1)}
          >
            Previous
          </Button>
          <p className="text-sm text-slate-500">
            Page {page} of {totalPages}
          </p>
          <Button
            variant="outline"
            size="sm"
            className="text-sm h-9"
            disabled={page === totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      )}

      {/* ── Detail dialog ── */}
      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-w-4xl w-full max-h-[92vh] p-0 flex flex-col overflow-hidden gap-0">
          <DialogHeader className="px-5 py-3 border-b shrink-0 space-y-2.5">
            <DialogTitle className="flex items-center gap-2 text-base md:text-lg font-semibold text-slate-800">
              <span>Order</span>
              <span className="text-slate-500 font-normal">
                #{detail?.orderNumber}
              </span>
              {detail && <StatusBadge status={detailStatus} />}
            </DialogTitle>

            <div className="flex gap-2 flex-wrap">
              <Button
                size="sm"
                variant="outline"
                disabled={!canEditDetail}
                onClick={() => handleEdit(detail._id)}
              >
                <Pencil className="w-3.5 h-3.5 mr-1.5" />
                Edit
              </Button>

              {detailStatus === "order_taken" && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={isDetailBusy}
                  onClick={() => approveOrder(detail._id)}
                  className="text-green-700 border-green-200 hover:bg-green-50"
                >
                  {isDetailBusy ? (
                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                  )}
                  Approve
                </Button>
              )}

              {canDeliverDetail && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => openDeliver([detail])}
                  className="text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                >
                  <Truck className="w-3.5 h-3.5 mr-1.5" />
                  Deliver
                </Button>
              )}

              <Button
                size="sm"
                disabled={!canInvoiceDetail}
                onClick={() => handleCreateInvoice(detail._id)}
                className="bg-blue-600 hover:bg-blue-700 text-white"
              >
                <FileText className="w-3.5 h-3.5 mr-1.5" />
                Create Invoice
              </Button>
            </div>

            {detail && detailStatus === "order_taken" && (
              <p className="text-xs text-amber-600">
                Invoice can be created after the order is approved
              </p>
            )}
          </DialogHeader>

          {detail && (
            <div className="flex-1 overflow-auto p-5 space-y-4 bg-slate-50">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-white border border-slate-200 rounded-xl p-4">
                <Info label="Customer" value={getCustomerName(detail)} />
                <Info label="Mobile" value={safe(getCustomerMobile(detail))} />
                <Info
                  label="Order Date"
                  value={fmtDate(detail.orderDate || detail.createdAt)}
                />
                <Info
                  label="Delivery Date"
                  value={fmtDate(getDeliveryDate(detail))}
                />
                <Info label="Created By" value={safe(detail.createdBy?.name)} />
                <Info label="Created At" value={fmtDate(detail.createdAt)} />
                {detail.customerAddress && (
                  <div className="col-span-2 md:col-span-4 text-sm text-slate-800">
                    <span className="text-slate-400">Address: </span>
                    {detail.customerAddress}
                  </div>
                )}
                {detail.deliveryAddress && (
                  <div className="col-span-2 md:col-span-4 text-sm text-slate-800">
                    <span className="text-slate-400">Delivery Address: </span>
                    {detail.deliveryAddress}
                  </div>
                )}
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
                        <th className="text-left font-semibold px-4 py-2.5 w-10">
                          #
                        </th>
                        <th className="text-left font-semibold px-4 py-2.5">
                          Product
                        </th>
                        <th className="text-right font-semibold px-3 py-2.5">
                          Order Qty
                        </th>
                        {showQtyCols && (
                          <>
                            <th className="text-right font-semibold px-3 py-2.5">
                              Invoice Qty
                            </th>
                            <th className="text-right font-semibold px-3 py-2.5">
                              Delivered Qty
                            </th>
                          </>
                        )}
                        <th className="text-right font-semibold px-3 py-2.5">
                          Product Price
                        </th>
                        <th className="text-right font-semibold px-3 py-2.5">
                          Order Price
                        </th>
                        <th className="text-right font-semibold px-4 py-2.5">
                          Total
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(detail.items || []).map((it, i) => (
                        <tr key={it._id || i}>
                          <td className="px-4 py-2.5 text-slate-400">
                            {i + 1}
                          </td>
                          <td className="px-4 py-2.5 font-medium text-slate-800">
                            {getItemName(it)}
                            {it.addedInInvoice && <AddedTag />}
                            <ItemInvoiceInfo doc={detail} item={it} />
                          </td>
                          <td className="px-3 py-2.5 text-right text-slate-600">
                            {it.addedInInvoice ? "-" : fmtQty(it.quantity)}
                          </td>
                          {showQtyCols && (
                            <>
                              <td className="px-3 py-2.5 text-right text-slate-600">
                                {fmtQty(it.invoicedQty)}
                              </td>
                              <td className="px-3 py-2.5 text-right font-semibold text-green-700">
                                {fmtQty(it.deliveredQty)}
                              </td>
                            </>
                          )}
                          <td className="px-3 py-2.5 text-right text-slate-500">
                            {currency(getItemProductPrice(it))}
                          </td>
                          <td className="px-3 py-2.5 text-right text-slate-700 font-medium">
                            {currency(it.sellingPrice)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-semibold text-blue-600">
                            {currency(num(it.sellingPrice) * num(it.quantity))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-50 font-semibold text-slate-800">
                        <td
                          colSpan={showQtyCols ? 7 : 5}
                          className="px-4 py-3 text-right"
                        >
                          TOTAL
                        </td>
                        <td className="px-4 py-3 text-right">
                          {currency(getOrderTotal(detail))}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              {(detail.deliveries || []).length > 0 && (
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-sm font-semibold text-slate-700">
                    Delivery History
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-slate-500 text-xs uppercase tracking-wide">
                          <th className="text-left font-semibold px-4 py-2">
                            Date
                          </th>
                          <th className="text-left font-semibold px-3 py-2">
                            Delivered By
                          </th>
                          <th className="text-left font-semibold px-3 py-2">
                            Vehicle No
                          </th>
                          <th className="text-left font-semibold px-3 py-2">
                            Items
                          </th>
                          <th className="px-4 py-2" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {detail.deliveries.map((d, i) => (
                          <tr key={d._id || i}>
                            <td className="px-4 py-2 whitespace-nowrap text-slate-600">
                              {fmtDate(d.deliveredAt)}
                            </td>
                            <td className="px-3 py-2 text-slate-700">
                              {safe(d.deliveredBy)}
                              {d.deliveredByPhone
                                ? ` · ${d.deliveredByPhone}`
                                : ""}
                              {d.deliveryAddress && (
                                <div className="text-[11px] text-slate-400">
                                  Delivery: {d.deliveryAddress}
                                </div>
                              )}
                            </td>
                            <td className="px-3 py-2 text-slate-600">
                              {safe(d.lorryNumber)}
                            </td>
                            <td className="px-3 py-2 text-slate-600">
                              <div className="space-y-1">
                                {(d.items || []).map((x, k) => (
                                  <div key={k}>
                                    <span className="font-medium text-slate-700">
                                      {x.name}
                                    </span>{" "}
                                    × {fmtQty(x.quantity)}
                                    {x.addedInInvoice && <AddedTag />}
                                    {d.invoiceNumber && (
                                      <div className="text-[11px] text-blue-600">
                                        Invoice: {d.invoiceNumber} (Qty{" "}
                                        {fmtQty(x.quantity)})
                                      </div>
                                    )}
                                    {(x.batches || []).length > 0 && (
                                      <div className="text-[11px] text-slate-400">
                                        {x.batches
                                          .map(
                                            (y) =>
                                              `Batch ${y.batchNo}: ${fmtQty(y.quantity)}`,
                                          )
                                          .join(", ")}
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                              {d.challanNo && (
                                <div className="mt-1 text-[11px] text-slate-400">
                                  Challan: {d.challanNo}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-2 text-right">
                              <div className="flex flex-col items-end gap-1">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 px-2 text-xs"
                                  onClick={() => reprintSheet(d)}
                                >
                                  <Printer className="w-3 h-3 mr-1" />
                                  Loading Sheet
                                </Button>
                                {d.loadingSheet && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 px-2 text-xs"
                                    disabled={
                                      docBusy === `sheet:${d.loadingSheet}`
                                    }
                                    onClick={() =>
                                      openFullSheet(d.loadingSheet)
                                    }
                                  >
                                    <Layers className="w-3 h-3 mr-1" />
                                    Full Sheet
                                  </Button>
                                )}
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 px-2 text-xs text-blue-700 border-blue-200"
                                  disabled={docBusy === `challan:${d._id}`}
                                  onClick={() => openDeliveryChallan(d)}
                                >
                                  {docBusy === `challan:${d._id}` ? (
                                    <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                                  ) : (
                                    <ScrollText className="w-3 h-3 mr-1" />
                                  )}
                                  Challan
                                </Button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Delivery dialog */}
      <DeliveryDialog
        open={deliverOpen}
        onClose={() => {
          setDeliverOpen(false);
          setDeliverOrders([]);
        }}
        orders={deliverOrders}
        saving={deliverSaving}
        onSubmit={submitDelivery}
      />

      {/* Running sheet dialog */}
      <Dialog open={sheetOpen} onOpenChange={setSheetOpen}>
        <DialogContent className="max-w-5xl w-full h-[92vh] p-0 flex flex-col overflow-hidden gap-0">
          <DialogHeader className="px-5 py-3 border-b shrink-0 space-y-2.5">
            <DialogTitle className="text-base md:text-lg font-semibold text-slate-800">
              {sheetTitle}
            </DialogTitle>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={printSheet}>
                <Printer className="w-3.5 h-3.5 mr-1.5" />
                Print / Save as PDF
              </Button>
            </div>
          </DialogHeader>
          <div className="flex-1 overflow-auto bg-slate-100 p-4 md:p-6">
            <div className="mx-auto h-full max-w-[850px] bg-white shadow-md rounded-md overflow-hidden">
              <iframe
                ref={sheetRef}
                title="running-sheet"
                srcDoc={sheetHtml}
                className="w-full h-full border-0 bg-white"
              />
            </div>
          </div>
        </DialogContent>
      </Dialog>
      <LoadingSheetsDialog
        open={sheetsOpen}
        onClose={() => setSheetsOpen(false)}
        onView={openFullSheet}
        busyKey={docBusy}
      />
    </div>
  );
}

// সব loading sheet-এর list (multi-order delivery-র total)
function LoadingSheetsDialog({ open, onClose, onView, busyKey }) {
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [search]);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await api.get("/order/loading-sheet", {
          params: { page, limit: 20, search: search.trim() },
        });
        const d = res?.data?.data || res?.data || {};
        setList(d.docs || []);
        setTotalPages(d.totalPages || 1);
      } catch {
        toast.error("Failed to load loading sheets");
      } finally {
        setLoading(false);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [open, page, search]);

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-5xl w-full max-h-[92vh] p-0 flex flex-col overflow-hidden gap-0">
        <DialogHeader className="px-5 py-3 border-b shrink-0 space-y-2.5">
          <DialogTitle className="text-base md:text-lg font-semibold text-slate-800 flex items-center gap-2">
            <Layers className="w-4 h-4 text-blue-600" />
            Loading Sheets
          </DialogTitle>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input
              placeholder="Search by sheet no, order, invoice, customer, vehicle…"
              className="pl-9 h-9 text-sm rounded-lg"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-auto bg-slate-50 p-4">
          {loading ? (
            <div className="flex items-center justify-center py-14 text-slate-400 text-sm">
              <Loader2 className="w-5 h-5 mr-2 animate-spin" />
              Loading...
            </div>
          ) : list.length === 0 ? (
            <p className="text-center text-sm text-slate-400 py-14">
              No loading sheets found
            </p>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
                    <th className="text-left font-semibold px-4 py-2.5">
                      Sheet No
                    </th>
                    <th className="text-left font-semibold px-3 py-2.5">
                      Date
                    </th>
                    <th className="text-left font-semibold px-3 py-2.5">
                      Delivered By
                    </th>
                    <th className="text-left font-semibold px-3 py-2.5">
                      Vehicle
                    </th>
                    <th className="text-left font-semibold px-3 py-2.5">
                      Orders / Invoices
                    </th>
                    <th className="text-right font-semibold px-3 py-2.5">
                      Total Qty
                    </th>
                    <th className="px-4 py-2.5" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {list.map((s) => (
                    <tr key={s._id} className="align-top">
                      <td className="px-4 py-2.5 font-semibold text-slate-800 whitespace-nowrap">
                        #{s.sheetNumber}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap">
                        {s.deliveredAt
                          ? format(
                              new Date(s.deliveredAt),
                              "dd MMM yyyy, hh:mm a",
                            )
                          : "-"}
                      </td>
                      <td className="px-3 py-2.5 text-slate-700">
                        {safe(s.deliveredBy)}
                        {s.deliveredByPhone ? (
                          <div className="text-xs text-slate-400">
                            {s.deliveredByPhone}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">
                        {safe(s.lorryNumber)}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">
                        <div className="font-medium text-slate-700">
                          {s.source === "invoice"
                            ? "Direct Invoice"
                            : `${s.totalOrders || (s.orders || []).length} order(s)`}
                        </div>
                        <div className="text-xs text-slate-400">
                          {(s.orders || [])
                            .map((o) =>
                              o.orderNumber
                                ? `#${o.orderNumber}${o.invoiceNumber ? ` → ${o.invoiceNumber}` : ""}`
                                : `Invoice ${o.invoiceNumber || "-"}${o.customerName ? ` (${o.customerName})` : ""}`,
                            )
                            .join(", ")}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-blue-600">
                        {fmtQty(s.totalQty)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-xs"
                          disabled={busyKey === `sheet:${s._id}`}
                          onClick={() => onView(s._id)}
                        >
                          {busyKey === `sheet:${s._id}` ? (
                            <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                          ) : (
                            <Printer className="w-3 h-3 mr-1" />
                          )}
                          View
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {totalPages > 1 && (
          <DialogFooter className="px-5 py-3 border-t shrink-0 sm:justify-between items-center">
            <Button
              variant="outline"
              size="sm"
              disabled={page === 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous
            </Button>
            <span className="text-sm text-slate-500">
              Page {page} of {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page === totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Info({ label, value }) {
  return (
    <div className="min-w-0">
      <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide mb-0.5">
        {label}
      </div>
      <div className="text-sm font-medium text-slate-800 truncate">{value}</div>
    </div>
  );
}
