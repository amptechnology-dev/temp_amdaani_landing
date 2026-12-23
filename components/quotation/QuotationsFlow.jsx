"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { format } from "date-fns";
import {
  Plus, Pencil, Printer, FileText, CheckCircle2, Loader2,
  Search, X, RefreshCw, User, ScrollText, FileCheck2, Lock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import api from "../../utils/api";
import QuotationPreviewDialog from "./QuotationPreviewDialog";
import { useAuth } from "../../context/AuthContext";
import NewQuotationFormPage from "./NewQuotationFormPage";

// ── constants ───────────────────────────────────────────────────────────
const STATUS_META = {
  pending: { label: "Pending", cls: "bg-amber-500 text-white" },
  approved: { label: "Approved", cls: "bg-blue-600 text-white" },
  proforma: { label: "Proforma", cls: "bg-teal-600 text-white" },
  invoiced: { label: "Invoiced", cls: "bg-purple-600 text-white" },
};
const STATUS_FILTERS = [
  { key: "all", label: "All" },
  { key: "pending", label: "Pending" },
  { key: "approved", label: "Approved" },
  { key: "proforma", label: "Proforma" },
  { key: "invoiced", label: "Invoiced" },
];
const PAYMENT_METHODS = [
  ["cash", "Cash"],
  ["upi", "UPI"],
  ["card", "Card"],
  ["bank_transfer", "Bank Transfer"],
  ["cheque", "Cheque"],
];
const PAGE_SIZE = 10;

// ── helpers ─────────────────────────────────────────────────────────────
const num = (v) => Number(v || 0);
const money = (v) => `₹${num(v).toFixed(2)}`;
const safe = (v) =>
  v === undefined || v === null || v === "" ? "-" : String(v);
const fmtDate = (d) => {
  if (!d) return "-";
  const dt = new Date(d);
  return isNaN(dt.getTime()) ? "-" : format(dt, "dd MMM yyyy");
};
const errMsg = (e, fb) =>
  e?.response?.data?.errors?.[0]?.message ||
  e?.response?.data?.message ||
  e?.message ||
  fb;

function StatusBadge({ status }) {
  const meta = STATUS_META[status] || STATUS_META.pending;
  return <Badge className={`text-[11px] ${meta.cls}`}>{meta.label}</Badge>;
}

// ── Proforma → Invoice (sudhu payment, baki sob locked) ─────────────────
function ProformaBillDialog({ doc, onClose, onDone }) {
  const [amountPaid, setAmountPaid] = useState(String(doc.grandTotal ?? 0));
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [paymentNote, setPaymentNote] = useState("");
  const [remarks, setRemarks] = useState("");
  const [saving, setSaving] = useState(false);

  const paid = num(amountPaid);
  const due = Math.max(0, num(doc.grandTotal) - paid);
  const fieldCls = "w-full h-9 px-3 text-sm border border-slate-200 rounded-lg bg-white";

  const submit = async () => {
    if (paid < 0 || paid > num(doc.grandTotal)) {
      return toast.error("Paid amount thik nei");
    }
    setSaving(true);
    try {
      const res = await api.post(`/quotation/proforma-invoice/${doc._id}`, {
        amountPaid: paid,
        paymentMethod,
        paymentNote: paymentMethod === "cash" ? "" : paymentNote.trim(),
        remarks: remarks.trim(),
      });
      if (res?.success === false) throw new Error(res?.message || "Failed");
      onDone(res?.data);
    } catch (e) {
      toast.error(errMsg(e, "Invoice creation failed"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Lock className="w-4 h-4 text-teal-600" />
            Bill {doc.proformaNumber}
          </DialogTitle>
        </DialogHeader>

        <div className="rounded-lg bg-slate-50 border p-3 text-sm flex justify-between gap-3">
          <span className="truncate">{safe(doc.customerName)}</span>
          <span className="font-bold text-blue-600">{money(doc.grandTotal)}</span>
        </div>

        <label className="text-xs font-medium text-slate-500">
          Amount Received
          <input
            inputMode="decimal"
            value={amountPaid}
            onChange={(e) => setAmountPaid(e.target.value.replace(/[^\d.]/g, ""))}
            className={`${fieldCls} mt-1`}
          />
        </label>
        <p className="text-xs font-semibold text-rose-500">Due: {money(due)}</p>

        <label className="text-xs font-medium text-slate-500">
          Payment Mode
          <select
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value)}
            className={`${fieldCls} mt-1`}
          >
            {PAYMENT_METHODS.map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>

        {paymentMethod !== "cash" && (
          <input
            value={paymentNote}
            onChange={(e) => setPaymentNote(e.target.value)}
            placeholder="Reference / Transaction ID"
            className={fieldCls}
          />
        )}
        <input
          value={remarks}
          onChange={(e) => setRemarks(e.target.value)}
          placeholder="Remarks (optional)"
          className={fieldCls}
        />

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={submit} disabled={saving}>
            {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            Create Invoice
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── Main ────────────────────────────────────────────────────────────────
export default function QuotationsFlow() {
  const router = useRouter();
  const auth = useAuth();
  const contextStore = auth?.storedata || auth?.store || auth?.storeData || {};

  const [step, setStep] = useState("list");
  const [list, setList] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [products, setProducts] = useState([]);
  const [editDoc, setEditDoc] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);

  const [previewDoc, setPreviewDoc] = useState(null);
  const [previewStore, setPreviewStore] = useState({});
  const [billDoc, setBillDoc] = useState(null);

  const fetchList = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get("/quotation?limit=200");
      setList(res?.data?.docs ?? res?.data ?? []);
    } catch {
      toast.error("Failed to load quotations");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchList();
    api
      .get("/customer?limit=500")
      .then((r) => setCustomers(r?.data?.docs || []))
      .catch(() => {});
    api
      .get("/product?page=1&limit=500")
      .then((r) => setProducts(r?.data?.docs || []))
      .catch(() => {});
  }, [fetchList]);

  useEffect(() => {
    setPage(1);
  }, [search, status]);

  const nextNumber = useMemo(
    () =>
      `QT-${
        list.reduce(
          (m, q) =>
            Math.max(m, Number(q.quotationNumber?.match(/\d+$/)?.[0]) || 0),
          1000,
        ) + 1
      }`,
    [list],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return list.filter(
      (x) =>
        (status === "all" || x.status === status) &&
        (!q ||
          [
            x.quotationNumber,
            x.proformaNumber,
            x.customerName,
            x.customerMobile,
            x.userId?.name,
          ].some((v) => v?.toLowerCase().includes(q))),
    );
  }, [list, search, status]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  // ── actions ──
  const run = async (id, fn) => {
    setBusyId(id);
    try {
      await fn();
    } catch (e) {
      toast.error(errMsg(e, "Something went wrong"));
    } finally {
      setBusyId(null);
    }
  };

  const edit = (id) =>
    run(id, async () => {
      const res = await api.get(`/quotation/id/${id}`);
      setEditDoc(res?.data?.data || res?.data);
      setPreviewDoc(null);
      setStep("form");
    });

  const approve = (id) =>
    run(id, async () => {
      const res = await api.put(`/quotation/approve/${id}`);
      if (res?.success === false) throw new Error(res?.message || "Failed");
      toast.success("Quotation approved");
      setPreviewDoc(null);
      await fetchList();
    });

  const makeProforma = (id) => {
    if (!window.confirm("Proforma Invoice can't edit continue?")) return;
    run(id, async () => {
      const res = await api.put(`/quotation/proforma/${id}`);
      if (res?.success === false) throw new Error(res?.message || "Failed");
      toast.success("Proforma Invoice created");
      setPreviewDoc(null);
      await fetchList();
    });
  };

  const billProforma = (doc) => {
    setPreviewDoc(null);
    setBillDoc(doc);
  };

  const createInvoice = (id) => {
    setPreviewDoc(null);
    router.push(`/dashboard/sales?fromQuotation=${id}`);
  };

  const openPreview = (q) =>
    run(q._id, async () => {
      const [quoteRes, storeRes] = await Promise.all([
        api.get(`/quotation/id/${q._id}`),
        api.get("/store").catch(() => null),
      ]);
      const store = storeRes?.data?.data || storeRes?.data;
      setPreviewStore({ ...contextStore, ...(store || {}) });
      setPreviewDoc(quoteRes?.data?.data || quoteRes?.data || q);
    });

  // ── form step ──
  if (step === "form") {
    return (
      <NewQuotationFormPage
        key={editDoc?._id || "new"}
        editQuotation={editDoc}
        nextNumber={nextNumber}
        customers={customers}
        products={products}
        onBack={() => {
          setEditDoc(null);
          setStep("list");
        }}
        onSaved={() => {
          setEditDoc(null);
          setStep("list");
          fetchList();
        }}
        onCustomerCreated={(c) =>
          setCustomers((p) => [c, ...p.filter((x) => x._id !== c._id)])
        }
      />
    );
  }

  return (
    <div className="min-h-screen p-3 md:p-4 bg-slate-50">
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <ScrollText className="w-5 h-5 text-blue-600" />
          <div>
            <h1 className="text-xl md:text-2xl font-bold text-slate-900">Quotations</h1>
            <p className="text-sm text-slate-400">
              Create, approve and convert quotations to invoices
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="text-sm h-9" onClick={fetchList} disabled={loading}>
            <RefreshCw className={`w-4 h-4 mr-1.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Button
            size="sm"
            className="text-sm h-9 px-4"
            onClick={() => {
              setEditDoc(null);
              setStep("form");
            }}
          >
            <Plus className="w-4 h-4 mr-1.5" />
            New Quotation
          </Button>
        </div>
      </div>

      {/* Search */}
      <div className="relative mb-3">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <Input
          placeholder="Search by quotation number, customer, phone or created by…"
          className="pl-9 h-9 text-sm rounded-lg"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {search && (
          <X
            onClick={() => setSearch("")}
            className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 cursor-pointer text-gray-400"
          />
        )}
      </div>

      {/* Status chips */}
      <div className="flex gap-2 overflow-x-auto pb-1 mb-3">
        {STATUS_FILTERS.map((chip) => {
          const active = status === chip.key;
          return (
            <button
              key={chip.key}
              onClick={() => setStatus(chip.key)}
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

      {/* Table */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between px-3 py-2.5 border-b border-slate-200 bg-slate-50">
          <span className="text-base font-semibold text-slate-700">Quotations</span>
          <span className="text-sm text-slate-400">
            Showing {paged.length} of {filtered.length}
          </span>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-14 text-slate-400 text-sm">
            <Loader2 className="w-5 h-5 mr-2 animate-spin" />
            Loading quotations...
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 text-center">
            <ScrollText className="w-11 h-11 text-slate-300 mb-2" />
            <p className="text-base font-semibold text-slate-700">No Quotations Found</p>
            <p className="text-sm text-slate-400 max-w-xs mt-0.5 mb-3">
              {search
                ? `No quotations match "${search}".`
                : "Start by creating your first quotation."}
            </p>
            {!search && (
              <Button
                size="sm"
                className="text-sm h-9"
                onClick={() => {
                  setEditDoc(null);
                  setStep("form");
                }}
              >
                <Plus className="w-4 h-4 mr-1.5" />
                New Quotation
              </Button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide border-b border-slate-200">
                  <th className="text-left font-semibold px-3 py-2 w-14">SL No</th>
                  <th className="text-left font-semibold px-3 py-2">Quotation No</th>
                  <th className="text-left font-semibold px-3 py-2">Date</th>
                  <th className="text-left font-semibold px-3 py-2">Valid Till</th>
                  <th className="text-left font-semibold px-3 py-2">Staff Name</th>
                  <th className="text-right font-semibold px-3 py-2">Amount</th>
                  <th className="text-center font-semibold px-3 py-2">Status</th>
                  <th className="text-center font-semibold px-3 py-2">Action</th>
                </tr>
              </thead>
              <tbody>
                {paged.map((x, index) => {
                  const busy = busyId === x._id;
                  const locked = x.status === "proforma" || x.status === "invoiced";
                  return (
                    <tr
                      key={x._id}
                      onClick={() => openPreview(x)}
                      className={`cursor-pointer border-b border-slate-100 last:border-0 hover:bg-blue-50/60 transition-colors ${
                        index % 2 === 1 ? "bg-slate-50/40" : "bg-white"
                      }`}
                    >
                      <td className="px-3 py-2 text-slate-400 align-middle">
                        {(page - 1) * PAGE_SIZE + index + 1}
                      </td>
                      <td className="px-3 py-2 align-middle whitespace-nowrap">
                        <div className="text-slate-800 font-semibold">#{x.quotationNumber}</div>
                        {x.proformaNumber && (
                          <div className="text-xs font-medium text-teal-600">{x.proformaNumber}</div>
                        )}
                        <div className="text-xs text-slate-400 truncate max-w-[200px]">
                          {safe(x.customerName)}
                          {x.customerMobile ? ` · ${x.customerMobile}` : ""}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-slate-600 align-middle whitespace-nowrap">
                        {fmtDate(x.quotationDate)}
                      </td>
                      <td className="px-3 py-2 text-slate-600 align-middle whitespace-nowrap">
                        {fmtDate(x.validTill)}
                      </td>
                      <td className="px-3 py-2 text-slate-600 align-middle whitespace-nowrap">
                        <span className="flex items-center gap-1.5">
                          <User className="w-3.5 h-3.5 text-slate-400" />
                          {safe(x.userId?.name)}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right align-middle whitespace-nowrap">
                        <span className="text-blue-600 font-bold">{money(x.grandTotal)}</span>
                      </td>
                      <td className="px-3 py-2 text-center align-middle">
                        <StatusBadge status={x.status} />
                      </td>
                      <td
                        className="px-3 py-2 text-center align-middle whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {busy ? (
                          <Loader2 className="w-4 h-4 animate-spin text-slate-400 mx-auto" />
                        ) : (
                          <div className="flex items-center justify-center gap-1.5">
                            {x.status === "pending" && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-8 px-3 text-sm text-green-700 border-green-200 hover:bg-green-50"
                                onClick={() => approve(x._id)}
                              >
                                <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                                Approve
                              </Button>
                            )}
                            {x.status === "approved" && (
                              <>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-8 px-3 text-sm text-teal-700 border-teal-200 hover:bg-teal-50"
                                  onClick={() => makeProforma(x._id)}
                                >
                                  <FileCheck2 className="w-3.5 h-3.5 mr-1" />
                                  Proforma
                                </Button>
                                <Button
                                  size="sm"
                                  className="h-8 px-3 text-sm bg-blue-600 hover:bg-blue-700 text-white"
                                  onClick={() => createInvoice(x._id)}
                                >
                                  <FileText className="w-3.5 h-3.5 mr-1" />
                                  Invoice
                                </Button>
                              </>
                            )}
                            {x.status === "proforma" && (
                              <Button
                                size="sm"
                                className="h-8 px-3 text-sm bg-teal-600 hover:bg-teal-700 text-white"
                                onClick={() => billProforma(x)}
                              >
                                <FileText className="w-3.5 h-3.5 mr-1" />
                                Bill
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 px-3 text-sm"
                              disabled={locked}
                              onClick={() => edit(x._id)}
                            >
                              <Pencil className="w-3.5 h-3.5 mr-1" />
                              Edit
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 px-2.5"
                              title="Preview / Print"
                              onClick={() => openPreview(x)}
                            >
                              <Printer className="w-3.5 h-3.5" />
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
      {!loading && filtered.length > 0 && (
        <div className="flex justify-between items-center mt-3">
          <Button variant="outline" size="sm" className="text-sm h-9" disabled={page === 1} onClick={() => setPage((p) => p - 1)}>
            Previous
          </Button>
          <p className="text-sm text-slate-500">
            Page {page} of {totalPages}
          </p>
          <Button variant="outline" size="sm" className="text-sm h-9" disabled={page === totalPages} onClick={() => setPage((p) => p + 1)}>
            Next
          </Button>
        </div>
      )}

      <QuotationPreviewDialog
        quotation={previewDoc}
        store={previewStore}
        busy={busyId === previewDoc?._id}
        onClose={() => setPreviewDoc(null)}
        onEdit={edit}
        onApprove={approve}
        onCreateInvoice={createInvoice}
        onCreateProforma={makeProforma}
        onBillProforma={billProforma}
      />

      {billDoc && (
        <ProformaBillDialog
          key={billDoc._id}
          doc={billDoc}
          onClose={() => setBillDoc(null)}
          onDone={(invoice) => {
            setBillDoc(null);
            toast.success(`Invoice ${invoice?.invoiceNumber || ""} created`);
            fetchList();
          }}
        />
      )}
    </div>
  );
}