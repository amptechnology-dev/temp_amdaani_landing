"use client";

import { CheckCircle2, FileText, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { generateQuotationHTML } from "../../utils/quotationTemplate";
import DocumentPreviewDialog from "./DocumentPreviewDialog";

export default function QuotationPreviewDialog({
  quotation,
  store,
  busy,
  onClose,
  onEdit,
  onApprove,
  onCreateInvoice,
  onCreateProforma,
  hasProforma,
}) {
  return (
    <DocumentPreviewDialog
      doc={quotation}
      store={store}
      generate={generateQuotationHTML}
      docName="Quotation"
      docNumber={quotation?.quotationNumber}
      onClose={onClose}
    >
      <Button
        size="sm"
        variant="outline"
        disabled={quotation?.status === "invoiced"}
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
          className="text-green-700 border-green-200 hover:bg-green-50"
        >
          <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" /> Approve
        </Button>
      )}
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
          {!hasProforma && (
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => onCreateProforma(quotation._id)}
            >
              <FileText className="w-3.5 h-3.5 mr-1.5" /> Proforma Invoice
            </Button>
          )}
          <Button size="sm" onClick={() => onCreateInvoice(quotation._id)}>
            <FileText className="w-3.5 h-3.5 mr-1.5" /> Create Invoice
          </Button>
        </>
      )}
    </DocumentPreviewDialog>
  );
}
