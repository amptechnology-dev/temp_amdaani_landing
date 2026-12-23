"use client";

import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  CheckCircle2,
  FileText,
  Loader2,
  MessageCircle,
  Pencil,
  Printer,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { generateQuotationHTML } from "../../utils/quotationTemplate";
import { generateInvoicePdfBlob } from "../../utils/invoicePdf";

// PDF-e logo/signature jate ashe, tai image gulo base64 kora hocche
const inlineImages = (doc) =>
  Promise.all(
    Array.from(doc.querySelectorAll("img")).map(async (img) => {
      const src = img.getAttribute("src");
      if (!src || src.startsWith("data:")) return;
      try {
        const res = await fetch(
          `/api/image-proxy?url=${encodeURIComponent(src)}`,
        );
        if (!res.ok) return;
        const blob = await res.blob();
        img.src = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result);
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
        await img.decode();
      } catch (err) {
        console.warn("Image inline failed:", src, err);
      }
    }),
  );

export default function QuotationPreviewDialog({
  quotation,
  store,
  busy,
  onClose,
  onEdit,
  onApprove,
  onCreateInvoice,
  onCreateProforma,
  onBillProforma,
}) {
  const docName = quotation?.proformaNumber ? "Proforma Invoice" : "Quotation";
  const docNumber = quotation?.proformaNumber || quotation?.quotationNumber;
  const [pageFormat, setPageFormat] = useState("a4");
  const [sending, setSending] = useState(false);
  const iframeRef = useRef(null);

  const html = useMemo(
    () =>
      quotation ? generateQuotationHTML(quotation, store, pageFormat) : "",
    [quotation, store, pageFormat],
  );

  const handlePrint = () => {
    const win = iframeRef.current?.contentWindow;
    win?.focus();
    win?.print();
  };

  const handleWhatsAppShare = async () => {
    const digits = String(quotation.customerMobile || "").replace(/\D/g, "");
    if (!digits)
      return toast.error("Ei quotation-e customer-er phone number nei");

    try {
      setSending(true);
      const idoc = iframeRef.current?.contentDocument;
      await inlineImages(idoc);
      const blob = await generateInvoicePdfBlob({ idoc, pageFormat });
      const filename = `${docName.replace(" ", "-")}-${docNumber}.pdf`;
      const message = `Hello ${quotation.customerName || "Customer"},\nHere is your ${docName} #${docNumber}.\nTotal Amount: ₹${quotation.grandTotal ?? 0}`;
      const file = new File([blob], filename, { type: "application/pdf" });
      const isMobile = /Android|iPhone|iPad|iPod|Mobile|webOS/i.test(
        navigator.userAgent,
      );

      if (isMobile && navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: filename,
          text: message,
        });
        return;
      }

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.click();
      URL.revokeObjectURL(url);

      const waNumber = digits.length === 10 ? `91${digits}` : digits;
      window.open(
        `https://wa.me/${waNumber}?text=${encodeURIComponent(message)}`,
        "_blank",
      );
      toast.success("PDF download holo, WhatsApp-e attach kore pathao");
    } catch (err) {
      if (err?.name !== "AbortError") {
        console.error("WhatsApp share error:", err);
        toast.error("WhatsApp-e pathano failed");
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog
      open={Boolean(quotation)}
      onOpenChange={(open) => !open && onClose()}
    >
      <DialogContent className="max-w-5xl w-full h-[92vh] p-0 flex flex-col overflow-hidden gap-0">
        <DialogHeader className="px-5 py-3 border-b shrink-0 space-y-2.5">
          <div className="flex items-center gap-3 flex-wrap pr-8">
            <DialogTitle className="text-base md:text-lg font-semibold text-slate-800">
              {docName} #{docNumber}
            </DialogTitle>
            <div className="flex gap-1 bg-slate-100 rounded-lg p-1 border ml-auto">
              {["a4", "a5"].map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setPageFormat(f)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold uppercase ${
                    pageFormat === f
                      ? "bg-white text-blue-600 shadow-sm"
                      : "text-slate-500"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div className="flex gap-2 flex-wrap">
            <Button
              size="sm"
              variant="outline"
              onClick={handleWhatsAppShare}
              disabled={sending}
              className="text-green-600 border-green-200 hover:bg-green-50"
            >
              {sending ? (
                <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
              ) : (
                <MessageCircle className="w-3.5 h-3.5 mr-1.5" />
              )}
              WhatsApp
            </Button>
            <Button size="sm" variant="outline" onClick={handlePrint}>
              <Printer className="w-3.5 h-3.5 mr-1.5" /> Print
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={["proforma", "invoiced"].includes(quotation?.status)}
              onClick={() => onEdit(quotation._id)}
            >
              <Pencil className="w-3.5 h-3.5 mr-1.5" /> Edit
            </Button>
            {quotation?.status === "pending" && (
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => onApprove(quotation._id)}
              >
                <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" /> Approve
              </Button>
            )}
            {quotation?.status === "approved" && (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => onCreateProforma(quotation._id)}
                >
                  <FileText className="w-3.5 h-3.5 mr-1.5" /> Proforma Invoice
                </Button>
                <Button
                  size="sm"
                  onClick={() => onCreateInvoice(quotation._id)}
                >
                  <FileText className="w-3.5 h-3.5 mr-1.5" /> Create Invoice
                </Button>
              </>
            )}
            {quotation?.status === "proforma" && (
              <Button size="sm" onClick={() => onBillProforma(quotation)}>
                <FileText className="w-3.5 h-3.5 mr-1.5" /> Create Invoice
              </Button>
            )}
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-auto bg-slate-100 p-4 md:p-6">
          <div className="mx-auto h-full max-w-[850px] bg-white shadow-md rounded-md overflow-hidden">
            <iframe
              ref={iframeRef}
              title="quotation-preview"
              srcDoc={html}
              className="w-full h-full border-0 bg-white"
            />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
