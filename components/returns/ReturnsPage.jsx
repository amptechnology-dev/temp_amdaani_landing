"use client";

import { useState, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format, isToday, isYesterday, subDays, isAfter } from "date-fns";
import { Loader2, Plus, Search, Eye, Ban, Printer, Undo2 } from "lucide-react";
import { toast } from "sonner";
import api from "../../utils/api";
import { generateReturnHTML } from "../../utils/returnTemplate";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogFooter,
  AlertDialogTitle, AlertDialogDescription, AlertDialogCancel, AlertDialogAction,
} from "@/components/ui/alert-dialog";

const money = (n) =>
  `₹${Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const TH = "px-3 py-2 text-left font-semibold";
const TD = "px-3 py-2 align-middle";
const HEAD = "bg-slate-50 text-slate-500 text-xs uppercase tracking-wide border-b border-slate-200";
const DATES = ["All", "Today", "Yesterday", "This Week"];

const errorText = (err, fallback) => {
  const d = err?.response?.data || err;
  return d?.errors?.[0]?.message || d?.message || fallback;
};

function NewReturnForm({ type, onDone }) {
  const [q, setQ] = useState("");
  const [billId, setBillId] = useState(null);
  const [picked, setPicked] = useState({});
  const [reason, setReason] = useState("");
  const [refundMethod, setRefundMethod] = useState("cash");
  const [saving, setSaving] = useState(false);

  const { data: bills = [], isFetching } = useQuery({
    queryKey: ["return-bills", type, q],
    queryFn: async () => (await api.get("/returns/bills", { params: { type, q } }))?.data || [],
    enabled: !billId,
  });

  const { data: bill } = useQuery({
    queryKey: ["return-bill", type, billId],
    queryFn: async () => (await api.get(`/returns/bills/${billId}`, { params: { type } }))?.data,
    enabled: Boolean(billId),
    gcTime: 0,
  });

  const lineOf = (id) => bill?.lines.find((l) => l.itemId === id);
  const items = Object.entries(picked)
    .map(([itemId, v]) => ({ itemId, quantity: Number(v.quantity), isDamaged: Boolean(v.isDamaged) }))
    .filter((i) => i.quantity > 0);
  const total = items.reduce((s, i) => s + i.quantity * (lineOf(i.itemId)?.unitValue || 0), 0);
  const refund = Math.max(total - (bill?.amountDue || 0), 0);
  const invalid = items.some((i) => i.quantity > (lineOf(i.itemId)?.returnable || 0));
  const update = (id, patch) => setPicked((p) => ({ ...p, [id]: { ...p[id], ...patch } }));

  const submit = async () => {
    setSaving(true);
    try {
      const res = await api.post("/returns", {
        type, refId: billId, items,
        reason: reason.trim(),
        refundMethod: refund > 0 ? refundMethod : "",
      });
      if (res?.success === false) throw res;
      toast.success("Return saved");
      onDone();
    } catch (err) {
      toast.error(errorText(err, "Failed to save return"));
    } finally {
      setSaving(false);
    }
  };

  if (!billId) {
    return (
      <div className="space-y-3">
        <Input autoFocus placeholder="Search by bill number or name…" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="border border-slate-200 rounded-lg overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className={HEAD}><th className={TH}>Bill #</th><th className={TH}>Party</th><th className={`${TH} text-right`}>Amount</th></tr></thead>
            <tbody>
              {bills.map((b) => (
                <tr key={b._id} onClick={() => setBillId(b._id)} className="cursor-pointer border-b border-slate-100 hover:bg-blue-50/60">
                  <td className={`${TD} font-medium`}>
                    <button type="button">#{b.number}</button>
                  </td>
                  <td className={TD}>{b.party}</td>
                  <td className={`${TD} text-right font-semibold text-blue-600`}>{money(b.grandTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!bills.length && <p className="text-center text-sm text-slate-400 py-6">{isFetching ? "Searching…" : "No bills found"}</p>}
        </div>
      </div>
    );
  }

  if (!bill) return <Loader2 className="w-6 h-6 animate-spin mx-auto my-8" />;

  return (
    <div className="space-y-3">
      <Button variant="outline" size="sm" onClick={() => { setBillId(null); setPicked({}); }}>Change bill</Button>

      <div className="border border-slate-200 rounded-lg overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className={HEAD}>
              <th className={TH}>Item</th><th className={TH}>Sold</th><th className={TH}>Returnable</th>
              <th className={`${TH} text-right`}>Rate</th><th className={TH}>Return Qty</th>
              {type === "sale" && <th className={TH}>Damaged</th>}
              <th className={`${TH} text-right`}>Amount</th>
            </tr>
          </thead>
          <tbody>
            {bill.lines.map((l) => (
              <tr key={l.itemId} className="border-b border-slate-100">
                <td className={`${TD} font-medium`}>{l.name}</td>
                <td className={TD}>{l.soldQty}</td>
                <td className={TD}>{l.returnable}</td>
                <td className={`${TD} text-right`}>{money(l.unitValue)}</td>
                <td className={TD}>
                  <Input type="number" min="0" max={l.returnable} step="any" disabled={!l.returnable}
                    className="w-24 h-8" value={picked[l.itemId]?.quantity ?? ""}
                    onChange={(e) => update(l.itemId, { quantity: e.target.value })} />
                </td>
                {type === "sale" && (
                  <td className={TD}>
                    <input type="checkbox" aria-label={`${l.name} is damaged`}
                      checked={Boolean(picked[l.itemId]?.isDamaged)}
                      onChange={(e) => update(l.itemId, { isDamaged: e.target.checked })} />
                  </td>
                )}
                <td className={`${TD} text-right font-semibold`}>
                  {money(Number(picked[l.itemId]?.quantity || 0) * l.unitValue)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {bill.gstExpired && (
        <p className="text-sm text-amber-700 bg-amber-50 rounded-lg p-2">
          The GST adjustment deadline has passed. This return will not reduce your GST report.
        </p>
      )}

      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <Textarea placeholder="Reason *" maxLength={200} rows={4} value={reason} onChange={(e) => setReason(e.target.value)} />
          {reason.trim().length < 3 && <p className="text-xs text-slate-400 mt-1">Enter a reason to enable Save.</p>}
        </div>
        <div className="border border-slate-200 rounded-lg text-sm divide-y">
          <p className="flex justify-between px-3 py-2 bg-slate-50 font-semibold">Return value <span>{money(total)}</span></p>
          <p className="flex justify-between px-3 py-2">Adjusted in due <span>{money(total - refund)}</span></p>
          <p className="flex justify-between px-3 py-2">Refund <span>{money(refund)}</span></p>
          {refund > 0 && (
            <div className="flex justify-between items-center px-3 py-2">
              Refund method
              <select value={refundMethod} onChange={(e) => setRefundMethod(e.target.value)} className="h-8 border rounded-md px-2 bg-white">
                <option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option>
                <option value="bank_transfer">Bank Transfer</option><option value="cheque">Cheque</option>
              </select>
            </div>
          )}
        </div>
      </div>

      {invalid && <p className="text-sm text-red-600">Quantity exceeds the returnable limit.</p>}

      <Button className="w-full bg-blue-600 hover:bg-blue-700 text-white"
        disabled={saving || invalid || !items.length || reason.trim().length < 3} onClick={submit}>
        {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
        Save Return
      </Button>
    </div>
  );
}

export default function ReturnsPage({ type }) {
  const sale = type === "sale";
  const title = sale ? "Sales Return" : "Purchase Return";
  const queryClient = useQueryClient();
  const iframeRef = useRef(null);

  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [dateFilter, setDateFilter] = useState("All");
  const [limit, setLimit] = useState(10);
  const [page, setPage] = useState(1);
  const [preview, setPreview] = useState(null);
  const [toCancel, setToCancel] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  const { data: returns = [], isLoading } = useQuery({
    queryKey: ["returns", type],
    queryFn: async () => (await api.get("/returns", { params: { type } }))?.data || [],
  });
  const { data: store = {} } = useQuery({
    queryKey: ["store"],
    queryFn: async () => (await api.get("/store"))?.data || {},
  });

  const q = search.trim().toLowerCase();
  const filtered = returns.filter((r) => {
    if (q && ![r.returnNumber, r.refNumber, r.partyName].some((v) => v?.toLowerCase().includes(q))) return false;
    const d = new Date(r.createdAt);
    if (dateFilter === "Today") return isToday(d);
    if (dateFilter === "Yesterday") return isYesterday(d);
    if (dateFilter === "This Week") return isAfter(d, subDays(new Date(), 7));
    return true;
  });
  const totalPages = Math.max(1, Math.ceil(filtered.length / limit));
  const rows = filtered.slice((page - 1) * limit, page * limit);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["returns", type] });
    queryClient.invalidateQueries({ queryKey: ["return-bills", type] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
  };

  const confirmCancel = async () => {
    setCancelling(true);
    try {
      const res = await api.put(`/returns/${toCancel._id}/cancel`);
      if (res?.success === false) throw res;
      toast.success("Return cancelled");
      setToCancel(null);
      setPreview(null);
      refresh();
    } catch (err) {
      toast.error(errorText(err, "Failed to cancel return"));
    } finally {
      setCancelling(false);
    }
  };

  const print = () => {
    iframeRef.current?.contentWindow?.focus();
    iframeRef.current?.contentWindow?.print();
  };

  return (
    <div className="min-h-screen p-3 md:p-4 bg-slate-50">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Undo2 className="w-5 h-5 text-blue-600" />
          <div>
            <h1 className="text-xl md:text-2xl font-bold text-slate-900">{title}</h1>
            <p className="text-sm text-slate-400">{sale ? "Goods returned by customers" : "Goods returned to vendors"}</p>
          </div>
        </div>
        <Button size="sm" className="h-9 px-4 bg-blue-600 hover:bg-blue-700 text-white" onClick={() => setOpen(true)}>
          <Plus className="w-4 h-4 mr-1.5" /> New Return
        </Button>
      </div>

      <div className="flex gap-2 mb-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <Input className="pl-9 h-9 text-sm" placeholder="Search by return number, bill number or name…"
            value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
        </div>
        <Select value={String(limit)} onValueChange={(v) => { setLimit(Number(v)); setPage(1); }}>
          <SelectTrigger className="w-[110px] h-9 text-sm"><SelectValue /></SelectTrigger>
          <SelectContent>
            {[10, 25, 50, 100].map((x) => <SelectItem key={x} value={String(x)}>{x} / page</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1 mb-3">
        {DATES.map((d) => (
          <button key={d} onClick={() => { setDateFilter(d); setPage(1); }}
            className={`px-3 py-1.5 rounded-full text-sm font-medium whitespace-nowrap border ${
              dateFilter === d ? "bg-emerald-50 text-emerald-600 border-emerald-200" : "bg-white text-slate-600 border-slate-200"
            }`}>
            {d}
          </button>
        ))}
      </div>

      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
        <div className="flex justify-between px-3 py-2.5 border-b bg-slate-50">
          <span className="font-semibold text-slate-700">{title}</span>
          <span className="text-sm text-slate-400">Showing {rows.length} of {filtered.length}</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className={HEAD}>
                {["#", "Return #", "Bill #", sale ? "Customer" : "Vendor", "Date", "Status"].map((h) => <th key={h} className={TH}>{h}</th>)}
                <th className={`${TH} text-right`}>Amount</th>
                <th className={`${TH} text-right`}>Refund</th>
                <th className={`${TH} text-center`}>Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r._id} onClick={() => setPreview(r)} className="cursor-pointer border-b border-slate-100 last:border-0 hover:bg-blue-50/60">
                  <td className={`${TD} text-slate-400`}>{(page - 1) * limit + i + 1}</td>
                  <td className={`${TD} font-medium`}>{r.returnNumber}</td>
                  <td className={`${TD} italic`}>#{r.refNumber}</td>
                  <td className={TD}>{r.partyName}</td>
                  <td className={`${TD} text-slate-500 whitespace-nowrap`}>{format(new Date(r.createdAt), "dd MMM yyyy, hh:mm a")}</td>
                  <td className={TD}>
                    <Badge className={`text-[11px] text-white ${r.status === "cancelled" ? "bg-slate-500" : "bg-green-600"}`}>
                      {r.status === "cancelled" ? "Cancelled" : "Active"}
                    </Badge>
                  </td>
                  <td className={`${TD} text-right font-bold text-blue-600`}>{money(r.totalAmount)}</td>
                  <td className={`${TD} text-right`}>{money(r.refundAmount)}</td>
                  <td className={`${TD} text-center whitespace-nowrap`} onClick={(e) => e.stopPropagation()}>
                    <Button size="sm" variant="ghost" className="h-8 w-8 p-0" title="View" onClick={() => setPreview(r)}>
                      <Eye className="w-4 h-4" />
                    </Button>
                    <Button size="sm" variant="ghost" className="h-8 w-8 p-0 text-red-600" title="Cancel return"
                      disabled={r.status === "cancelled"} onClick={() => setToCancel(r)}>
                      <Ban className="w-4 h-4" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {isLoading && <Loader2 className="w-5 h-5 animate-spin mx-auto my-6" />}
        {!isLoading && !filtered.length && <p className="text-center text-slate-400 py-12">No returns found</p>}
      </div>

      <div className="flex justify-between items-center mt-3">
        <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
        <p className="text-sm text-slate-500">Page {page} of {totalPages}</p>
        <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Next</Button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>New {title}</DialogTitle></DialogHeader>
          {open && <NewReturnForm type={type} onDone={() => { setOpen(false); refresh(); }} />}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(preview)} onOpenChange={(o) => !o && setPreview(null)}>
        <DialogContent className="sm:max-w-5xl w-full h-[92vh] p-0 flex flex-col overflow-hidden gap-0">
          <DialogHeader className="px-5 py-3 border-b space-y-2">
            <DialogTitle>Return Number: #{preview?.returnNumber}</DialogTitle>
            <div><Button size="sm" variant="outline" onClick={print}><Printer className="w-3.5 h-3.5 mr-1.5" />Print</Button></div>
          </DialogHeader>
          <div className="flex-1 overflow-auto bg-slate-100 p-4">
            <iframe ref={iframeRef} title="return-preview" className="mx-auto w-full max-w-[850px] h-full bg-white shadow-md rounded-md border-0"
              srcDoc={preview ? generateReturnHTML(preview, store) : ""} />
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(toCancel)} onOpenChange={(o) => !o && !cancelling && setToCancel(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel Return?</AlertDialogTitle>
            <AlertDialogDescription>
              {toCancel?.returnNumber} will be cancelled. Stock and bill balance will be restored.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={cancelling}>Keep Return</AlertDialogCancel>
            <AlertDialogAction className="bg-red-600 hover:bg-red-700" disabled={cancelling}
              onClick={(e) => { e.preventDefault(); confirmCancel(); }}>
              Yes, Cancel Return
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}