import { format } from "date-fns";
import numberToWords from "number-to-words";
import { invoiceSignatureScript } from "./invoiceSignature";

const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const money = (v) =>
  n(v).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const rupee = (v) => `₹${money(v)}`;
const totalMoney = (v) =>
  n(v) < 0 ? `(-) ${rupee(Math.abs(n(v)))}` : rupee(v);
const fmtDate = (v) => {
  if (!v) return "-";
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? "-" : format(d, "dd-MMM-yyyy");
};
const plain = (v) =>
  String(v || "")
    .replace(/<\/(?:p|div|li)>|<br\s*\/?\s*>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .trim();
const splitAddress = (value) => {
  const words = String(value || "").split(/\s+/);
  let left = "";
  while (words.length > 1 && left.length < String(value || "").length / 2)
    left += (left ? " " : "") + words.shift();
  return esc(left) + (words.length ? "<br>" + esc(words.join(" ")) : "");
};

export const generateQuotationHTML = (q = {}, store = {}, pageFormat = "a4") => {
  const isA4 = pageFormat === "a4";
  const paperHeight = isA4 ? 297 : 148;

  // ── items & calculations (same logic as before) ──
  const items = (q.items || []).map((i) => {
    const qty = n(i.quantity);
    const rate = n(i.gstRate);
    const net = n(i.sellingPrice) * qty;
    const taxable = i.isTaxInclusive ? net / (1 + rate / 100) : net;
    const gst = i.isTaxInclusive ? net - taxable : (net * rate) / 100;
    return {
      ...i,
      qty,
      rate,
      gst,
      taxable,
      base: qty ? taxable / qty : 0,
      total: taxable + gst,
    };
  });

  const sum = items.reduce((s, i) => s + i.total, 0);
  const totalGst = items.reduce((s, i) => s + i.gst, 0);
  const grandTotal = q.grandTotal != null ? n(q.grandTotal) : Math.round(sum);
  const roundOff = grandTotal - sum;
  const words =
    numberToWords
      .toWords(Math.max(0, Math.round(grandTotal)))
      .replace(/\b\w/g, (c) => c.toUpperCase()) + " Rupees Only";

  // GST rate wise summary
  const taxMap = {};
  items.forEach((i) => {
    const k = String(i.rate);
    taxMap[k] = taxMap[k] || { taxable: 0, gst: 0 };
    taxMap[k].taxable += i.taxable;
    taxMap[k].gst += i.gst;
  });
  const taxes = Object.entries(taxMap).sort((a, b) => n(a[0]) - n(b[0]));

  // ── store / party details ──
  const company = store.name || "";
  const a = store.address;
  const address =
    typeof a === "string"
      ? a
      : [a?.street, a?.city, a?.postalCode, a?.state].filter(Boolean).join(", ");
  const bank = store.bankDetails || {};
  const hasBank = Boolean(
    bank.bankName || bank.accountNo || bank.ifsc || bank.upiId,
  );
  const status = String(q.status || "pending").toUpperCase();
  const terms = plain(
    q.terms || store.settings?.quotationTerms || store.settings?.invoiceTerms,
  );
  const remarks = q.remarks || "";

  // ── watermark ──
  const wmText = String(store.settings?.watermarkText ?? "").trim();
  const wmOrientation = store.settings?.watermarkOrientation;
  const wmAngle =
    wmOrientation === "horizontal" ? 0 : wmOrientation === "vertical" ? -90 : -35;
  const wmImage = String(store.watermarkImageUrl || "").trim();
  const useImgWm = store.settings?.watermarkType === "image" && Boolean(wmImage);
  const wmWidth =
    wmOrientation === "vertical"
      ? paperHeight - 30
      : wmOrientation === "horizontal"
        ? 185
        : 210;
  const wmFontSize = Math.min(
    100,
    (wmWidth * 2.835) /
      Math.max(
        1,
        Array.from(wmText).reduce(
          (w, ch) =>
            w +
            (/\s/.test(ch)
              ? 0.32
              : /[MW@%]/.test(ch)
                ? 0.95
                : /[ilI.,'!]/.test(ch)
                  ? 0.32
                  : 0.68),
          0,
        ),
      ),
  );
  const watermark = useImgWm
    ? `<div class="bill-watermark" aria-hidden="true"><img class="bill-watermark-img" src="${esc(wmImage)}" alt="" onerror="this.style.display='none'"></div>`
    : wmText
      ? `<div class="bill-watermark" aria-hidden="true"><span>${esc(wmText)}</span></div>`
      : "";

  // ── pagination (mm based, same approach as invoice) ──
  const heightOf = (item) => {
    const l = Math.max(1, Math.ceil(String(item.name || "").length / 40));
    return isA4
      ? l === 1
        ? 4.2
        : 1.3 + l * 2.8
      : l === 1
        ? 3.5
        : 0.1 + l * 3.34;
  };
  const footerExtra =
    (store.signatureUrl ? (isA4 ? 3 : 4) : 0) +
    Math.max(0, Math.ceil(terms.length / 145) - 1) * 3.5 +
    Math.max(0, Math.ceil(String(remarks).length / 120) - 1) * 3.5;
  const summaryExtra = isA4
    ? Math.max(0, (totalGst > 0 ? taxes.length : 0) - 1) * 3.5
    : 0;
  const rowCapMm = isA4 ? 199.5 - footerExtra : 70 - footerExtra;
  const lastCapMm = isA4
    ? 171 - footerExtra - summaryExtra
    : 66 - footerExtra - summaryExtra;
  const totalRowMm = 5;

  const heightSum = (list) => list.reduce((s, e) => s + heightOf(e.item), 0);
  const pages = [];
  let rest = items.map((item, index) => ({ item, index }));
  while (rest.length) {
    const page = [];
    let used = 0;
    const limit = Math.min(40, rest.length);
    while (page.length < limit) {
      const h = heightOf(rest[page.length].item);
      if (page.length && used + h > rowCapMm - totalRowMm) break;
      page.push(rest[page.length]);
      used += h;
    }
    pages.push(page);
    rest = rest.slice(page.length);
  }
  if (!pages.length) pages.push([]);

  let itemsEndIndex = pages.length - 1;
  if (heightSum(pages[itemsEndIndex]) > lastCapMm - totalRowMm) {
    if (isA4) pages.push([]);
    else {
      const previous = pages[itemsEndIndex];
      const finalItem = previous[previous.length - 1];
      if (
        previous.length > 1 &&
        heightOf(finalItem.item) <= lastCapMm - totalRowMm
      ) {
        pages.push([previous.pop()]);
        itemsEndIndex += 1;
      } else {
        pages.push([]);
      }
    }
  }

  // ── table columns ──
  const columns = [
    ["Sl.", 5],
    ["Item Description", 31],
    ["HSN", 10],
    ["Qty", 6],
    ["Unit", 8],
    ["Price/Unit", 12],
    ["GST %", 7],
    ["GST Amt", 10],
    ["Amount (₹)", 11],
  ];
  const weight = columns.reduce((s, c) => s + c[1], 0);

  const row = ({ item, index }) => {
    const cells = [
      index + 1,
      esc(item.name),
      esc(item.hsn || item.hsnCode || "-"),
      item.qty,
      esc(item.unit || "Pcs"),
      money(item.base),
      `${item.rate}%`,
      money(item.gst),
      money(item.total),
    ];
    return `<tr>${cells
      .map((c, i) => `<td class="${i === 1 ? "description" : ""}">${c}</td>`)
      .join("")}</tr>`;
  };

  const itemTotalsRow = `<tr class="total-row">${columns
    .map(([label], i) => {
      let v = "";
      if (i === 1) v = "Total";
      else if (label === "GST Amt") v = money(totalGst);
      else if (label === "Amount (₹)") v = money(sum);
      return `<td>${v}</td>`;
    })
    .join("")}</tr>`;

  const section = (heading, body, cls = "") =>
    `<section class="${cls}"><h3>${heading}</h3><div class="panel-body">${body}</div></section>`;
  const totalsLine = (label, value, bold = false) =>
    `<div class="total-line ${bold ? "bold" : ""}"><span>${label}</span><strong>${totalMoney(value)}</strong></div>`;

  const quoteDetails = `<p><b>Quotation No:<br>${esc(q.quotationNumber)}</b></p><p>Date: ${fmtDate(q.quotationDate)}</p><p>Valid Till: ${fmtDate(q.validTill)}</p>`;
  const customerDetails = `<p><b>Name: ${esc(q.customerName || "-")}</b></p><p>Address: ${esc(q.customerAddress || "-")}</p><p>Contact: ${esc(q.customerMobile || "-")}</p><p>GSTIN: ${esc(q.customerGstNumber || "-")}</p>`;
  const bankDetails = `<p>Bank: ${esc(bank.bankName || "-")}</p><p>A/C No: ${esc(bank.accountNo || "-")}</p><p>IFSC: ${esc(bank.ifsc || "-")}</p><p>UPI ID: ${esc(bank.upiId || "-")}</p>`;

  const logoImg = store.logoUrl
    ? `<img class="logo" src="${esc(store.logoUrl)}" alt="Company logo" onerror="this.style.visibility='hidden'">`
    : "";

  const taxTable =
    totalGst > 0
      ? `<h3 class="tax-summary-heading">TAX SUMMARY</h3><table class="tax-table"><thead><tr><th>GST Rate</th><th>Taxable Value</th><th>GST Amount</th></tr></thead><tbody>${taxes
          .map(
            ([rate, t]) =>
              `<tr><td>${n(rate)}%</td><td>${rupee(t.taxable)}</td><td>${rupee(t.gst)}</td></tr>`,
          )
          .join("")}</tbody></table>`
      : "";

  const a4Summary = (summaryOnly) =>
    `<div class="summary ${summaryOnly ? "summary-only" : ""}">${section(
      "AMOUNT IN WORDS",
      `<div class="words">${words}</div>${taxTable}`,
    )}${section(
      "TOTALS",
      totalsLine("GST", totalGst) +
        totalsLine("Round Off", roundOff) +
        totalsLine("NET TOTAL", grandTotal, true),
    )}</div>`;

  const a5Summary = () =>
    `<div class="a5-summary"><div class="a5-words"><b>AMOUNT IN WORDS</b><br>${words}</div><table class="a5-totals"><tbody><tr><th>GST</th><td>${totalMoney(totalGst)}</td></tr><tr><th>Round Off</th><td>${totalMoney(roundOff)}</td></tr><tr class="prominent-total"><th>NET TOTAL</th><td>${totalMoney(grandTotal)}</td></tr></tbody></table></div>`;

  const css = `
    *{box-sizing:border-box}
    html,body{margin:0;padding:0;font-family:Verdana,Tahoma,Arial,sans-serif;color:#000;font-size:7.5pt;background:#eee;font-variant-numeric:tabular-nums lining-nums}
    @page{size:210mm ${paperHeight}mm;margin:0}
    .page{width:210mm;height:${paperHeight - 1}mm;min-height:${paperHeight - 1}mm;padding:${isA4 ? "8mm 5.2mm 8mm" : "5mm 5.2mm 8mm"};background:#fff;display:flex;flex-direction:column;break-after:page;position:relative}
    .page:last-child{break-after:auto}
    .heading{display:grid;grid-template-columns:17mm 70mm 70mm 1fr;grid-template-rows:auto auto;align-items:center;min-height:18.5mm;border-bottom:.6pt solid #6684aa;margin-bottom:1.5mm;flex-shrink:0}
    .logo{grid-column:1;grid-row:1/3;width:15mm;height:15mm;object-fit:contain;margin-right:2mm}
    .company{grid-column:2;grid-row:1/3;padding-top:1mm}
    .heading:not(:has(.logo)) .company{grid-column:1/3}
    .company h1{font-size:14pt;margin:0 0 .4mm;font-weight:800;color:#000}
    .company p{margin:0;line-height:1.35;font-size:7.5pt}
    .doc-title{grid-column:1/-1;grid-row:1;justify-self:center;align-self:start;white-space:nowrap;font-size:13pt;font-weight:800;color:#000}
    .status{grid-column:4;grid-row:1;justify-self:end;align-self:start;margin-top:4mm;padding:1mm 3.5mm;font-weight:bold;font-size:8pt;color:#000;background:#fff;border:.6pt solid #000}
    .info{display:grid;border-top:.5pt solid #adc3df;border-left:.5pt solid #adc3df;min-height:24mm;margin-bottom:2mm;flex-shrink:0}
    section{min-width:0;border-right:.5pt solid #adc3df;border-bottom:.5pt solid #adc3df}
    h3{margin:0;background:#e4edf7;color:#000;font-size:7pt;padding:.7mm 2mm;border-bottom:.5pt solid #adc3df;font-weight:800}
    .panel-body{padding:1mm 2mm;line-height:1.35;overflow-wrap:anywhere}
    .panel-body p{margin:0 0 .4mm}
    .item-area{position:relative;flex:1 1 auto;min-height:0;display:flex;flex-direction:column}
    .items{width:100%;border-collapse:collapse;table-layout:fixed;font-size:7pt;position:relative;z-index:1;flex:1 1 auto;height:100%}
    .items th{background:#e4edf7;color:#000;height:5mm;font-size:7pt;border:.5pt solid #adc3df}
    .items th,.items td{text-align:center;padding:.65mm 1mm;overflow-wrap:anywhere}
    .items td{border-left:.5pt solid #adc3df;border-right:.5pt solid #adc3df;line-height:1.35}
    .items th:nth-child(2){text-align:left}
    .items .description{text-align:left;font-weight:bold}
    .items tr{height:4.2mm}
    .items .filler,.items .filler td{height:auto;padding:0;border-bottom:none}
    .items .total-row td{background:#e4edf7;border-top:.5pt solid #adc3df;border-bottom:.5pt solid #adc3df;font-weight:bold;height:4.8mm}
    .items tfoot td{background:#e4edf7;border-top:.5pt solid #adc3df;border-bottom:.5pt solid #adc3df;font-weight:bold;height:4.8mm}
    .bill-watermark{position:absolute;inset:5mm;display:flex;align-items:center;justify-content:center;pointer-events:none;z-index:2;overflow:hidden}
    .bill-watermark span{display:block;flex-shrink:0;width:${wmWidth}mm;text-align:center;white-space:nowrap;font-size:${wmFontSize.toFixed(2)}pt;line-height:1;font-weight:700;color:rgba(60,65,75,.09);transform:rotate(${wmAngle}deg)}
    .bill-watermark .bill-watermark-img{display:block;max-width:${isA4 ? 130 : 110}mm;max-height:${isA4 ? 130 : 90}mm;width:auto;height:auto;object-fit:contain;opacity:.12;transform:rotate(${wmAngle}deg)}
    .summary{display:grid;grid-template-columns:62% 38%;border-top:.5pt solid #adc3df;border-left:.5pt solid #adc3df;min-height:18mm;flex-shrink:0}
    .summary.summary-only{flex:1 0 auto}
    .summary .panel-body{line-height:1.35;font-size:7pt;padding:1mm 1.5mm}
    .words{font-weight:bold;margin-bottom:1mm}
    .summary .tax-summary-heading{font-size:7.5pt;background:#e4edf7;border-top:.5pt solid #adc3df;border-bottom:.5pt solid #adc3df;margin:.5mm -1.5mm .7mm;padding:.7mm 1.5mm}
    .tax-table{width:100%;border-collapse:collapse;font-size:7pt}
    .tax-table th{text-align:left;font-size:7pt;font-weight:bold;padding:.3mm 0}
    .tax-table td{padding:.5mm 0}
    .total-line{display:flex;justify-content:space-between;gap:2mm;margin-bottom:1mm}
    .total-line.bold{font-weight:bold;font-size:9pt}
    .bottom{margin-top:auto;padding-top:1.5mm;flex-shrink:0;break-inside:avoid;page-break-inside:avoid}
    .footer{border-top:.6pt solid #6684aa;display:flex;min-height:17mm;padding-top:1.5mm;break-inside:avoid}
    .terms{flex:1;padding-right:3mm}
    .terms h4{margin:0 0 2mm;font-size:7pt;color:#000}
    .terms-text{font-size:7pt;line-height:1.5;white-space:pre-wrap}
    .remarks{font-size:7pt;margin-top:2mm;overflow-wrap:anywhere}
    .signature{width:55mm;text-align:center;display:flex;flex-direction:column;color:#000;font-weight:bold;flex-shrink:0}
    .signature-title{font-size:10pt}
    .signature-ink{height:${isA4 ? 8 : 10}mm;width:50mm;max-width:100%;margin:auto;overflow:hidden;display:flex;align-items:center;justify-content:center;flex-shrink:0}
    .signature-ink img{height:${isA4 ? 8 : 10}mm;max-width:50mm;filter:grayscale(1) contrast(1.3);background:#fff;object-fit:contain;margin:0;transform:scale(2);transform-origin:center}
    .signature-ink img[data-cropped="true"]{transform:none}
    .signature-line{border-top:.6pt solid #6684aa;padding-top:1mm;margin-top:auto;font-size:8.5pt}
    .generated{position:absolute;bottom:${isA4 ? 4 : 9}mm;left:5.2mm;right:5.2mm;display:flex;align-items:center;justify-content:center;gap:1.5mm;font-size:${isA4 ? 6 : 7}pt;color:#000;min-height:2mm;white-space:nowrap}
    .generated svg{width:${isA4 ? 2 : 3}mm;height:${isA4 ? 2 : 3}mm;flex-shrink:0}
    .page-number{font-size:6pt;text-align:right}
    @media screen{.page{margin-bottom:12px}}
    @media print{html,body{background:#fff}.page{margin:0}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
    ${
      isA4
        ? `.info{grid-template-columns:${hasBank ? "28% 40% 32%" : "30% 70%"}}`
        : `
    .page{break-inside:avoid;page-break-inside:avoid}
    .document-bar{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;min-height:5mm;margin-bottom:.5mm;flex-shrink:0}
    .document-bar .doc-title{grid-column:2;grid-row:1;position:static}
    .document-bar .status{grid-column:3;grid-row:1;justify-self:end;margin:0}
    .info{grid-template-columns:40% 33% 27%;min-height:0;margin-bottom:0}
    .info h3{padding:.4mm 1mm}
    .info .panel-body{padding:.5mm 1mm;line-height:1.15}
    .info .panel-body p{margin-bottom:.2mm}
    .company-identity{display:flex;align-items:center;gap:1mm;margin-bottom:.3mm}
    .company-identity .logo{width:8mm;height:8mm;flex-shrink:0;margin:0}
    .company-identity .company{padding:0}
    .company-identity .company h1{font-size:12pt;overflow-wrap:anywhere}
    .company-identity .company p{font-size:7pt;line-height:1.15}
    .item-area{flex:0 0 auto}
    .item-area .items{height:auto;flex:none}
    .items .filler{display:none}
    .items tr{height:3.5mm}
    .items th,.items td{padding-top:.05mm;padding-bottom:.05mm}
    .items td:not(.description){padding-left:.4mm;padding-right:.4mm}
    .items th{overflow-wrap:normal}
    .items .total-row td{font-size:6pt}
    .items .total-row td:last-child{font-size:7.5pt;white-space:nowrap}
    .bottom{padding-top:.7mm}
    .footer{padding-top:.7mm;min-height:18mm}
    .terms h4{margin-bottom:.8mm}
    .remarks{margin-top:.8mm}
    .signature-ink{margin:.5mm auto}
    .signature-ink img{margin:0}
    .signature-title,.signature-line{font-weight:700}
    .signature-line{margin-top:.5mm}
    .a5-summary{display:grid;grid-template-columns:73% 27%;border-left:.5pt solid #adc3df;flex-shrink:0;font-size:7pt}
    .a5-words{border-right:.5pt solid #adc3df;border-bottom:.5pt solid #adc3df;padding:.5mm 1mm;line-height:1.3;font-size:7pt}
    .a5-words b{font-weight:bold}
    .a5-totals{width:100%;table-layout:fixed;border-collapse:collapse;font-size:7pt}
    .a5-totals th,.a5-totals td{border:.5pt solid #adc3df;border-left:none;padding:.1mm .8mm;line-height:1.2;text-align:left}
    .a5-totals th{width:55%;background:#e4edf7}
    .a5-totals td{width:45%;text-align:right;white-space:nowrap}
    .a5-totals .prominent-total th,.a5-totals .prominent-total td{font-size:8pt;font-weight:700}
    `
    }
  `;

  const bodyHtml = pages
    .map((pageItems, pageIndex) => {
      const last = pageIndex === pages.length - 1;
      const isItemsEnd = pageIndex === itemsEndIndex;
      const summaryOnly = last && !pageItems.length && pages.length > 1;
      const itemRows = pageItems.map(row).join("");

      const top = isA4
        ? `<header class="heading">${logoImg}<div class="company"><h1>${esc(company.toUpperCase())}</h1><p>${esc(store.tagline || "")}</p><p>${esc(address)}</p><p>Contact: ${esc(store.contactNo || store.phone || "-")} &nbsp;|&nbsp; GSTIN: ${esc(store.gstNumber || "-")}</p></div><div class="doc-title">QUOTATION</div><div class="status">${esc(status)}</div></header>
      <div class="info">
        ${section("QUOTATION DETAILS", quoteDetails)}
        ${section("CUSTOMER DETAILS", customerDetails)}
        ${hasBank ? section("BANK DETAILS", bankDetails) : ""}
      </div>`
        : `<div class="document-bar"><div class="doc-title">QUOTATION</div><div class="status">${esc(status)}</div></div>
      <div class="info">
        ${section(
          "COMPANY DETAILS",
          `<div class="company-identity">${logoImg}<div class="company"><h1>${esc(company.toUpperCase())}</h1><p>${esc(store.tagline || "")}</p></div></div><p>${splitAddress(address)}</p><p>Contact: ${esc(store.contactNo || store.phone || "-")}</p><p>GSTIN: ${esc(store.gstNumber || "-")}</p>`,
        )}
        ${section("CUSTOMER DETAILS", customerDetails)}
        ${section("QUOTATION DETAILS", quoteDetails)}
      </div>`;

      const table = summaryOnly
        ? ""
        : `<div class="item-area"><table class="items"><colgroup>${columns
            .map((c) => `<col style="width:${(c[1] / weight) * 100}%">`)
            .join("")}</colgroup><thead><tr>${columns
            .map((c) => `<th>${c[0]}</th>`)
            .join("")}</tr></thead><tbody>${itemRows}${
            !isA4 && isItemsEnd ? itemTotalsRow : ""
          }<tr class="filler">${columns.map(() => "<td></td>").join("")}</tr></tbody>${
            isItemsEnd
              ? ""
              : `<tfoot><tr><td></td><td colspan="${columns.length - 1}" style="text-align:left">continued in the next page...</td></tr></tfoot>`
          }</table></div>`;

      const summary = last ? (isA4 ? a4Summary(summaryOnly) : a5Summary()) : "";

      return `<article class="page">${watermark}
      ${top}
      ${table}
      ${summary}
      <div class="bottom"><div class="footer"><div class="terms">${
        terms
          ? `<h4>TERMS &amp; CONDITIONS</h4><div class="terms-text">${esc(terms).replace(/\n+/g, " &nbsp; ")}</div>`
          : ""
      }${remarks ? `<div class="remarks">Remarks: ${esc(remarks)}</div>` : ""}</div><div class="signature"><div class="signature-title">For ${esc(company)}</div>${
        store.signatureUrl
          ? `<div class="signature-ink"><img crossorigin="anonymous" data-original="${esc(store.signatureUrl)}" src="${esc(store.signatureUrl)}" alt="Signature" onload="prepareInvoiceSignature(this)" onerror="retryInvoiceSignature(this)"></div>`
          : ""
      }<div class="signature-line">Authorized Signatory</div></div></div><div class="generated"><span>Amdaani Billing App | amdaani.com |</span><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 26" role="img" aria-label="Google Play Store"><path d="M2 1L14 13L2 25Z" fill="#4285F4"/><path d="M2 1L18 10L14 13Z" fill="#34A853"/><path d="M14 13L18 16L2 25Z" fill="#EA4335"/><path d="M18 10L23 13L18 16L14 13Z" fill="#FBBC04"/></svg></div>${
        pages.length > 1
          ? `<div class="page-number">Page ${pageIndex + 1} of ${pages.length}</div>`
          : ""
      }</div></article>`;
    })
    .join("");

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><script>${invoiceSignatureScript}</script><title>Quotation ${esc(q.quotationNumber)}</title><style>${css}</style></head><body data-paper="${isA4 ? "a4" : "a5"}">${bodyHtml}</body></html>`;
};