"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import {
  format,
  isToday,
  isYesterday,
  startOfWeek,
  isWithinInterval,
} from "date-fns";
import { toast } from "sonner";
import {
  Search,
  Phone,
  Calendar,
  Plus,
  ReceiptText,
  X,
  Loader2,
  Pencil,
  Printer,
  MessageCircle,
  Download,
  Ban,
  Eye,
  ChefHat,
  Wallet,
  Truck,
  FileCheck,
} from "lucide-react";

import api from "../../utils/api";
import { useAuth } from "../../context/AuthContext";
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
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogCancel,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";
import useStoreGst from "../../src/hooks/useStoreGst";
import { generateInvoiceHTML } from "../../utils/invoiceTemplate";
import { useUSBThermalPrinter } from "../../src/hooks/useUSBThermalPrinter";
import {
  generateThermalInvoiceESCPOS,
  generateThermalReceiptPreviewHTML,
  resolveDotWidth,
} from "../../utils/generateThermalInvoiceESCPOS";
import {
  generateKOTPreviewHTML,
  generateKOTESCPOS,
} from "../../utils/generateThermalKOT";
import { generateInvoicePdfBlob } from "../../utils/invoicePdf";
import PaymentTransactionsPage from "./PaymentTransactionsPage";
import ChallanDialog from "./ChallanDialog";
import EwayBillDialog from "./EwayBillDialog";

const isLocked = (inv) =>
  Boolean(inv?.isEditLocked) ||
  Number(inv?.dueCollectedAmount) > 0 ||
  Number(inv?.returnedAmount) > 0;

const statusStyles = {
  paid: "bg-green-600 text-white",
  partial: "bg-orange-500 text-white",
  unpaid: "bg-red-500 text-white",
  cancelled: "bg-slate-500 text-white",
};

const DATE_FILTERS = [
  { key: "all", label: "All" },
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "thisWeek", label: "This Week" },
];

const STATUS_FILTERS = [
  { key: "paid", label: "Paid" },
  { key: "partial", label: "Partial" },
  { key: "unpaid", label: "Unpaid" },
];

const isMobileDevice = () => {
  if (typeof navigator === "undefined") return false;
  return /Android|iPhone|iPad|iPod|Mobile|webOS/i.test(navigator.userAgent);
};

export default function InvoiceListPage({
  refreshKey,
  onCreateNew,
  onEditInvoice,
}) {
  const auth = useAuth();
  const { hasGst } = useStoreGst();
  const isMrpEnabled = Boolean(auth?.isMrpEnabled);
  const contextStoredata =
    auth?.storedata || auth?.store || auth?.storeData || null;

  const [invoices, setInvoices] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [storedata, setStoredata] = useState(contextStoredata || {});
  const [storeLoading, setStoreLoading] = useState(!contextStoredata);
  const [searchQuery, setSearchQuery] = useState("");
  const [dateFilter, setDateFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [limit, setLimit] = useState(10);
  const [page, setPage] = useState(1);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewHtml, setPreviewHtml] = useState("");
  const [previewLoadingId, setPreviewLoadingId] = useState(null);
  const [activePreviewNumber, setActivePreviewNumber] = useState("");
  const [activePreviewMeta, setActivePreviewMeta] = useState({
    customerName: "",
    customerMobile: "",
    grandTotal: 0,
  });

  const [activePreviewId, setActivePreviewId] = useState(null);
  const [activePreviewStatus, setActivePreviewStatus] = useState("active");
  const [activePreviewLocked, setActivePreviewLocked] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [activePreviewPageFormat, setActivePreviewPageFormat] = useState("a4");
  const [isSavingPrintPref, setIsSavingPrintPref] = useState(false);
  const previewParamsRef = useRef(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [viewingPayments, setViewingPayments] = useState(null);
  const [challanOpen, setChallanOpen] = useState(false);
  const [ewayOpen, setEwayOpen] = useState(false);
  const [activePreviewEway, setActivePreviewEway] = useState(null);

  const [sendingWhatsApp, setSendingWhatsApp] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const iframeRef = useRef(null);

  const [thermalPreviewOpen, setThermalPreviewOpen] = useState(false);
  const [thermalPreviewHtml, setThermalPreviewHtml] = useState("");
  const [isThermalPrinting, setIsThermalPrinting] = useState(false);
  const thermalPreviewIframeRef = useRef(null);

  const thermalPayloadRef = useRef(null);

  const [kotPreviewOpen, setKotPreviewOpen] = useState(false);
  const [kotPreviewHtml, setKotPreviewHtml] = useState("");
  const [isKOTPrinting, setIsKOTPrinting] = useState(false);
  const kotPreviewIframeRef = useRef(null);

  const pageFormat = storedata?.settings?.printMode === "a5" ? "a5" : "a4";
  const hasWebSerial =
    typeof navigator !== "undefined" && "serial" in navigator;

  const {
    connect: connectPrinter,
    selectNewPort,
    print: sendToPrinter,
    isConnected: isPrinterConnected,
    isConnecting: isPrinterConnecting,
  } = useUSBThermalPrinter();

  const THERMAL_PAPER_WIDTH_MM = storedata?.settings?.thermalPaperWidthMM || 58;

  useEffect(() => {
    fetchInvoices();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey]);

  useEffect(() => {
    if (contextStoredata && Object.keys(contextStoredata).length > 0) {
      setStoredata(contextStoredata);
      setStoreLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contextStoredata]);

  useEffect(() => {
    if (contextStoredata && Object.keys(contextStoredata).length > 0) return;

    const fetchStore = async () => {
      setStoreLoading(true);
      try {
        const res = await api.get("/store");
        const doc = res?.data?.data || res?.data;
        if (doc && typeof doc === "object") {
          setStoredata(doc);
        } else {
          console.error("Store API returned unexpected shape:", res?.data);
        }
      } catch (err) {
        console.error("Failed to fetch store data:", err);
        toast.error("Couldn't load store details for invoice preview");
      } finally {
        setStoreLoading(false);
      }
    };

    fetchStore();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contextStoredata]);

  const fetchInvoices = async () => {
    setIsLoading(true);
    try {
      const res = await api.get("/invoice?limit=200&sort=-createdAt");
      setInvoices(res?.data?.docs || res?.data || []);
    } catch {
      toast.error("Failed to load invoices");
    } finally {
      setIsLoading(false);
    }
  };

  const getDisplayStatus = (inv) =>
    (inv.status || "").toLowerCase() === "cancelled"
      ? "cancelled"
      : inv.paymentStatus;

  const filteredInvoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return invoices.filter((inv) => {
      const matchesSearch =
        !q ||
        inv.customerName?.toLowerCase().includes(q) ||
        inv.customerMobile?.includes(q) ||
        inv.invoiceNumber?.toLowerCase().includes(q);
      if (!matchesSearch) return false;

      if (dateFilter !== "all") {
        const createdAt = new Date(inv.createdAt || inv.invoiceDate);
        if (dateFilter === "today" && !isToday(createdAt)) return false;
        if (dateFilter === "yesterday" && !isYesterday(createdAt)) return false;
        if (dateFilter === "thisWeek") {
          const weekStart = startOfWeek(new Date(), { weekStartsOn: 1 });
          if (
            !isWithinInterval(createdAt, { start: weekStart, end: new Date() })
          )
            return false;
        }
      }
      if (statusFilter !== "all" && inv.paymentStatus !== statusFilter)
        return false;
      return true;
    });
  }, [invoices, searchQuery, dateFilter, statusFilter]);

  useEffect(() => {
    setPage(1);
  }, [searchQuery, dateFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredInvoices.length / limit));
  const pagedInvoices = filteredInvoices.slice(
    (page - 1) * limit,
    page * limit,
  );

  const chips = [...DATE_FILTERS, ...STATUS_FILTERS];

  const isChipActive = (chip) => {
    const isDateChip = DATE_FILTERS.some((f) => f.key === chip.key);
    if (isDateChip) return dateFilter === chip.key;
    return statusFilter === chip.key;
  };

  const handleChipClick = (chip) => {
    const isDateChip = DATE_FILTERS.some((f) => f.key === chip.key);
    if (isDateChip) {
      setDateFilter(chip.key);
    } else {
      setStatusFilter((prev) => (prev === chip.key ? "all" : chip.key));
    }
  };

  const buildEffectiveStoredata = (doc, liveStoredata) => {
    const hasEmbeddedStoreData = !!doc?.name;
    if (!hasEmbeddedStoreData) return liveStoredata || {};
    return {
      ...liveStoredata,
      name: doc.name,
      tagline: doc.tagline ?? liveStoredata?.tagline,
      ownershipType: doc.ownershipType ?? liveStoredata?.ownershipType,
      gstNumber: doc.gstNumber ?? liveStoredata?.gstNumber,
      panNumber: doc.panNumber ?? liveStoredata?.panNumber,
      registrationNo: doc.registrationNo ?? liveStoredata?.registrationNo,
      contactNo: doc.contactNo ?? liveStoredata?.contactNo,
      contactNo: doc.contactNo ?? liveStoredata?.contactNo,
      alternativeContactNo:
        liveStoredata?.alternativeContactNo ?? doc.alternativeContactNo,
      email: doc.email ?? liveStoredata?.email,
      address: doc.address ?? liveStoredata?.address,
      bankDetails: doc.bankDetails ?? liveStoredata?.bankDetails,
      settings: {
        ...(doc.settings ?? liveStoredata?.settings ?? {}),
        showGstPerUnit:
          liveStoredata?.settings?.showGstPerUnit ??
          doc.settings?.showGstPerUnit ??
          false,
        // ✅ NEW: watermark live store theke
        watermarkText: liveStoredata?.settings?.watermarkText ?? "",
        watermarkOrientation:
          liveStoredata?.settings?.watermarkOrientation ?? "diagonal",
        watermarkType: liveStoredata?.settings?.watermarkType ?? "text",
      },
      watermarkImageUrl: liveStoredata?.watermarkImageUrl ?? "",
      logoUrl: liveStoredata?.logoUrl ?? doc.logoUrl,
      signatureUrl: liveStoredata?.signatureUrl ?? doc.signatureUrl,
      isActive: doc.isActive ?? liveStoredata?.isActive,
    };
  };

  const handleRowClick = async (inv) => {
    if (storeLoading) {
      toast.info("Store details are still loading, try again in a moment");
      return;
    }

    try {
      setPreviewLoadingId(inv._id);
      setActivePreviewId(inv._id);

      const [res, storeRes] = await Promise.all([
        api.get(`/invoice/id/${inv._id}`),
        api.get("/store").catch(() => null),
      ]);
      const doc = res?.data?.data || res?.data || inv;

      // Context stale hote pare, tai watermark-er jonno fresh store nao
      const freshStore = storeRes?.data?.data || storeRes?.data;
      const liveStore =
        freshStore && typeof freshStore === "object"
          ? { ...storedata, ...freshStore }
          : storedata;

      const effectiveStoredata = buildEffectiveStoredata(doc, liveStore);

      setActivePreviewStatus((doc.status || "active").toLowerCase());
      setActivePreviewLocked(isLocked(doc) || isLocked(inv));
      setActivePreviewEway(doc.ewayBill || null);

      const rawItems = doc.items || doc.cartItems || [];
      const isGstDoc = doc.type === "gst";

      const cartItems = rawItems.map((it) => {
        const qty = Number(it.qty ?? it.quantity ?? 0);

        // Stored selling price (tax-inclusive hole inclusive-i thake, jemon 600)
        const sellingPriceRaw = Number(
          it.price ??
            it.sellingPrice ??
            it.baseRate ??
            it.rate ??
            it.unitPrice ??
            0,
        );
        const gstRate = Number(it.gstRate ?? 0);
        const isTaxInclusive = Boolean(it.isTaxInclusive);
        const discountType =
          it.discountType === "percentage"
            ? "percent"
            : it.discountType || "amount";
        const discount = Number(it.discount ?? 0);

        // ✅ FIX: SalesFlow-er moto exactly same logic —
        // GST invoice + tax-inclusive hole baseRate = price / (1 + gst%)
        // (600 -> 508.47). Non-GST hole kono division hobe na.
        const shouldStripTax = isGstDoc && isTaxInclusive && gstRate > 0;
        const baseRate = shouldStripTax
          ? sellingPriceRaw / (1 + gstRate / 100)
          : sellingPriceRaw;

        const perUnitDiscount =
          discountType === "percent"
            ? (sellingPriceRaw * discount) / 100
            : discount;

        let taxableValue =
          it.taxableValue != null ? Number(it.taxableValue) : undefined;
        if (taxableValue === undefined) {
          // ✅ FIX: sellingPriceRaw theke start korchi (baseRate theke na),
          // noile double-division hoye jabe.
          let perUnitTaxable = Math.max(sellingPriceRaw - perUnitDiscount, 0);
          if (shouldStripTax) {
            perUnitTaxable = perUnitTaxable / (1 + gstRate / 100);
          }
          taxableValue = perUnitTaxable * qty;
        }

        const gstAmount = !isGstDoc
          ? 0
          : it.gstAmount != null
            ? Number(it.gstAmount)
            : (taxableValue * gstRate) / 100;

        const total =
          it.total != null ? Number(it.total) : taxableValue + gstAmount;

        return {
          _id: it._id || it.product,
          name: it.name,
          hsn: it.hsn,
          unit: it.unit,
          qty,
          baseRate, // ✅ ekhon 508.47 (GST bad)
          price: sellingPriceRaw, // ✅ raw price (discount calc-er jonno template eta use kore)
          sellingPrice: sellingPriceRaw,
          discount,
          discountType,
          gstRate,
          isTaxInclusive,
          mrp: Number(it.mrp ?? 0),
          batchNo: it.batchNo || "",
          taxableValue,
          gstAmount,
          total,
        };
      });

      const subTotal = Number(
        doc.invoiceCalculations?.subTotal ?? doc.subTotal ?? 0,
      );
      const discountTotal = Number(
        doc.invoiceCalculations?.discountTotal ??
          doc.discountTotal ??
          doc.totalDiscount ??
          0,
      );
      const grandTotal = Number(
        doc.invoiceCalculations?.grandTotal ?? doc.grandTotal ?? 0,
      );
      const roundOff = Number(
        doc.invoiceCalculations?.roundOff ?? doc.roundOff ?? 0,
      );

      const resolvedPaidAmount = Number(
        doc.paidAmount ??
          doc.paid ??
          doc.amountPaid ??
          doc.totalPaid ??
          (doc.transactions || []).reduce(
            (sum, tx) => sum + Number(tx.amount || 0),
            0,
          ) ??
          0,
      );
      const resolvedDueAmount = Number(
        doc.dueAmount ??
          doc.due ??
          doc.amountDue ??
          doc.balanceDue ??
          Math.max(grandTotal - resolvedPaidAmount, 0),
      );

      const isIgstDoc = Boolean(doc.isIgst);
      const computedGstBreakdown = {};

      cartItems.forEach((item) => {
        const rate = item.gstRate || 0;
        if (rate <= 0) return;

        if (!computedGstBreakdown[rate]) {
          computedGstBreakdown[rate] = {
            taxableAmount: 0,
            cgstAmount: 0,
            sgstAmount: 0,
            igstAmount: 0,
            totalGst: 0,
          };
        }

        computedGstBreakdown[rate].taxableAmount += item.taxableValue;
        computedGstBreakdown[rate].cgstAmount += isIgstDoc
          ? 0
          : item.gstAmount / 2;
        computedGstBreakdown[rate].sgstAmount += isIgstDoc
          ? 0
          : item.gstAmount / 2;
        computedGstBreakdown[rate].igstAmount += isIgstDoc ? item.gstAmount : 0;
        computedGstBreakdown[rate].totalGst += item.gstAmount;
      });

      const storedGstBreakdown =
        doc.invoiceCalculations?.gstBreakdown || doc.gstBreakdown || {};
      const gstBreakdown =
        Object.keys(storedGstBreakdown).length > 0
          ? storedGstBreakdown
          : computedGstBreakdown;

      const invoiceCalculations = {
        subtotal: subTotal,
        discountTotal,
        grandTotal,
        roundOff,
        gstBreakdown,
        totalQuantity:
          doc.invoiceCalculations?.totalQuantity ??
          doc.totalQuantity ??
          cartItems.reduce((s, i) => s + Number(i.qty || 0), 0),
      };

      const deliveryAddress = doc.deliveryAddress?.trim() || "";

      const formValues = {
        customerName: doc.customerName,
        customerMobile: doc.customerMobile,
        contactNumber: doc.customerMobile,
        customerAddress: doc.customerAddress,
        customerDeliveryAddress: deliveryAddress,
        customerCity: doc.customerCity,
        customerState: doc.customerState,
        customerGstNumber: doc.customerGstNumber,
      };

      const dateObj = new Date(doc.createdAt || doc.invoiceDate);

      const invoiceData = {
        transactions: doc.transactions || [],
        remarks: doc.remarks || "",
        paymentMethod: doc.paymentMethod,
        paymentNote: doc.paymentNote,
        deliveryAddress,
        status: doc.status,
        isIgst: isIgstDoc,
        subTotal,
        discountTotal,
        roundOff,
        grandTotal,
        returnedAmount: doc.returnedAmount,
        refundedAmount: doc.refundedAmount,
        ewayBill: doc.ewayBill || null,
      };

      thermalPayloadRef.current = {
        createdInvoice: true,
        invoiceData,
        formValues,
        cartItems,
        invoiceCalculations,
        invoiceNumber: doc.invoiceNumber,
        invoiceDate: dateObj,
        storedata: effectiveStoredata,
        isGstInvoice: isGstDoc,
        isFreePlan:
          effectiveStoredata?.isFreePlan ?? storedata?.isFreePlan ?? true,
        payment: {
          paid: resolvedPaidAmount,
          due: resolvedDueAmount,
          status: doc.paymentStatus ?? "unpaid",
        },
      };

      const invoiceHtmlParams = {
        preview: false,
        createdInvoice: true,
        invoiceData,
        formValues,
        cartItems,
        invoiceCalculations,
        invoiceNumber: doc.invoiceNumber,
        currentDate: format(dateObj, "dd-MMM-yyyy"),
        currentTime: format(dateObj, "hh:mm a"),
        storedata: effectiveStoredata,
        invoiceDate: dateObj,
        isGstInvoice: isGstDoc,
        isMrpEnabled,
        isFreePlan:
          effectiveStoredata?.isFreePlan ?? storedata?.isFreePlan ?? true,
        payment: {
          paid: resolvedPaidAmount,
          due: resolvedDueAmount,
          status: doc.paymentStatus ?? "unpaid",
        },
      };
      previewParamsRef.current = invoiceHtmlParams;

      const html = generateInvoiceHTML({ ...invoiceHtmlParams, pageFormat });

      setActivePreviewNumber(doc.invoiceNumber);
      setActivePreviewPageFormat(pageFormat);
      setActivePreviewMeta({
        customerName: doc.customerName || "",
        customerMobile: doc.customerMobile || "",
        grandTotal,
      });
      setPreviewHtml(html);
      setPreviewOpen(true);
    } catch (err) {
      console.error(err);
      toast.error("Failed to load invoice preview");
    } finally {
      setPreviewLoadingId(null);
    }
  };

  const handlePrint = () => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    win.focus();
    win.print();
  };

  const buildThermalPreviewHtml = async () => {
    const payload = thermalPayloadRef.current;
    if (!payload) return "";
    return generateThermalReceiptPreviewHTML(payload, THERMAL_PAPER_WIDTH_MM);
  };

  const handleThermalPreview = async () => {
    const payload = thermalPayloadRef.current;
    if (!payload) {
      toast.error("Invoice data not ready yet, try again");
      return;
    }
    const html = await buildThermalPreviewHtml();
    setThermalPreviewHtml(html);
    setThermalPreviewOpen(true);
  };

  const handleThermalPreviewIframeLoad = () => {
    const iframe = thermalPreviewIframeRef.current;
    if (!iframe) return;
    try {
      const doc = iframe.contentDocument || iframe.contentWindow.document;
      const height = doc?.body?.scrollHeight || 600;
      iframe.style.height = `${height + 20}px`;
    } catch (err) {
      console.warn("Thermal preview resize failed:", err);
    }
  };

  const handleThermalPreviewPrint = () => {
    const win = thermalPreviewIframeRef.current?.contentWindow;
    if (!win) return;
    win.focus();
    win.print();
  };

  const handleKOTPreview = async () => {
    const payload = thermalPayloadRef.current;
    if (!payload) {
      toast.error("Invoice data not ready yet, try again");
      return;
    }
    const html = await generateKOTPreviewHTML(payload, THERMAL_PAPER_WIDTH_MM);
    setKotPreviewHtml(html);
    setKotPreviewOpen(true);
  };

  const handleKOTPreviewIframeLoad = () => {
    const iframe = kotPreviewIframeRef.current;
    if (!iframe) return;
    try {
      const doc = iframe.contentDocument || iframe.contentWindow.document;
      const height = doc?.body?.scrollHeight || 600;
      iframe.style.height = `${height + 20}px`;
    } catch (err) {
      console.warn("KOT preview resize failed:", err);
    }
  };

  const handleKOTPreviewPrint = () => {
    const win = kotPreviewIframeRef.current?.contentWindow;
    if (!win) return;
    win.focus();
    win.print();
  };

  const handleGenerateKOT = async () => {
    if (!isPrinterConnected) {
      toast.error("Click 'Connect Printer' first");
      return;
    }
    const payload = thermalPayloadRef.current;
    if (!payload) {
      toast.error("Invoice data not ready yet, try again");
      return;
    }
    try {
      setIsKOTPrinting(true);
      const kot = await generateKOTESCPOS(payload, THERMAL_PAPER_WIDTH_MM);
      await sendToPrinter(kot);
      toast.success("KOT sent to printer");
    } catch (err) {
      console.error("KOT print error:", err);
      toast.error(err.message || "KOT print failed");
    } finally {
      setIsKOTPrinting(false);
    }
  };

  const handleConnectPrinter = async () => {
    try {
      await connectPrinter();
      toast.success("Printer connected successfully");
    } catch (err) {
      toast.error(err.message || "Failed to connect printer");
    }
  };

  const handleChangePrinter = async () => {
    try {
      await selectNewPort();
      toast.success("Printer changed successfully");
    } catch (err) {
      toast.error(err.message || "Failed to change printer");
    }
  };

  const handleUSBThermalPrint = async () => {
    if (!isPrinterConnected) {
      toast.error("Click 'Connect Printer' first");
      return;
    }
    const payload = thermalPayloadRef.current;
    if (!payload) {
      toast.error("Invoice data not ready yet, try again");
      return;
    }
    try {
      setIsThermalPrinting(true);
      const receipt = await generateThermalInvoiceESCPOS(
        payload,
        THERMAL_PAPER_WIDTH_MM,
      );
      await sendToPrinter(receipt);
      toast.success("Bill sent to printer");
    } catch (err) {
      console.error("USB print error:", err);
      toast.error(err.message || "USB print failed");
    } finally {
      setIsThermalPrinting(false);
    }
  };

  const toDataURL = async (url) => {
    try {
      const proxyUrl = `/api/image-proxy?url=${encodeURIComponent(url)}`;
      const res = await fetch(proxyUrl);
      if (!res.ok) throw new Error(`Proxy fetch failed: ${res.status}`);
      const blob = await res.blob();
      return await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    } catch (err) {
      console.warn("Image fetch failed, keeping original src:", url, err);
      return null;
    }
  };

  const inlineImagesAsBase64 = async (doc) => {
    const imgs = Array.from(doc.querySelectorAll("img"));
    await Promise.all(
      imgs.map(async (img) => {
        const src = img.getAttribute("src");
        if (!src || src.startsWith("data:")) return;
        const dataUrl = await toDataURL(src);
        if (dataUrl) img.src = dataUrl;
      }),
    );
  };

  const waitForImagesToLoad = (doc) => {
    const imgs = Array.from(doc.querySelectorAll("img"));
    return Promise.all(
      imgs.map((img) => {
        if (img.complete) return Promise.resolve();
        return new Promise((resolve) => {
          img.addEventListener("load", resolve, { once: true });
          img.addEventListener("error", resolve, { once: true });
        });
      }),
    );
  };

  const generatePdfBlob = async () => {
    const idoc = iframeRef.current?.contentDocument;
    return generateInvoicePdfBlob({
      idoc,
      pageFormat: activePreviewPageFormat,
    });
  };

  const downloadBlob = (blob, filename) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadClick = async () => {
    try {
      setIsDownloading(true);
      const blob = await generatePdfBlob();
      const filename = `Invoice-${activePreviewNumber}.pdf`;
      downloadBlob(blob, filename);
      toast.success("Invoice PDF download successfully");
    } catch (err) {
      console.error("Download error:", err);
      toast.error("Failed to download PDF");
    } finally {
      setIsDownloading(false);
    }
  };

  const handleWhatsAppShare = async () => {
    const phoneDigits = (activePreviewMeta.customerMobile || "").replace(
      /\D/g,
      "",
    );

    if (!phoneDigits) {
      toast.error("Customer phone number not found on this bill");
      return;
    }

    try {
      setSendingWhatsApp(true);
      const blob = await generatePdfBlob();
      const filename = `Invoice-${activePreviewNumber}.pdf`;
      const message = `Hello ${
        activePreviewMeta.customerName || "Customer"
      },\nHere is your invoice #${activePreviewNumber}.\nThank you for your business!\nTotal Amount: ₹${
        activePreviewMeta.grandTotal ?? 0
      }`;
      const waNumber =
        phoneDigits.length === 10 ? `91${phoneDigits}` : phoneDigits;

      // ✅ FIX: navigator.share() shudhu MOBILE device-e use kora hocche —
      // ota-i eta-r expected UX (native share sheet). Desktop/laptop-e
      // navigator.canShare({files}) true dile o OS-level "which app"
      // picker khule jay (WhatsApp Web soho onno app-o suggest kore),
      // tai desktop-e eta shorasori skip kore direct PDF download +
      // wa.me link open kora hocche — WhatsApp Web 100% sure-shot khulbe.
      const file = new File([blob], filename, { type: "application/pdf" });
      const canUseNativeShare =
        isMobileDevice() &&
        navigator.canShare &&
        navigator.canShare({ files: [file] });

      if (canUseNativeShare) {
        await navigator.share({
          files: [file],
          title: `Invoice #${activePreviewNumber}`,
          text: message,
        });
        return;
      }

      downloadBlob(blob, filename);
      toast.success("Invoice PDF download successfully");
      window.open(
        `https://wa.me/${waNumber}?text=${encodeURIComponent(message)}`,
        "_blank",
      );
    } catch (err) {
      if (err?.name !== "AbortError") {
        console.error("WhatsApp share error:", err);
        toast.error("Failed to share on WhatsApp");
      }
    } finally {
      setSendingWhatsApp(false);
    }
  };

  const handleEwayChanged = (eb) => {
    setActivePreviewEway(eb || null);
    if (previewParamsRef.current) {
      previewParamsRef.current = {
        ...previewParamsRef.current,
        invoiceData: {
          ...previewParamsRef.current.invoiceData,
          ewayBill: eb || null,
        },
      };
      setPreviewHtml(
        generateInvoiceHTML({
          ...previewParamsRef.current,
          pageFormat: activePreviewPageFormat,
        }),
      );
    }
    fetchInvoices();
  };

  const handleEditFromPreview = () => {
    if (!activePreviewId) return;
    setPreviewOpen(false);
    onEditInvoice(activePreviewId);
  };

  const handleCancelClick = () => {
    setShowCancelConfirm(true);
  };

  const handleConfirmCancelInvoice = async () => {
    if (!activePreviewId) return;
    try {
      setIsCancelling(true);
      await api.put(`/invoice/status/${activePreviewId}`, {
        status: "cancelled",
      });
      toast.success("Invoice cancelled successfully");
      setShowCancelConfirm(false);
      setPreviewOpen(false);
      await fetchInvoices();
    } catch (err) {
      console.error("Cancel invoice failed:", err);
      toast.error("Failed to cancel invoice");
    } finally {
      setIsCancelling(false);
    }
  };

  const handleChangePrintFormat = async (newFormat) => {
    if (newFormat === activePreviewPageFormat || isSavingPrintPref) return;
    const params = previewParamsRef.current;
    if (!params) return;

    // ✅ Instant feedback — local re-render, kono API wait na kore
    setActivePreviewPageFormat(newFormat);
    setPreviewHtml(generateInvoiceHTML({ ...params, pageFormat: newFormat }));

    // ✅ Background-e store-wide default hisebe save kora hocche
    // (PrintPreference.jsx-er moto same endpoint)
    setIsSavingPrintPref(true);
    try {
      const formData = new FormData();
      formData.append("settings", JSON.stringify({ printMode: newFormat }));
      const res = await api.put("/store/update-my-store", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const body = res?.success !== undefined ? res : res?.data;
      if (body?.success) {
        toast.success(`Print format set to ${newFormat.toUpperCase()}`);
        setStoredata((prev) => ({
          ...prev,
          settings: { ...(prev?.settings || {}), printMode: newFormat },
        }));
      } else {
        toast.error(body?.message || "Failed to save print preference");
      }
    } catch (err) {
      console.error("Print preference save failed:", err);
      toast.error("Failed to save print preference");
    } finally {
      setIsSavingPrintPref(false);
    }
  };

  if (viewingPayments) {
    return (
      <PaymentTransactionsPage
        type="invoice"
        recordId={viewingPayments.id}
        recordNumber={viewingPayments.number}
        onBack={() => {
          setViewingPayments(null);
          fetchInvoices(); // payment cancel hole status refresh hobe
        }}
      />
    );
  }

  return (
    <div className="min-h-screen p-3 md:p-4 bg-slate-50">
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <ReceiptText className="w-5 h-5 text-blue-600" />
          <div>
            <h1 className="text-xl md:text-2xl font-bold text-slate-900">
              Invoices
            </h1>
            <p className="text-sm text-slate-400">Manage your sales invoices</p>
          </div>
        </div>
        <Button
          onClick={onCreateNew}
          size="sm"
          className="text-sm h-9 px-4 bg-blue-600 hover:bg-blue-700 text-white"
        >
          <Plus className="w-4 h-4 mr-1.5" />
          New Invoice
        </Button>
      </div>

      {/* Search + limit */}
      <div className="flex gap-2 mb-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <Input
            placeholder="Search by name, phone, or invoice number…"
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

      {/* Filter chips */}
      <div className="flex gap-2 overflow-x-auto pb-1 mb-3 no-scrollbar">
        {chips.map((chip) => {
          const active = isChipActive(chip);
          const isStatusChip = STATUS_FILTERS.some((f) => f.key === chip.key);
          return (
            <button
              key={chip.key}
              onClick={() => handleChipClick(chip)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium whitespace-nowrap border transition-colors ${
                active
                  ? isStatusChip
                    ? "bg-blue-50 text-blue-600 border-blue-200"
                    : "bg-emerald-50 text-emerald-600 border-emerald-200"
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
          <span className="text-base font-semibold text-slate-700">
            Invoices
          </span>
          <span className="text-sm text-slate-400">
            Showing {pagedInvoices.length} of {filteredInvoices.length}
          </span>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-14 text-slate-400 text-sm">
            <Loader2 className="w-5 h-5 mr-2 animate-spin" />
            Loading invoices...
          </div>
        ) : filteredInvoices.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 text-center">
            <ReceiptText className="w-11 h-11 text-slate-300 mb-2" />
            <p className="text-base font-semibold text-slate-700">
              No Invoices Found
            </p>
            <p className="text-sm text-slate-400 max-w-xs mt-0.5 mb-3">
              {searchQuery
                ? `No invoices match "${searchQuery}".`
                : "Start by creating your first invoice."}
            </p>
            {!searchQuery && (
              <Button
                onClick={onCreateNew}
                size="sm"
                className="text-sm h-9 bg-blue-600 hover:bg-blue-700 text-white"
              >
                <Plus className="w-4 h-4 mr-1.5" />
                New Invoice
              </Button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide border-b border-slate-200">
                  <th className="text-left font-semibold px-3 py-2 w-8">#</th>
                  <th className="text-left font-semibold px-3 py-2">
                    Customer
                  </th>
                  <th className="text-left font-semibold px-3 py-2">Phone</th>
                  <th className="text-left font-semibold px-3 py-2">
                    Invoice #
                  </th>
                  <th className="text-left font-semibold px-3 py-2">Date</th>
                  <th className="text-center font-semibold px-3 py-2">
                    Status
                  </th>
                  <th className="text-right font-semibold px-3 py-2">Amount</th>
                  <th className="text-center font-semibold px-3 py-2 w-36">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody>
                {pagedInvoices.map((inv, index) => (
                  <tr
                    key={inv._id}
                    onClick={() => handleRowClick(inv)}
                    className={`cursor-pointer border-b border-slate-100 last:border-0 hover:bg-blue-50/60 transition-colors ${
                      index % 2 === 1 ? "bg-slate-50/40" : "bg-white"
                    }`}
                  >
                    <td className="px-3 py-2 text-slate-400 text-sm align-middle">
                      {(page - 1) * limit + index + 1}
                    </td>

                    <td className="px-3 py-2 align-middle">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-medium text-slate-800 truncate text-sm">
                          {inv.customerName || "No Customer Found"}
                        </span>
                        {hasGst && (
                          <Badge
                            variant="outline"
                            className="text-[10px] px-1.5 py-0.5 shrink-0"
                          >
                            {inv.type === "gst" ? "GST" : "Non-GST"}
                          </Badge>
                        )}
                        {inv.ewayBill?.status === "active" && (
                          <Badge className="text-[10px] px-1.5 py-0.5 shrink-0 bg-emerald-600 text-white">
                            EWB
                          </Badge>
                        )}
                      </div>
                    </td>

                    <td className="px-3 py-2 text-slate-500 text-sm align-middle whitespace-nowrap">
                      <span className="flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5" />
                        {inv.customerMobile || "-"}
                      </span>
                    </td>

                    <td className="px-3 py-2 text-slate-700 italic font-medium text-sm align-middle whitespace-nowrap">
                      #{inv.invoiceNumber}
                    </td>

                    <td className="px-3 py-2 text-slate-500 text-sm align-middle whitespace-nowrap">
                      <span className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5" />
                        {format(
                          new Date(inv.createdAt || inv.invoiceDate),
                          "dd MMM yyyy, hh:mm a",
                        )}
                      </span>
                    </td>

                    <td className="px-3 py-2 text-center align-middle">
                      <Badge
                        className={`text-[11px] capitalize ${
                          statusStyles[getDisplayStatus(inv)] ||
                          statusStyles.unpaid
                        }`}
                      >
                        {getDisplayStatus(inv)}
                      </Badge>
                    </td>

                    <td className="px-3 py-2 text-right align-middle whitespace-nowrap">
                      <span className="text-blue-600 font-bold text-sm">
                        ₹{Number(inv.grandTotal || 0).toFixed(2)}
                      </span>
                      {inv.returnedAmount > 0 && (
                        <p className="text-[10px] text-red-600">
                          Returned ₹{inv.returnedAmount.toFixed(2)}
                        </p>
                      )}
                    </td>

                    <td
                      className="px-3 py-2 text-center align-middle whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex flex-col items-center gap-0.5">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => handleRowClick(inv)}
                            title="Preview Invoice"
                            disabled={previewLoadingId === inv._id}
                            className="flex items-center justify-center w-8 h-8 rounded-md bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors disabled:opacity-50"
                          >
                            {previewLoadingId === inv._id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            onClick={() =>
                              setViewingPayments({
                                id: inv._id,
                                number: inv.invoiceNumber,
                              })
                            }
                            title="Payment Transactions"
                            className="flex items-center justify-center w-8 h-8 rounded-md bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors"
                          >
                            <Wallet className="w-3.5 h-3.5" />
                          </button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 px-3 text-sm"
                            disabled={
                              isLocked(inv) || previewLoadingId === inv._id
                            }
                            onClick={() => onEditInvoice(inv._id)}
                          >
                            {previewLoadingId === inv._id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <>
                                <Pencil className="w-3.5 h-3.5 mr-1" />
                                Edit
                              </>
                            )}
                          </Button>
                        </div>
                        {isLocked(inv) && (
                          <span className="text-[10px] leading-tight text-slate-400">
                            Payment or return exists
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pagination */}
      {!isLoading && filteredInvoices.length > 0 && (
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

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-w-5xl w-full h-[92vh] p-0 flex flex-col overflow-hidden gap-0">
          <DialogHeader className="px-5 py-3 border-b shrink-0 space-y-2.5">
            <DialogTitle className="flex items-center gap-2 text-base md:text-lg font-semibold text-slate-800">
              <span>Invoice Number :</span>
              {activePreviewNumber && (
                <span className="text-slate-500 font-normal">
                  #{activePreviewNumber}
                </span>
              )}
              {activePreviewStatus === "cancelled" && (
                <Badge className="text-[10px] bg-slate-500 text-white">
                  Cancelled
                </Badge>
              )}

              {/* A4 / A5 live toggle */}
              <div className="flex items-center gap-1 bg-slate-100 rounded-lg p-1 border border-slate-200 ml-1">
                {["a4", "a5"].map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => handleChangePrintFormat(fmt)}
                    disabled={isSavingPrintPref}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold uppercase transition-colors ${
                      activePreviewPageFormat === fmt
                        ? "bg-white text-blue-600 shadow-sm"
                        : "text-slate-500 hover:text-slate-700"
                    }`}
                  >
                    {fmt}
                  </button>
                ))}
                {isSavingPrintPref && (
                  <Loader2 className="w-3 h-3 animate-spin text-slate-400 mx-1" />
                )}
              </div>
            </DialogTitle>

            {/* ✅ Action buttons — Invoice Created dialog er moto same set */}
            <div className="flex gap-2 flex-wrap">
              <div className="flex flex-col items-start">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleEditFromPreview}
                  disabled={activePreviewLocked}
                  className="text-slate-700 border-slate-200 hover:bg-slate-50 disabled:opacity-50"
                >
                  <Pencil className="w-3.5 h-3.5 mr-1.5" />
                  Edit
                </Button>
                {activePreviewLocked && (
                  <span className="text-[10px] leading-tight text-slate-400 mt-0.5">
                    Payment or return exists
                  </span>
                )}
              </div>

              <Button
                size="sm"
                variant="outline"
                onClick={handleWhatsAppShare}
                disabled={sendingWhatsApp}
                className="text-green-600 border-green-200 hover:bg-green-50"
              >
                {sendingWhatsApp ? (
                  <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                ) : (
                  <MessageCircle className="w-3.5 h-3.5 mr-1.5" />
                )}
                WhatsApp
              </Button>

              <Button size="sm" variant="outline" onClick={handlePrint}>
                <Printer className="w-3.5 h-3.5 mr-1.5" />
                Print
              </Button>

              <Button
                size="sm"
                variant="outline"
                onClick={() => setChallanOpen(true)}
                disabled={activePreviewStatus === "cancelled"}
                className="text-blue-700 border-blue-200 hover:bg-blue-50"
              >
                <Truck className="w-3.5 h-3.5 mr-1.5" />
                Challan
              </Button>

              {/* <Button
                size="sm"
                variant="outline"
                onClick={() => setEwayOpen(true)}
                disabled={
                  activePreviewStatus === "cancelled" && !activePreviewEway
                }
                className="text-emerald-700 border-emerald-200 hover:bg-emerald-50"
              >
                <FileCheck className="w-3.5 h-3.5 mr-1.5" />
                {activePreviewEway?.status === "active"
                  ? "E-way Bill ✓"
                  : "E-way Bill"}
              </Button> */}

              <Button
                size="sm"
                variant="outline"
                onClick={handleThermalPreview}
                className="text-purple-600 border-purple-200 hover:bg-purple-50"
              >
                <Eye className="w-3.5 h-3.5 mr-1.5" />
                Thermal Preview
              </Button>

              <Button
                size="sm"
                variant="outline"
                onClick={handleKOTPreview}
                className="text-orange-600 border-orange-200 hover:bg-orange-50"
              >
                <ChefHat className="w-3.5 h-3.5 mr-1.5" />
                KOT View
              </Button>

              {hasWebSerial &&
                (!isPrinterConnected ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleConnectPrinter}
                    disabled={isPrinterConnecting}
                    className="text-emerald-600 border-emerald-200 hover:bg-emerald-50"
                  >
                    {isPrinterConnecting ? (
                      <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                    ) : (
                      <Printer className="w-3.5 h-3.5 mr-1.5" />
                    )}
                    Connect Printer
                  </Button>
                ) : (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={handleUSBThermalPrint}
                      disabled={isThermalPrinting}
                      className="text-purple-600 border-purple-200 hover:bg-purple-50"
                    >
                      {isThermalPrinting ? (
                        <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                      ) : (
                        <Printer className="w-3.5 h-3.5 mr-1.5" />
                      )}
                      Generate Thermal Bill
                    </Button>

                    <Button
                      size="sm"
                      variant="outline"
                      onClick={handleGenerateKOT}
                      disabled={isKOTPrinting}
                      className="text-orange-600 border-orange-200 hover:bg-orange-50"
                    >
                      {isKOTPrinting ? (
                        <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                      ) : (
                        <ChefHat className="w-3.5 h-3.5 mr-1.5" />
                      )}
                      Generate KOT
                    </Button>

                    <Button
                      size="sm"
                      variant="outline"
                      onClick={handleChangePrinter}
                      disabled={isPrinterConnecting}
                      className="text-emerald-600 border-emerald-200 hover:bg-emerald-50"
                    >
                      {isPrinterConnecting ? (
                        <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                      ) : (
                        <Printer className="w-3.5 h-3.5 mr-1.5" />
                      )}
                      Change Printer
                    </Button>
                  </>
                ))}
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-auto bg-slate-100 p-4 md:p-6">
            <div className="mx-auto h-full max-w-[850px] bg-white shadow-md rounded-md overflow-hidden">
              <iframe
                ref={iframeRef}
                title="invoice-preview"
                srcDoc={previewHtml}
                className="w-full h-full border-0 bg-white"
              />
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={thermalPreviewOpen} onOpenChange={setThermalPreviewOpen}>
        <DialogContent className="max-w-md w-full h-[92vh] p-0 flex flex-col overflow-hidden gap-0">
          <DialogHeader className="px-4 py-3 border-b shrink-0 flex-row items-center justify-between space-y-0">
            <DialogTitle className="text-base font-semibold text-slate-800">
              Thermal Preview
            </DialogTitle>
          </DialogHeader>

          <div className="flex-1 overflow-auto bg-slate-200 p-4 flex justify-center">
            <div
              className="bg-white shadow-md rounded-sm"
              style={{
                width: `${resolveDotWidth(THERMAL_PAPER_WIDTH_MM)}px`,
                maxWidth: "100%",
              }}
            >
              <iframe
                ref={thermalPreviewIframeRef}
                title="thermal-preview"
                srcDoc={thermalPreviewHtml}
                onLoad={handleThermalPreviewIframeLoad}
                className="w-full border-0 bg-white block"
                style={{ minHeight: "400px" }}
              />
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={kotPreviewOpen} onOpenChange={setKotPreviewOpen}>
        <DialogContent className="max-w-md w-full h-[92vh] p-0 flex flex-col overflow-hidden gap-0">
          <DialogHeader className="px-4 py-3 border-b shrink-0 flex-row items-center justify-between space-y-0">
            <DialogTitle className="text-base font-semibold text-slate-800">
              KOT Preview
            </DialogTitle>
          </DialogHeader>

          <div className="flex-1 overflow-auto bg-slate-200 p-4 flex justify-center">
            <div
              className="bg-white shadow-md rounded-sm"
              style={{
                width: `${resolveDotWidth(THERMAL_PAPER_WIDTH_MM)}px`,
                maxWidth: "100%",
              }}
            >
              <iframe
                ref={kotPreviewIframeRef}
                title="kot-preview"
                srcDoc={kotPreviewHtml}
                onLoad={handleKOTPreviewIframeLoad}
                className="w-full border-0 bg-white block"
                style={{ minHeight: "400px" }}
              />
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <ChallanDialog
        open={challanOpen}
        onClose={() => setChallanOpen(false)}
        invoiceId={activePreviewId}
      />

      <EwayBillDialog
        open={ewayOpen}
        onClose={() => setEwayOpen(false)}
        invoiceId={activePreviewId}
        onChanged={handleEwayChanged}
      />

      <AlertDialog open={showCancelConfirm} onOpenChange={setShowCancelConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel Invoice?</AlertDialogTitle>
            <AlertDialogDescription>
              Invoice #{activePreviewNumber} will be marked as cancelled. This
              action can affect reports and cannot be easily undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isCancelling}>
              Keep Invoice
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmCancelInvoice}
              disabled={isCancelling}
              className="bg-red-600 hover:bg-red-700"
            >
              {isCancelling ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : null}
              Yes, Cancel Invoice
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
