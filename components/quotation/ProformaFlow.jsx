"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { format } from "date-fns";
import { Plus, Pencil, Printer, FileText, Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import api from "../../utils/api";
import { useAuth } from "../../context/AuthContext";
import ProformaPreviewDialog from "./ProformaPreviewDialog";
import NewQuotationFormPage from "./NewQuotationFormPage";

const money = (v) => `₹${Number(v || 0).toFixed(2)}`;
const fmtDate = (d) => (d ? format(new Date(d), "dd MMM yyyy") : "-");

export default function ProformaFlow() {
  const router = useRouter();
  const auth = useAuth();
  const contextStore = auth?.storedata || auth?.store || auth?.storeData || {};

  const [list, setList] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [products, setProducts] = useState([]);
  const [form, setForm] = useState(null); // { doc, nextNumber }
  const [preview, setPreview] = useState(null); // { doc, store }
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  const fetchList = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get("/proforma");
      setList(res?.data?.docs ?? res?.data ?? []);
    } catch {
      toast.error("Failed to load Proforma Invoices");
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

  const getDoc = async (id) => {
    const res = await api.get(`/proforma/id/${id}`);
    return res?.data?.data || res?.data;
  };

  const openNew = async () => {
    try {
      const res = await api.get("/proforma/next-number");
      setForm({
        doc: null,
        nextNumber: res?.data?.number || res?.data?.data?.number,
      });
    } catch {
      toast.error("Could not get Proforma number");
    }
  };

  const openEdit = async (id) => {
    try {
      const d = await getDoc(id);
      setPreview(null);
      // form quotation field name bojhe
      setForm({
        doc: {
          ...d,
          quotationNumber: d.proformaNumber,
          quotationDate: d.proformaDate,
        },
      });
    } catch {
      toast.error("Failed to open Proforma Invoice");
    }
  };

  const openPreview = async (id) => {
    try {
      const [doc, storeRes] = await Promise.all([
        getDoc(id),
        api.get("/store").catch(() => null),
      ]);
      setPreview({
        doc,
        store: {
          ...contextStore,
          ...(storeRes?.data?.data || storeRes?.data || {}),
        },
      });
    } catch {
      toast.error("Failed to open Proforma Invoice");
    }
  };

  const createInvoice = (id) =>
    router.push(`/dashboard/sales?fromProforma=${id}`);

  if (form) {
    return (
      <NewQuotationFormPage
        key={form.doc?._id || "new"}
        isProforma
        editQuotation={form.doc}
        nextNumber={form.nextNumber}
        customers={customers}
        products={products}
        onBack={() => setForm(null)}
        onSaved={() => {
          setForm(null);
          fetchList();
        }}
        onCustomerCreated={(c) =>
          setCustomers((p) => [c, ...p.filter((x) => x._id !== c._id)])
        }
      />
    );
  }

  const term = search.trim().toLowerCase();
  const filtered = list.filter(
    (x) =>
      !term ||
      [x.proformaNumber, x.customerName, x.customerMobile].some((v) =>
        v?.toLowerCase().includes(term),
      ),
  );

  return (
    <div className="min-h-screen p-3 md:p-4 bg-slate-50">
      <div className="flex items-center justify-between mb-3">
        <h1 className="text-xl md:text-2xl font-bold text-slate-900">
          Proforma Invoice
        </h1>
        <Button size="sm" className="h-9" onClick={openNew}>
          <Plus className="w-4 h-4 mr-1.5" /> New Proforma
        </Button>
      </div>

      <div className="relative mb-3">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <Input
          placeholder="Search by number, customer or phone…"
          className="pl-9 h-9 text-sm"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="bg-white rounded-lg border border-slate-200 overflow-x-auto">
        {loading ? (
          <div className="flex justify-center py-14">
            <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
          </div>
        ) : filtered.length === 0 ? (
          <p className="text-center text-sm text-slate-400 py-14">
            No Proforma Invoices found
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 text-slate-500 text-xs uppercase border-b">
                <th className="text-left px-3 py-2">Proforma No</th>
                <th className="text-left px-3 py-2">Customer</th>
                <th className="text-left px-3 py-2">Date</th>
                <th className="text-right px-3 py-2">Amount</th>
                <th className="text-center px-3 py-2">Status</th>
                <th className="text-center px-3 py-2">Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((x) => (
                <tr
                  key={x._id}
                  onClick={() => openPreview(x._id)}
                  className="border-b border-slate-100 hover:bg-blue-50/50 whitespace-nowrap cursor-pointer"
                >
                  <td className="px-3 py-2">
                    <div className="font-semibold text-slate-800">
                      {x.proformaNumber}
                    </div>
                    {x.sourceQuotationNumber && (
                      <div className="text-xs text-slate-400">
                        Ref: {x.sourceQuotationNumber}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2">{x.customerName || "-"}</td>
                  <td className="px-3 py-2">{fmtDate(x.proformaDate)}</td>
                  <td className="px-3 py-2 text-right font-bold text-blue-600">
                    {money(x.grandTotal)}
                  </td>
                  <td className="px-3 py-2 text-center">
                    <Badge
                      className={
                        x.status === "invoiced"
                          ? "bg-purple-600"
                          : "bg-teal-600"
                      }
                    >
                      {x.status === "invoiced" ? "Invoiced" : "Open"}
                    </Badge>
                  </td>
                  <td
                    className="px-3 py-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex justify-center gap-1.5">
                      {x.status === "open" && (
                        <>
                          <Button
                            size="sm"
                            className="h-8"
                            onClick={() => createInvoice(x._id)}
                          >
                            <FileText className="w-3.5 h-3.5 mr-1" /> Invoice
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8"
                            onClick={() => openEdit(x._id)}
                          >
                            <Pencil className="w-3.5 h-3.5 mr-1" /> Edit
                          </Button>
                        </>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 px-2.5"
                        onClick={() => openPreview(x._id)}
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <ProformaPreviewDialog
        proforma={preview?.doc}
        store={preview?.store}
        onClose={() => setPreview(null)}
        onEdit={openEdit}
        onCreateInvoice={createInvoice}
      />
    </div>
  );
}
