"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import { toast } from "sonner";
import { format } from "date-fns";
import { useAuth } from "../../context/AuthContext";
import api from "../../utils/api";
import { generatePurchaseHTML } from "../../utils/purchaseTemplate";
import { toDateInput, normalizeDate, isValidBatchNo } from "../../utils/batch";

import PurchaseListPage from "./PurchaseListPage";
import NewPurchaseFormPage from "./NewPurchaseFormPage";
import AddPurchaseItemsPage from "./AddPurchaseItemsPage";

const toNum = (v) =>
  v === "" || v === null || v === undefined ? null : Number(v);

function determineGstType(storeGst, vendorGst, storeState, vendorState) {
  const extractStateCode = (gst) => gst?.substring(0, 2);
  let isIgst = false;
  if (storeGst && vendorGst) {
    const a = extractStateCode(storeGst);
    const b = extractStateCode(vendorGst);
    if (a && b && a !== b) isIgst = true;
  } else if (storeState && vendorState) {
    if (storeState.trim().toLowerCase() !== vendorState.trim().toLowerCase())
      isIgst = true;
  }
  return isIgst;
}

export default function PurchaseFlow() {
  const { isMrpEnabled, canCreatePurchases, canEditPurchases, storeSettings } =
    useAuth();
  const isBarcodeEnabled = Boolean(storeSettings?.batchTracking);
  const isBatchEnabled =
    isBarcodeEnabled || Boolean(storeSettings?.batchNumberTracking);
  const [step, setStep] = useState("list");
  const [purchaseRefreshKey, setPurchaseRefreshKey] = useState(0);

  const [purchaseNumber, setPurchaseNumber] = useState("");
  const [purchaseDate, setPurchaseDate] = useState(
    format(new Date(), "yyyy-MM-dd"),
  );
  const [isGstInvoice, setIsGstInvoice] = useState(true);

  const [allProducts, setAllProducts] = useState([]);
  const [selectedVendor, setSelectedVendor] = useState(null);
  const [cartItems, setCartItems] = useState([]);

  const [discount, setDiscount] = useState({ type: "flat", value: 0 });
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [paymentNote, setPaymentNote] = useState("");
  const [remarks, setRemarks] = useState("");
  const [paidAmount, setPaidAmount] = useState(0);
  const hasUserEditedPaid = useRef(false);

  const [isEditMode, setIsEditMode] = useState(false);
  const [existingPurchaseId, setExistingPurchaseId] = useState(null);
  const [isFormLoading, setIsFormLoading] = useState(false);

  const [vendors, setVendors] = useState([]);
  const [storedata, setStoredata] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isIgst = useMemo(
    () =>
      determineGstType(
        storedata?.gstNumber,
        selectedVendor?.gstNumber,
        storedata?.address?.state,
        selectedVendor?.state,
      ),
    [storedata, selectedVendor],
  );

  const invoiceCalculations = useMemo(() => {
    let subtotal = 0;
    let totalTax = 0;
    const gstBreakdown = {};

    const computedItems = (cartItems || []).map((item) => {
      const qty = Number(item.qty ?? 0);
      const rawCostPrice = Number(item.costPrice ?? 0);
      const discountType = item.purchaseDiscountType || "amount";
      const rawDiscountInput = Number(item.purchaseDiscount ?? 0);
      const purchaseDiscount =
        discountType === "percentage"
          ? (rawCostPrice * rawDiscountInput) / 100
          : rawDiscountInput;
      const netRate = Math.max(0, rawCostPrice - purchaseDiscount);
      const gstRate = Number(item.gstRate ?? 0);
      const isPurchaseTaxInclusive = Boolean(item.isPurchaseTaxInclusive);

      let baseRate = 0,
        taxableValue = 0,
        gstAmount = 0,
        totalAmount = 0;

      if (isPurchaseTaxInclusive) {
        baseRate = gstRate > 0 ? netRate / (1 + gstRate / 100) : netRate;
        taxableValue = baseRate * qty;
        gstAmount = taxableValue * (gstRate / 100);
        totalAmount = netRate * qty;
      } else {
        baseRate = netRate;
        taxableValue = netRate * qty;
        gstAmount = taxableValue * (gstRate / 100);
        totalAmount = taxableValue + gstAmount;
      }

      subtotal += taxableValue;
      totalTax += gstAmount;

      if (isGstInvoice && gstRate > 0) {
        const cgstAmount = isIgst ? 0 : gstAmount / 2;
        const sgstAmount = isIgst ? 0 : gstAmount / 2;
        const igstAmount = isIgst ? gstAmount : 0;

        if (!gstBreakdown[gstRate]) {
          gstBreakdown[gstRate] = {
            taxableAmount: 0,
            cgstAmount: 0,
            sgstAmount: 0,
            igstAmount: 0,
            totalGst: 0,
          };
        }
        gstBreakdown[gstRate].taxableAmount += taxableValue;
        gstBreakdown[gstRate].cgstAmount += cgstAmount;
        gstBreakdown[gstRate].sgstAmount += sgstAmount;
        gstBreakdown[gstRate].igstAmount += igstAmount;
        gstBreakdown[gstRate].totalGst += gstAmount;
      }

      return {
        ...item,
        costPrice: rawCostPrice,
        purchaseDiscount: rawDiscountInput,
        purchaseDiscountType: discountType,
        gstRate,
        isPurchaseTaxInclusive,
        baseRate,
        taxableValue,
        gstAmount,
        qty,
        total: Number(totalAmount.toFixed(4)),
        previousQty: item.previousQty ?? qty,
      };
    });

    const grandTotalRaw = subtotal + totalTax;
    let invoiceDiscountTotal = 0;
    if (discount?.type === "percent") {
      invoiceDiscountTotal =
        grandTotalRaw * (Number(discount?.value || 0) / 100);
    } else {
      invoiceDiscountTotal = Number(discount?.value || 0);
    }

    const netTotal = grandTotalRaw - invoiceDiscountTotal;
    const roundedTotal = Math.round(netTotal);
    const roundOff = Number((roundedTotal - netTotal).toFixed(2));
    const totalQuantity = computedItems.reduce(
      (sum, it) => sum + (it.qty || 0),
      0,
    );

    return {
      subtotal,
      totalTax,
      netTotal,
      roundedTotal,
      roundOff,
      grandTotal: grandTotalRaw,
      grandTotalRaw,
      discountTotal: Number(invoiceDiscountTotal.toFixed(2)),
      totalQuantity,
      itemCount: computedItems.length,
      gstBreakdown: isGstInvoice ? gstBreakdown : {},
      computedItems,
    };
  }, [cartItems, isGstInvoice, discount, isIgst]);

  const payment = useMemo(() => {
    const grandTotal = Number(
      invoiceCalculations?.roundedTotal ?? invoiceCalculations?.netTotal ?? 0,
    );
    const paid = Math.max(0, Number.isFinite(paidAmount) ? paidAmount : 0);
    const normPaid = Math.min(paid, grandTotal);
    const due = Math.max(0, grandTotal - normPaid);
    let status = "unpaid";
    if (normPaid === 0 && grandTotal > 0) status = "unpaid";
    else if (due === 0 && grandTotal > 0) status = "paid";
    else if (normPaid > 0 && normPaid < grandTotal) status = "partial";
    return { grandTotal, paid: normPaid, due, status };
  }, [
    invoiceCalculations?.netTotal,
    invoiceCalculations?.roundedTotal,
    paidAmount,
  ]);

  useEffect(() => {
    if (!hasUserEditedPaid.current) {
      const gt = Number(
        invoiceCalculations?.roundedTotal ?? invoiceCalculations?.netTotal ?? 0,
      );
      setPaidAmount(gt);
    }
  }, [invoiceCalculations.netTotal, invoiceCalculations.roundedTotal]);

  const formValues = useMemo(() => {
    if (!selectedVendor) return {};
    return {
      vendorNumber: selectedVendor.mobile || "",
      vendorName: selectedVendor.name || "",
      address: selectedVendor.address || "",
      state: selectedVendor.state || "",
      postalCode: selectedVendor.postalCode || "",
      gstNumber: selectedVendor.gstNumber || "",
    };
  }, [selectedVendor]);

  // -------------------------------
  // API
  // -------------------------------
  const fetchStoreData = async () => {
    try {
      const res = await api.get("/store");
      const data = res?.data || {};
      setStoredata(data);
      return data;
    } catch {
      setStoredata({});
      return {};
    }
  };

  const fetchNextPurchaseNumber = async () => {
    try {
      const res = await api.get("/purchase/last");
      const last = res?.data?.invoiceNumber?.split("-").pop() || 0;
      setPurchaseNumber(
        `PUR-${format(new Date(), "yy")}-${String(+last + 1).padStart(4, "0")}`,
      );
    } catch {
      setPurchaseNumber(`PUR-${format(new Date(), "yy")}-0001`);
    }
  };

  const fetchVendors = async () => {
    try {
      const res = await api.get("/vendor?limit=500");
      setVendors(res?.data?.docs || []);
    } catch {
      toast.error("Failed to load vendors");
    }
  };

  const fetchAllProducts = async () => {
    try {
      const res = await api.get("/product?page=1&limit=1000");
      setAllProducts(res?.data?.docs || []);
    } catch {
      toast.error("Failed to load products");
    }
  };

  useEffect(() => {
    fetchVendors();
    fetchAllProducts();
  }, []);

  useEffect(() => {
    return;
    setCartItems((prev) =>
      prev.map((item) => {
        if (allProducts.some((p) => p._id === item.product)) return item;
        const matchedProduct = allProducts.find(
          (p) =>
            p.name?.toLowerCase().trim() === item.name?.toLowerCase().trim() &&
            (p.hsn || "") === (item.hsn || ""),
        );
        return matchedProduct ? { ...item, product: matchedProduct._id } : item;
      }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allProducts, isEditMode]);

  const resetFormState = async () => {
    setSelectedVendor(null);
    setCartItems([]);
    setPaidAmount(0);
    setRemarks("");
    setPaymentMethod("cash");
    setPaymentNote("");
    setDiscount({ type: "flat", value: 0 });
    hasUserEditedPaid.current = false;
    setIsEditMode(false);
    setExistingPurchaseId(null);
    setPurchaseDate(format(new Date(), "yyyy-MM-dd"));
    const store = await fetchStoreData();
    setPurchaseNumber("");
    await fetchAllProducts();
    return store;
  };

  const handleStartNewPurchase = async () => {
    if (!canCreatePurchases) return;
    setIsFormLoading(true);
    await resetFormState();
    setIsFormLoading(false);
    setStep("form");
  };

  const handleEditPurchase = async (purchaseId) => {
    setIsFormLoading(true);
    setStep("form");
    try {
      await fetchStoreData();
      await fetchAllProducts();
      const res = await api.get(`/purchase/id/${purchaseId}`);
      const full = res?.data;
      if (!full) {
        toast.error("Purchase not found");
        setStep("list");
        return;
      }

      if (full.isEditLocked) {
        toast.error(
          `Edit not allowed: ₹${full.dueCollectedAmount} due payment has already been made on this purchase. Cancel the due payment(s) first.`,
        );
        setStep("list");
        return;
      }

      const normalizedItems = (full.items || []).map((item, idx) => {
        const originalQty = Number(item.quantity ?? item.qty ?? 0);
        return {
          _id: item._id ? String(item._id) : `${item.product}-${idx}`, // unique per LINE
          product: item.product || null,
          name: item.name,
          costPrice: Number(item.costPrice ?? item.rate ?? 0),
          purchaseDiscount: Number(item.purchaseDiscount ?? 0),
          purchaseDiscountType: item.purchaseDiscountType || "amount",
          gstRate: Number(item.gstRate ?? 0),
          isPurchaseTaxInclusive: item.isPurchaseTaxInclusive ?? false,
          hsn: item.hsn ?? "",
          unit: item.unit ?? "pcs",
          mrp: Number(item.mrp ?? 0),
          qty: originalQty,
          previousQty: originalQty,
          // ✅ batch fields
          batchNo: item.batchNo || "",
          originalProduct: item.product ? String(item.product) : null,
          originalBatchNo: item.batchNo || "",
          originalMfgDate: toDateInput(item.mfgDate),
          originalExpiryDate: toDateInput(item.expiryDate),
          originalMrp: Number(item.mrp ?? 0),
          mfgDate: toDateInput(item.mfgDate),
          expiryDate: toDateInput(item.expiryDate),
          barcode: item.barcode || "",
          barcodeAsBatch: Boolean(item.barcodeAsBatch),
          saleSellingPrice: item.saleSellingPrice ?? null,
          saleGstRate: item.saleGstRate ?? null,
          saleIsTaxInclusive: item.saleIsTaxInclusive ?? null,
          saleDiscountType: item.saleDiscountType ?? null,
          saleDiscountValue: item.saleDiscountValue ?? null,
        };
      });

      setCartItems(normalizedItems);
      setExistingPurchaseId(full._id);
      setPurchaseNumber(full.invoiceNumber);
      setPurchaseDate(
        full.date
          ? format(new Date(full.date), "yyyy-MM-dd")
          : format(new Date(), "yyyy-MM-dd"),
      );
      setIsGstInvoice(!!full.vendorGstNumber);
      setSelectedVendor({
        name: full.vendorName,
        mobile: full.vendorMobile,
        address: full.vendorAddress,
        gstNumber: full.vendorGstNumber || "",
        state: full.vendorState || "",
        postalCode: full.vendorPostalCode || "",
      });
      setPaidAmount(Number(full.amountPaid ?? full.grandTotal ?? 0));
      hasUserEditedPaid.current = true;
      setRemarks(full.remarks || "");
      setPaymentMethod(full.paymentMethod || "cash");
      setPaymentNote(full.paymentNote || "");
      setIsEditMode(true);
    } catch {
      toast.error("Failed to load purchase for editing");
      setStep("list");
    } finally {
      setIsFormLoading(false);
    }
  };

  const handleBackToList = () => setStep("list");

  const productValues = (product) => {
    const type = product.purchaseDiscountType || "amount";
    return {
      product: String(product._id),
      name: product.name,
      type: product.type || "product",
      costPrice: Number(product.costPrice || 0),
      purchaseDiscount: Number(
        (type === "percentage"
          ? product.purchaseDiscountPercentage
          : product.purchaseDiscount) || 0,
      ),
      purchaseDiscountType: type,
      gstRate: Number(product.purchaseGstRate ?? product.gstRate ?? 0),
      isPurchaseTaxInclusive: Boolean(product.isPurchaseTaxInclusive),
      unit: product.unit || "Piece",
      hsn: product.hsn || "",
      mrp: Number(product.mrp || 0),
      barcode: product.barcodes?.[0] || "",
    };
  };

  const newLine = (values) => ({
    _id: `line-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    product: null,
    name: "",
    type: "product",
    category: "",
    unit: "Piece",
    hsn: "",
    costPrice: 0,
    purchaseDiscount: 0,
    purchaseDiscountType: "amount",
    gstRate: 0,
    isPurchaseTaxInclusive: false,
    mrp: 0,
    barcode: "",
    qty: 1,
    batchNo: "",
    mfgDate: "",
    expiryDate: "",
    ...values,
  });

  const addToCart = (product) => {
    setCartItems((prev) => {
      const same = prev.filter((p) => p.product === String(product._id));
      if (same.length) {
        const target = same[same.length - 1];
        return prev.map((p) =>
          p._id === target._id ? { ...p, qty: p.qty + 1 } : p,
        );
      }
      return [...prev, newLine(productValues(product))];
    });
    hasUserEditedPaid.current = false;
  };

  const addNewLine = (name, extra = {}) => {
    setCartItems((prev) => [...prev, newLine({ name, ...extra })]);
    hasUserEditedPaid.current = false;
  };

  const bindLineProduct = (lineId, product) => {
    setCartItems((prev) =>
      prev.map((line) => {
        if (line._id !== lineId) return line;
        if (line.product === String(product._id)) {
          return { ...line, name: product.name };
        }
        const v = productValues(product);
        // Edit mode correction keeps the prices saved on this purchase
        const next = line.originalProduct
          ? {
              product: v.product,
              name: v.name,
              type: v.type,
              unit: v.unit,
              hsn: v.hsn,
              barcode: v.barcode,
            }
          : v;
        return { ...line, ...next, isExistingBatch: false };
      }),
    );
    if (!isEditMode) hasUserEditedPaid.current = false;
  };

  const typeLineName = (lineId, name) => {
    setCartItems((prev) =>
      prev.map((line) =>
        line._id === lineId
          ? {
              ...line,
              name,
              product: null,
              barcode: line.product ? "" : line.barcode,
              isExistingBatch: false,
            }
          : line,
      ),
    );
  };

  const addToCartSmart = async (product) => {
    addToCart(product);
  };

  // ✅ NEW: same product, another batch → clone the line with blank batch fields
  const addBatchLine = (lineId) => {
    setCartItems((prev) => {
      const i = prev.findIndex((p) => p._id === lineId);
      if (i < 0) return prev;
      const src = prev[i];
      const clone = {
        ...src,
        _id: `${src.product}-${Date.now().toString(36)}`,
        qty: 1,
        previousQty: 0,
        batchNo: "",
        originalBatchNo: "",
        originalMfgDate: "",
        originalExpiryDate: "",
        originalMrp: undefined,
        isExistingBatch: false,
        barcodeAsBatch: false,
        mfgDate: "",
        expiryDate: "",
      };
      const next = [...prev];
      next.splice(i + 1, 0, clone);
      return next;
    });
    hasUserEditedPaid.current = false;
  };

  const handleUpdateItemField = (id, field, value) => {
    setCartItems((prev) =>
      prev.map((i) => (i._id === id ? { ...i, [field]: value } : i)),
    );
    if (field !== "mrp" && !isEditMode) hasUserEditedPaid.current = false;
  };

  const removeFromCart = (productId) => {
    setCartItems((prev) =>
      prev
        .map((p) => (p._id === productId ? { ...p, qty: p.qty - 1 } : p))
        .filter((p) => p.qty > 0),
    );
    hasUserEditedPaid.current = false;
  };

  const handleUpdateQuantity = (id, qty) => {
    if (qty < 1) {
      setCartItems((p) => p.filter((i) => i._id !== id));
      return;
    }
    setCartItems((p) => p.map((i) => (i._id === id ? { ...i, qty } : i)));
    hasUserEditedPaid.current = false;
  };

  const handleRemoveItem = (id) => {
    setCartItems((p) => p.filter((i) => i._id !== id));
    hasUserEditedPaid.current = false;
  };

  const handleClearCart = () => {
    setCartItems([]);
    hasUserEditedPaid.current = false;
  };

  // -------------------------------
  // Create / Update
  // -------------------------------
  const handleCreatePurchase = async () => {
    if (isEditMode ? !canEditPurchases : !canCreatePurchases) {
      toast.error("Permission denied");
      return null;
    }
    if (cartItems.length === 0) return null;
    if (!purchaseNumber || !purchaseNumber.trim()) {
      toast.error("Purchase number is required");
      return null;
    }

    for (const item of invoiceCalculations.computedItems) {
      const label = item.name?.trim();
      let error = "";
      if (!label) error = "Product name is required";
      else if (!(Number(item.qty) > 0))
        error = `${label}: quantity is required`;
      else if (!item.product && !(Number(item.saleSellingPrice) > 0))
        error = `${label}: selling price is required for a new product`;
      else if (!item.product && isMrpEnabled && !(Number(item.mrp) > 0))
        error = `${label}: MRP is required`;
      if (error) {
        toast.error(error);
        return null;
      }
    }

    if (isBatchEnabled) {
      const today = format(new Date(), "yyyy-MM-dd");
      for (const it of invoiceCalculations.computedItems) {
        const type =
          it.type || allProducts.find((p) => p._id === it.product)?.type;
        if (type === "service") continue;

        const mfg = normalizeDate(it.mfgDate);
        const exp = normalizeDate(it.expiryDate);
        const bn = (it.batchNo || "").trim();
        if (bn && !isValidBatchNo(bn)) {
          toast.error(
            `${it.name}: batch number must contain at least one letter or digit`,
          );
          return null;
        }
        if (mfg && exp && exp < mfg) {
          toast.error(
            `${it.name}: expiry date cannot be before manufacture date`,
          );
          return null;
        }
        if (!isEditMode && exp && exp < today) {
          toast.error(`${it.name}: expiry date is already in the past`);
          return null;
        }
      }
    }

    setIsSubmitting(true);
    try {
      const paymentStatus =
        payment.paid === 0 && payment.grandTotal > 0
          ? "unpaid"
          : payment.due === 0 && payment.grandTotal > 0
            ? "paid"
            : "partial";

      // ✅ vendor na thakle "Walk-in Vendor" fallback
      const vendor = selectedVendor || { name: "Walk-in Vendor", mobile: "" };

      const purchaseData = {
        invoiceNumber: purchaseNumber.trim(),
        vendor: isEditMode ? undefined : vendor._id || null,
        vendorName: vendor.name,
        vendorMobile: vendor.mobile,
        vendorAddress: vendor.address || "",
        vendorGstNumber: vendor.gstNumber || "",
        vendorState: vendor.state || "",
        vendorPostalCode: vendor.postalCode || "",
        date: purchaseDate,
        isIgst,
        items: invoiceCalculations.computedItems.map((item) => {
          const rawCostPrice = Number(item.costPrice ?? 0);
          const discountType = item.purchaseDiscountType || "amount";
          const rawDiscountInput = Number(item.purchaseDiscount ?? 0);
          const actualDiscountAmount =
            discountType === "percentage"
              ? (rawCostPrice * rawDiscountInput) / 100
              : rawDiscountInput;

          return {
            product: item.product || null,
            name: item.name.trim(),
            itemType: item.type || "product",
            category: item.category || null,
            ...(item.originalProduct && item.product !== item.originalProduct
              ? { replacedProductId: item.originalProduct }
              : {}),
            hsn: item.hsn || "",
            unit: item.unit || "PCS",
            mrp: Number(item.mrp) || 0,
            costPrice: item.costPrice,
            rate: item.costPrice,
            purchaseDiscount: Number(actualDiscountAmount.toFixed(2)),
            purchaseDiscountType: discountType,
            gstRate: item.gstRate,
            isPurchaseTaxInclusive: !!item.isPurchaseTaxInclusive,
            quantity: item.qty,
            previousQuantity: Number(item.previousQty ?? item.qty ?? 0),
            baseRate: Number(item.baseRate.toFixed(2)),
            taxableValue: Number(item.taxableValue.toFixed(2)),
            gstAmount: Number(item.gstAmount.toFixed(2)),
            total: Number(item.total.toFixed(2)),
            batchNo: (item.batchNo || "").trim(),
            ...(isEditMode &&
            !item.isExistingBatch &&
            item.product === item.originalProduct &&
            item.originalBatchNo &&
            (item.batchNo || "").trim() &&
            item.batchNo.trim() !== item.originalBatchNo
              ? { renameFromBatchNo: item.originalBatchNo }
              : {}),
            mfgDate: normalizeDate(item.mfgDate),
            expiryDate: normalizeDate(item.expiryDate),
            barcode: (item.barcode || "").trim(),
            ...((isBatchEnabled && !item.isExistingBatch) || !item.product
              ? {
                  saleSellingPrice: toNum(item.saleSellingPrice),
                  saleGstRate: toNum(item.saleGstRate),
                  saleIsTaxInclusive: item.saleIsTaxInclusive ?? null,
                  saleDiscountType: item.saleDiscountType || "amount",
                  saleDiscountValue: toNum(item.saleDiscountValue),
                }
              : {}),
          };
        }),
        subTotal: Number(invoiceCalculations.subtotal.toFixed(2)),
        gstTotal: Number(invoiceCalculations.totalTax.toFixed(2)),
        discountTotal: invoiceCalculations.discountTotal,
        roundOff: invoiceCalculations.roundOff,
        grandTotal: Number(invoiceCalculations.roundedTotal.toFixed(2)),
        amountPaid: Number(payment.paid.toFixed(2)),
        amountDue: Number(payment.due.toFixed(2)),
        paymentStatus,
        paymentMethod,
        paymentNote: paymentNote || "",
        remarks: remarks || "",
      };

      const res = isEditMode
        ? await api.put(`/purchase/id/${existingPurchaseId}`, purchaseData)
        : await api.post("/purchase", purchaseData);

      const html = generatePurchaseHTML({
        preview: false,
        createdInvoice: true,
        invoiceData: res.data,
        formValues,
        cartItems: invoiceCalculations.computedItems.map((it, i) => ({
          ...it,
          mrp: Number(it.mrp) || 0,
          batchNo: res.data?.items?.[i]?.batchNo || it.batchNo,
        })),
        invoiceCalculations,
        invoiceNumber: purchaseNumber,
        storedata,
        pageFormat: storedata?.settings?.printMode === "a5" ? "a5" : "a4",
        invoiceDate: new Date(purchaseDate),
        // ✅ list preview-er same rule (vendor GSTIN ba kono GST amount thakle)
        isGstInvoice:
          Boolean(vendor.gstNumber) ||
          Number(invoiceCalculations.totalTax || 0) > 0,
        isMrpEnabled,
        payment: {
          paid: payment.paid,
          due: payment.due,
          status: paymentStatus,
        },
      });

      toast.success(isEditMode ? "Purchase updated!" : "Purchase created!");
      setPurchaseRefreshKey((k) => k + 1);

      // ⚠️ resetFormState() + setStep("list") ekhon r ekhane call hocche na.
      // Modal close howar por handlePurchaseModalClose e giye reset hobe.

      return html;
    } catch (error) {
      toast.error(
        error?.response?.data?.message ||
          error?.message ||
          "Purchase creation failed",
      );
      return null;
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePurchaseModalClose = async () => {
    await resetFormState();
    setStep("list");
  };

  // -------------------------------
  // Render — step switch
  // -------------------------------
  if (step === "list") {
    return (
      <PurchaseListPage
        refreshKey={purchaseRefreshKey}
        onCreateNew={handleStartNewPurchase}
        onEditPurchase={handleEditPurchase}
      />
    );
  }

  if (step === "items") {
    return (
      <AddPurchaseItemsPage
        products={allProducts}
        cartItems={cartItems}
        onAdd={addToCart}
        onRemove={removeFromCart}
        onCancel={() => setStep("form")}
        onConfirm={() => setStep("form")}
      />
    );
  }

  return (
    <NewPurchaseFormPage
      isLoading={isFormLoading}
      isEditMode={isEditMode}
      purchaseNumber={purchaseNumber}
      setPurchaseNumber={setPurchaseNumber}
      purchaseDate={purchaseDate}
      setPurchaseDate={setPurchaseDate}
      vendors={vendors}
      selectedVendor={selectedVendor}
      setSelectedVendor={setSelectedVendor}
      cartItems={invoiceCalculations.computedItems}
      products={allProducts}
      addToCart={addToCartSmart}
      addNewLine={addNewLine}
      bindLineProduct={bindLineProduct}
      typeLineName={typeLineName}
      setAllProducts={setAllProducts}
      onBack={handleBackToList}
      onPurchaseModalClose={handlePurchaseModalClose}
      invoiceCalculations={invoiceCalculations}
      paymentMethod={paymentMethod}
      setPaymentMethod={setPaymentMethod}
      paymentNote={paymentNote}
      setPaymentNote={setPaymentNote}
      paidAmount={paidAmount}
      setPaidAmount={(val) => {
        hasUserEditedPaid.current = true;
        setPaidAmount(val);
      }}
      payment={payment}
      handleCreatePurchase={handleCreatePurchase}
      isSubmitting={isSubmitting}
      formValues={formValues}
      storedata={storedata}
      isGstInvoice={isGstInvoice}
      isMrpEnabled={isMrpEnabled}
      handleUpdateQuantity={handleUpdateQuantity}
      handleUpdateItemField={handleUpdateItemField}
      handleRemoveItem={handleRemoveItem}
      handleClearCart={handleClearCart}
      onRefreshProducts={fetchAllProducts}
      discount={discount}
      setDiscount={setDiscount}
      remarks={remarks}
      setRemarks={setRemarks}
      isBatchEnabled={isBatchEnabled}
      isBarcodeEnabled={isBarcodeEnabled}
      onAddBatchLine={addBatchLine}
    />
  );
}
