"use client";

import { FileText, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { generateProformaHTML } from "../../utils/proformaTemplate";
import DocumentPreviewDialog from "./DocumentPreviewDialog";

export default function ProformaPreviewDialog({ proforma: p, store, onClose, onEdit, onCreateInvoice }) {
  return (
    <DocumentPreviewDialog
      doc={p}
      store={store}
      generate={generateProformaHTML}
      docName="Proforma Invoice"
      docNumber={p?.proformaNumber}
      onClose={onClose}
    >
      {p?.status === "open" && (
        <>
          <Button size="sm" variant="outline" onClick={() => onEdit(p._id)}>
            <Pencil className="w-3.5 h-3.5 mr-1.5" /> Edit
          </Button>
          <Button size="sm" onClick={() => onCreateInvoice(p._id)}>
            <FileText className="w-3.5 h-3.5 mr-1.5" /> Create Invoice
          </Button>
        </>
      )}
    </DocumentPreviewDialog>
  );
}