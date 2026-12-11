"use client";

import { useEffect, useRef, useState } from "react";
import { format } from "date-fns";
import { toast } from "sonner";
import { Loader2, Printer, Truck, AlertTriangle } from "lucide-react";

import api from "../../utils/api";
import { generateChallanHTML } from "../../utils/runningSheetTemplate";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";

const inputCls =
  "w-full h-9 px-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400 bg-white";

const fmtQty = (n) =>
  Number(n || 0)
    .toFixed(3)
    .replace(/\.?0+$/, "");

const toInputDate = (date) => {
  const d = new Date(date);
  if (isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const errMsg = (err, fb) =>
  err?.response?.data?.errors?.[0]?.message ||
  err?.response?.data?.message ||
  err?.message ||
  fb;

export default function ChallanDialog({ open, onClose, invoiceId }) {
  const [loading, setLoading] = useState(false);
  const [info, setInfo] = useState(null);
  const [form, setForm] = useState({});
  const [qty, setQty] = useState({});
  const [saving, setSaving] = useState(false);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewHtml, setPreviewHtml] = useState("");
  const [previewTitle, setPreviewTitle] = useState("Challan");
  const iframeRef = useRef(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/challan/invoice/${invoiceId}`);
      if (res?.success === false) throw new Error(res?.message);
      const d = res?.data?.data || res?.data;
      setInfo(d);
      setForm({
        deliveredBy: "",
        deliveredByPhone: "",
        lorryNumber: "",
        challanNo: "",
        challanDate: toInputDate(new Date()),
        deliveryAddress: d?.invoice?.customerAddress || "",
        remarks: "",
      });
      const init = {};
      (d?.items || []).forEach((it) => {
        if (it.pendingQty > 0) init[it.key] = String(it.pendingQty);
      });
      setQty(init);
    } catch (err) {
      toast.error(errMsg(err, "Failed to load challan details"));
      onClose();
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && invoiceId) load();
    if (!open) setInfo(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, invoiceId]);

  const showChallan = async (challan) => {
    let store = {};
    try {
      const r = await api.get("/store");
      store = r?.data?.data || r?.data || {};
    } catch {
      /* store ছাড়াই print */
    }
    setPreviewTitle(`Challan #${challan.challanNumber}`);
    setPreviewHtml(generateChallanHTML({ storedata: store, challan }));
    setPreviewOpen(true);
  };

  const setField = (k) => (e) => setForm((p) => ({ ...p, [k]: e.target.value }));

  const changeQty = (key, raw) => {
    let v = raw.replace(/[^\d.]/g, "");
    const parts = v.split(".");
    if (parts.length > 2) v = parts[0] + "." + parts.slice(1).join("");
    setQty((p) => ({ ...p, [key]: v }));
  };

  const clampQty = (key, pending) =>
    setQty((p) => {
      const n = parseFloat(p[key]);
      const v = isNaN(n) ? 0 : Math.min(Math.max(n, 0), pending);
      return { ...p, [key]: String(v) };
    });

  const submit = async () => {
    if (!form.deliveredBy?.trim()) return toast.error("Delivered By is required");
    if (!/^\d{10}$/.test(form.deliveredByPhone?.trim() || ""))
      return toast.error("Enter a valid 10 digit phone number");

    const items = (info?.items || [])
      .map((it) => ({ key: it.key, quantity: parseFloat(qty[it.key]) || 0, it }))
      .filter((x) => x.quantity > 0);

    if (!items.length) return toast.error("Enter quantity for at least one item");
    const over = items.find((x) => x.quantity > x.it.pendingQty + 1e-9);
    if (over)
      return toast.error(`${over.it.name}: only ${fmtQty(over.it.pendingQty)} pending`);

    const payload = {
      deliveredBy: form.deliveredBy.trim(),
      deliveredByPhone: form.deliveredByPhone.trim(),
      items: items.map(({ key, quantity }) => ({ key, quantity })),
    };
    if (form.lorryNumber?.trim()) payload.lorryNumber = form.lorryNumber.trim();
    if (form.challanNo?.trim()) payload.challanNo = form.challanNo.trim();
    if (form.challanDate) payload.challanDate = form.challanDate;
    if (form.deliveryAddress?.trim()) payload.deliveryAddress = form.deliveryAddress.trim();
    if (form.remarks?.trim()) payload.remarks = form.remarks.trim();

    try {
      setSaving(true);
      const res = await api.post(`/challan/invoice/${invoiceId}`, payload);
      if (res?.success === false) throw new Error(res?.message || "Failed to create challan");
      const challan = res?.data?.data || res?.data;
      toast.success(`Challan ${challan?.challanNumber || ""} created`);
      await load();
      await showChallan(challan);
    } catch (err) {
      toast.error(errMsg(err, "Failed to create challan"));
    } finally {
      setSaving(false);
    }
  };

  const printPreview = () => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    win.focus();
    win.print();
  };

  const hasPending = (info?.items || []).some((it) => it.pendingQty > 0);
  const canCreate = info && !info.linkedOrder && info.invoice?.status !== "cancelled" && hasPending;

  return (
    <>
      <Dialog open={open} onOpenChange={(v) => !v && !saving && onClose()}>
        <DialogContent className="max-w-3xl w-full max-h-[92vh] p-0 flex flex-col overflow-hidden gap-0">
          <DialogHeader className="px-5 py-3 border-b shrink-0">
            <DialogTitle className="text-base font-semibold text-slate-800 flex items-center gap-2">
              <Truck className="w-4 h-4 text-blue-600" />
              Delivery Challan
              {info?.invoice?.invoiceNumber && (
                <span className="text-slate-500 font-normal">#{info.invoice.invoiceNumber}</span>
              )}
            </DialogTitle>
          </DialogHeader>

          <div className="flex-1 overflow-auto p-5 space-y-4 bg-slate-50">
            {loading || !info ? (
              <div className="flex items-center justify-center py-14 text-slate-400 text-sm">
                <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                Loading...
              </div>
            ) : (
              <>
                {info.linkedOrder && (
                  <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl p-3 text-sm">
                    <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                    <span>
                      This invoice was created from order <b>#{info.linkedOrder.orderNumber}</b>.
                      Deliver it from the Orders page; the challan is created automatically. Its
                      challans are listed below for printing.
                    </span>
                  </div>
                )}

                {canCreate && (
                  <>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-3 bg-white border border-slate-200 rounded-xl p-4">
                      <div>
                        <label className="text-xs font-medium text-slate-500 mb-1 block">Delivered By *</label>
                        <input value={form.deliveredBy} onChange={setField("deliveredBy")} placeholder="Delivery person name" className={inputCls} autoFocus />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-slate-500 mb-1 block">Phone Number *</label>
                        <input
                          value={form.deliveredByPhone}
                          onChange={(e) => setForm((p) => ({ ...p, deliveredByPhone: e.target.value.replace(/\D/g, "") }))}
                          maxLength={10}
                          inputMode="numeric"
                          placeholder="10 digit mobile"
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-slate-500 mb-1 block">Vehicle Number</label>
                        <input
                          value={form.lorryNumber}
                          onChange={(e) => setForm((p) => ({ ...p, lorryNumber: e.target.value.toUpperCase() }))}
                          placeholder="e.g. WB23AB1234"
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-slate-500 mb-1 block">
                          Challan No <span className="text-slate-300">(blank = auto)</span>
                        </label>
                        <input value={form.challanNo} onChange={setField("challanNo")} placeholder="Auto" className={inputCls} />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-slate-500 mb-1 block">Challan Date</label>
                        <input type="date" value={form.challanDate} onChange={setField("challanDate")} className={inputCls} />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-slate-500 mb-1 block">Customer</label>
                        <div className="h-9 px-3 flex items-center rounded-lg bg-slate-100 text-sm text-slate-700 truncate">
                          {info.invoice?.customerName || "Cash Customer"}
                          {info.invoice?.customerMobile ? ` · ${info.invoice.customerMobile}` : ""}
                        </div>
                      </div>
                      <div className="col-span-2 md:col-span-3">
                        <label className="text-xs font-medium text-slate-500 mb-1 block">Delivery Address</label>
                        <input value={form.deliveryAddress} onChange={setField("deliveryAddress")} placeholder="Delivery address" className={inputCls} />
                      </div>
                      <div className="col-span-2 md:col-span-3">
                        <label className="text-xs font-medium text-slate-500 mb-1 block">Remarks</label>
                        <input value={form.remarks} onChange={setField("remarks")} placeholder="Optional" className={inputCls} />
                      </div>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="text-slate-500 text-xs uppercase tracking-wide bg-slate-50">
                              <th className="text-left font-semibold px-4 py-2">Product</th>
                              <th className="text-right font-semibold px-3 py-2">Invoiced</th>
                              <th className="text-right font-semibold px-3 py-2">Challaned</th>
                              <th className="text-right font-semibold px-3 py-2">Pending</th>
                              <th className="text-right font-semibold px-4 py-2 w-32">Deliver Now</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {info.items.map((it) => (
                              <tr key={it.key}>
                                <td className="px-4 py-2 font-medium text-slate-800">
                                  {it.name}
                                  <span className="ml-1 text-xs text-slate-400">{it.unit}</span>
                                </td>
                                <td className="px-3 py-2 text-right text-slate-600">{fmtQty(it.invoicedQty)}</td>
                                <td className="px-3 py-2 text-right text-slate-600">{fmtQty(it.challanedQty)}</td>
                                <td className="px-3 py-2 text-right font-semibold text-orange-600">{fmtQty(it.pendingQty)}</td>
                                <td className="px-4 py-2">
                                  {it.pendingQty > 0 ? (
                                    <input
                                      value={qty[it.key] ?? ""}
                                      onChange={(e) => changeQty(it.key, e.target.value)}
                                      onBlur={() => clampQty(it.key, it.pendingQty)}
                                      inputMode="decimal"
                                      className="w-24 h-8 text-right px-2 border border-slate-200 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500 ml-auto block"
                                    />
                                  ) : (
                                    <span className="block text-right text-xs text-green-600 font-medium">Done</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </>
                )}

                {!info.linkedOrder && !hasPending && (
                  <p className="text-sm text-green-700 bg-green-50 border border-green-200 rounded-xl p-3">
                    All items of this invoice are already challaned.
                  </p>
                )}

                {(info.challans || []).length > 0 && (
                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-sm font-semibold text-slate-700">
                      Challans of this invoice
                    </div>
                    <table className="w-full text-sm">
                      <tbody className="divide-y divide-slate-100">
                        {info.challans.map((c) => (
                          <tr key={c._id}>
                            <td className="px-4 py-2 font-medium text-slate-800">#{c.challanNumber}</td>
                            <td className="px-3 py-2 text-slate-600">
                              {c.challanDate ? format(new Date(c.challanDate), "dd MMM yyyy") : "-"}
                            </td>
                            <td className="px-3 py-2 text-slate-600">{c.deliveredBy || "-"}</td>
                            <td className="px-3 py-2 text-right text-slate-600">Qty {fmtQty(c.totalQty)}</td>
                            <td className="px-4 py-2 text-right">
                              <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => showChallan(c)}>
                                <Printer className="w-3 h-3 mr-1" />
                                Print
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </div>

          <DialogFooter className="px-5 py-3 border-t shrink-0">
            <Button variant="outline" onClick={onClose} disabled={saving}>
              Close
            </Button>
            {canCreate && (
              <Button onClick={submit} disabled={saving} className="bg-green-600 hover:bg-green-700 text-white">
                {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                Generate Challan
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-w-5xl w-full h-[92vh] p-0 flex flex-col overflow-hidden gap-0">
          <DialogHeader className="px-5 py-3 border-b shrink-0 space-y-2.5">
            <DialogTitle className="text-base md:text-lg font-semibold text-slate-800">{previewTitle}</DialogTitle>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={printPreview}>
                <Printer className="w-3.5 h-3.5 mr-1.5" />
                Print / Save as PDF
              </Button>
            </div>
          </DialogHeader>
          <div className="flex-1 overflow-auto bg-slate-100 p-4 md:p-6">
            <div className="mx-auto h-full max-w-[850px] bg-white shadow-md rounded-md overflow-hidden">
              <iframe ref={iframeRef} title="challan-preview" srcDoc={previewHtml} className="w-full h-full border-0 bg-white" />
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}