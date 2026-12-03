import { generateReferenceInvoiceHTML } from './referenceInvoiceTemplate';

// Use the app's complete invoice for web preview, printing and PDF export.
export const generateInvoiceHTML = (args) => {
  const pageFormat = (args.pageFormat || args.storedata?.settings?.printMode) === 'a5' ? 'a5' : 'a4';
  return generateReferenceInvoiceHTML({ ...args, pageFormat });
};
