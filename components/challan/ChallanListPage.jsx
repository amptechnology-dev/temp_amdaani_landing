"use client";

import { useEffect, useRef, useState } from "react";
import { format } from "date-fns";
import { toast } from "sonner";
import { Search, X, Loader2, Truck, Eye, Printer, Layers, ScrollText } from "lucide-react";

import api from "../../utils/api";
import {
  generateChallanHTML,
  generateRunningSheetHTML,
} from "../../utils/runningSheetTemplate";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const SOURCES = [
  { key: "", label: "All" },
  { key: "invoice", label: "From Invoice" },
  { key: "order", label: "From Order" },
];

const fmtQty = (n) =>
  Number(n || 0)
    .toFixed(3)
    .replace(/\.?0+$/, "");

const fmtDate = (value) => {
  const d = new Date(value);
  return value && !Number.isNaN(d.getTime()) ? format(d, "dd MMM yyyy") : "-";
};

const unwrap = (res) => {
  if (res?.success === false) throw new Error(res?.message || "Request failed");
  return res?.data?.data || res?.data;
};

const errMsg = (err, fallback) =>
  err?.response?.data?.message || err?.message || fallback;

function Info({ label, value, className = "" }) {
  return (
    <div className={className}>
      <p className="text-xs text-slate-400">{label}</p>
      <p className="text-sm font-medium text-slate-800 break-words">
        {value || "-"}
      </p>
    </div>
  );
}

export default function ChallanListPage() {
  const [data, setData] = useState({ docs: [], totalDocs: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [source, setSource] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);
  const [preview, setPreview] = useState(null); // { title, html }
  const [docBusy, setDocBusy] = useState(false);
  const iframeRef = useRef(null);
  const requestRef = useRef(0);

  // debounce search
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const requestId = ++requestRef.current;
    const load = async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ page: String(page), limit: "20" });
        if (query) params.set("search", query);
        if (source) params.set("source", source);
        const result = unwrap(await api.get(`/challan?${params}`));
        // ignore responses of older requests
        if (requestId === requestRef.current) setData(result);
      } catch (err) {
        if (requestId === requestRef.current) {
          toast.error(errMsg(err, "Failed to load challans"));
        }
      } finally {
        if (requestId === requestRef.current) setLoading(false);
      }
    };
    load();
  }, [page, query, source]);

  const getStore = async () => {
    try {
      return unwrap(await api.get("/store")) || {};
    } catch {
      return {};
    }
  };

  const openChallanPreview = async (challan) => {
    setDocBusy(true);
    try {
      const store = await getStore();
      setPreview({
        title: `Challan #${challan.challanNumber}`,
        html: generateChallanHTML({ storedata: store, challan }),
      });
    } catch (err) {
      toast.error(errMsg(err, "Failed to open challan"));
    } finally {
      setDocBusy(false);
    }
  };

  const openLoadingSheet = async (sheetId) => {
    setDocBusy(true);
    try {
      const [res, store] = await Promise.all([
        api.get(`/order/loading-sheet/${sheetId}`),
        getStore(),
      ]);
      const sheet = unwrap(res);
      setPreview({
        title: `Loading Sheet #${sheet?.sheetNumber || ""}`,
        html: generateRunningSheetHTML({ storedata: store, result: sheet }),
      });
    } catch (err) {
      toast.error(errMsg(err, "Failed to load loading sheet"));
    } finally {
      setDocBusy(false);
    }
  };

  const printPreview = () => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    win.focus();
    win.print();
  };

  return (
    <div className="min-h-screen p-3 md:p-4 bg-slate-50">
      <div className="flex items-center gap-2 mb-3">
        <Truck className="w-5 h-5 text-blue-600" />
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-slate-900">Challans</h1>
          <p className="text-sm text-slate-400">All delivery challans</p>
        </div>
      </div>

      <div className="relative mb-3">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by challan, invoice, order, customer, phone or vehicle"
          className="pl-9 h-9 text-sm rounded-lg bg-white"
        />
        {search && (
          <X
            onClick={() => setSearch("")}
            className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 cursor-pointer text-gray-400"
          />
        )}
      </div>

      <div className="flex gap-2 mb-3">
        {SOURCES.map((s) => (
          <button
            key={s.label}
            onClick={() => {
              setSource(s.key);
              setPage(1);
            }}
            className={`px-3 py-1.5 rounded-full text-sm font-medium border ${
              source === s.key
                ? "bg-blue-50 text-blue-600 border-blue-200"
                : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-14 text-slate-400 text-sm">
            <Loader2 className="w-5 h-5 mr-2 animate-spin" />
            Loading challans...
          </div>
        ) : data.docs.length === 0 ? (
          <p className="py-14 text-center text-sm text-slate-400">No challans found</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 text-slate-500 text-xs uppercase border-b border-slate-200">
                  <th className="text-left px-3 py-2">Challan No</th>
                  <th className="text-left px-3 py-2">Date</th>
                  <th className="text-left px-3 py-2">Reference</th>
                  <th className="text-left px-3 py-2">Customer</th>
                  <th className="text-left px-3 py-2">Delivered By</th>
                  <th className="text-left px-3 py-2">Vehicle</th>
                  <th className="text-right px-3 py-2">Qty</th>
                  <th className="text-center px-3 py-2">Status</th>
                  <th className="text-center px-3 py-2">Action</th>
                </tr>
              </thead>
              <tbody>
                {data.docs.map((c) => (
                  <tr
                    key={c._id}
                    onClick={() => setSelected(c)}
                    className="cursor-pointer border-b border-slate-100 last:border-0 hover:bg-blue-50/60 whitespace-nowrap"
                  >
                    <td className="px-3 py-2 font-semibold text-slate-800">#{c.challanNumber}</td>
                    <td className="px-3 py-2 text-slate-500">{fmtDate(c.challanDate)}</td>
                    <td className="px-3 py-2 text-slate-600">
                      {c.invoiceNumber || c.orderNumber || "-"}
                    </td>
                    <td className="px-3 py-2 text-slate-700">
                      {c.customerName || "Cash Customer"}
                    </td>
                    <td className="px-3 py-2 text-slate-600">{c.deliveredBy || "-"}</td>
                    <td className="px-3 py-2 text-slate-600">{c.lorryNumber || "-"}</td>
                    <td className="px-3 py-2 text-right">{fmtQty(c.totalQty)}</td>
                    <td className="px-3 py-2 text-center">
                      <Badge
                        className={`text-[11px] capitalize text-white ${
                          c.status === "cancelled" ? "bg-slate-500" : "bg-green-600"
                        }`}
                      >
                        {c.status}
                      </Badge>
                    </td>
                    <td className="px-3 py-2 text-center">
                      <Button size="sm" variant="outline" className="h-8 px-2">
                        <Eye className="w-3.5 h-3.5" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="flex justify-between items-center mt-3">
        <Button
          variant="outline"
          size="sm"
          disabled={loading || page <= 1}
          onClick={() => setPage((p) => p - 1)}
        >
          Previous
        </Button>
        <p className="text-sm text-slate-500">
          Page {page} of {data.totalPages} ({data.totalDocs} challans)
        </p>
        <Button
          variant="outline"
          size="sm"
          disabled={loading || page >= data.totalPages}
          onClick={() => setPage((p) => p + 1)}
        >
          Next
        </Button>
      </div>

      {/* Details */}
      <Dialog open={!!selected} onOpenChange={(v) => !v && setSelected(null)}>
        <DialogContent className="max-w-3xl sm:max-w-3xl w-full max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Challan #{selected?.challanNumber}</DialogTitle>
          </DialogHeader>

          {selected && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                <Info label="Challan Date" value={fmtDate(selected.challanDate)} />
                <Info label="Invoice No" value={selected.invoiceNumber} />
                <Info label="Order No" value={selected.orderNumber} />
                <Info label="Customer" value={selected.customerName || "Cash Customer"} />
                <Info label="Mobile" value={selected.customerMobile} />
                <Info label="GSTIN" value={selected.customerGstNumber} />
                <Info label="Delivered By" value={selected.deliveredBy} />
                <Info label="Delivery Phone" value={selected.deliveredByPhone} />
                <Info label="Vehicle No" value={selected.lorryNumber} />
                <Info label="Status" value={selected.status} />
                <Info
                  label="Customer Address"
                  value={selected.customerAddress}
                  className="col-span-2"
                />
                <Info
                  label="Delivery Address"
                  value={selected.deliveryAddress}
                  className="col-span-2 md:col-span-3"
                />
                <Info
                  label="Remarks"
                  value={selected.remarks}
                  className="col-span-2 md:col-span-3"
                />
              </div>

              <div className="border border-slate-200 rounded-lg overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-slate-500 text-xs uppercase">
                      <th className="text-left px-3 py-2">Item</th>
                      <th className="text-left px-3 py-2">HSN</th>
                      <th className="text-left px-3 py-2">Unit</th>
                      <th className="text-right px-3 py-2">Quantity</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(selected.items || []).map((it, i) => (
                      <tr key={`${it.product || it.name}-${i}`}>
                        <td className="px-3 py-2 font-medium">
                          {it.name}
                          {(it.batches || []).map((b) => (
                            <p key={b.batchNo} className="text-xs font-normal text-slate-400">
                              Batch {b.batchNo}: {fmtQty(b.quantity)}
                            </p>
                          ))}
                        </td>
                        <td className="px-3 py-2">{it.hsn || "-"}</td>
                        <td className="px-3 py-2">{it.unit || "-"}</td>
                        <td className="px-3 py-2 text-right">{fmtQty(it.quantity)}</td>
                      </tr>
                    ))}
                    <tr className="bg-slate-50 font-semibold">
                      <td colSpan={3} className="px-3 py-2">Total</td>
                      <td className="px-3 py-2 text-right">{fmtQty(selected.totalQty)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end gap-2 flex-wrap">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={docBusy}
                  onClick={() => openChallanPreview(selected)}
                >
                  <ScrollText className="w-3.5 h-3.5 mr-1.5" />
                  Print Challan
                </Button>
                {selected.loadingSheet && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={docBusy}
                    onClick={() => openLoadingSheet(selected.loadingSheet)}
                  >
                    <Layers className="w-3.5 h-3.5 mr-1.5" />
                    Loading Sheet
                  </Button>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Print preview */}
      <Dialog open={!!preview} onOpenChange={(v) => !v && setPreview(null)}>
        <DialogContent className="max-w-5xl sm:max-w-5xl w-full h-[92vh] p-0 flex flex-col overflow-hidden gap-0">
          <DialogHeader className="px-5 py-3 border-b shrink-0 space-y-2">
            <DialogTitle>{preview?.title}</DialogTitle>
            <div>
              <Button size="sm" variant="outline" onClick={printPreview}>
                <Printer className="w-3.5 h-3.5 mr-1.5" />
                Print / Save as PDF
              </Button>
            </div>
          </DialogHeader>
          <div className="flex-1 overflow-auto bg-slate-100 p-4">
            <iframe
              ref={iframeRef}
              title="challan-preview"
              srcDoc={preview?.html || ""}
              className="w-full h-full border-0 bg-white"
            />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}