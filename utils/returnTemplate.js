import { invoiceSignatureScript } from "./invoiceSignature";
import numberToWords from "number-to-words";

const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const num = (v) =>
  Number(v || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const day = (v) =>
  v
    ? new Date(v).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "-";

export const generateReturnHTML = (r, store = {}) => {
  const sale = r.type === "sale";
  const isA4 = store.settings?.printMode !== "a5";
  const height = isA4 ? 297 : 148;
  const perPage = isA4 ? 28 : 8;
  const title = sale ? "CREDIT NOTE" : "DEBIT NOTE";
  const a = store.address || {};
  const address = [a.street, a.city, a.postalCode, a.state]
    .filter(Boolean)
    .join(", ");
  const contact = [store.contactNo, store.alternativeContactNo]
    .filter(Boolean)
    .join(", ");
  const status =
    r.status === "cancelled"
      ? "CANCELLED"
      : r.refundAmount > 0
        ? "REFUNDED"
        : "ADJUSTED";

  const taxable = r.items.reduce((s, i) => s + Number(i.taxableValue || 0), 0);
  const itemTotal = r.items.reduce((s, i) => s + Number(i.total || 0), 0);
  const gst = Number(r.gstTotal || 0);
  const roundOff = Number(r.totalAmount || 0) - itemTotal;
  const words =
    numberToWords
      .toWords(Math.round(r.totalAmount || 0))
      .replace(/\b\w/g, (c) => c.toUpperCase()) + " Rupees Only";
  const terms = String(store.settings?.invoiceTerms || "")
    .replace(/<[^>]*>/g, " ")
    .trim();

  // Same watermark settings as the invoice
  const orientation = store.settings?.watermarkOrientation;
  const angle =
    orientation === "horizontal" ? 0 : orientation === "vertical" ? -90 : -35;
  const wmImage =
    store.settings?.watermarkType === "image" && store.watermarkImageUrl;
  const wmText = String(store.settings?.watermarkText || "").trim();
  const watermark = wmImage
    ? `<div class="wm"><img src="${esc(store.watermarkImageUrl)}" alt="" onerror="this.style.display='none'"></div>`
    : wmText
      ? `<div class="wm"><span>${esc(wmText)}</span></div>`
      : "";

  const chunks = [];
  for (let i = 0; i < r.items.length; i += perPage)
    chunks.push(r.items.slice(i, i + perPage));
  if (!chunks.length) chunks.push([]);

  const totalLine = (label, value, cls = "") =>
    `<div class="line ${cls}"><span>${label}</span><b>₹${num(value)}</b></div>`;

  const pages = chunks
    .map((items, p) => {
      const last = p === chunks.length - 1;
      const rows = items
        .map(
          (i, n) => `<tr><td>${p * perPage + n + 1}</td>
<td class="l"><b>${esc(i.name)}</b>${i.isDamaged ? " (Damaged)" : ""}</td>
<td>${esc(i.hsn || "-")}</td><td>${i.quantity}</td><td>${esc(i.unit || "Piece")}</td>
<td>₹${num(i.taxableValue)}</td><td>${i.gstRate || 0}%</td><td>₹${num(i.gstAmount)}</td><td>₹${num(i.total)}</td></tr>`,
        )
        .join("");

      return `<article class="page">${watermark}
<header>
  <div class="logo">${store.logoUrl ? `<img src="${esc(store.logoUrl)}" alt="" onerror="this.style.visibility='hidden'">` : ""}</div>
  <div class="company"><h1>${esc(String(store.name || "").toUpperCase())}</h1>
    <p>${esc(store.tagline || "")}</p><p>${esc(address)}</p>
    <p>Contact: ${esc(contact || "-")} | GSTIN: ${esc(store.gstNumber || "-")}</p></div>
  <div class="title">${title}</div>
  <div class="status">${status}</div>
</header>
<div class="info">
  <section><h3>RETURN DETAILS</h3><div><p>Return No: ${esc(r.returnNumber)}</p><p>Return Date: ${day(r.createdAt)}</p>
    <p>Against Bill: ${esc(r.refNumber)}</p><p>Bill Date: ${day(r.refDate)}</p></div></section>
  <section><h3>${sale ? "BILL TO" : "SUPPLIER"}</h3><div><p>Name: ${esc(r.partyName)}</p>
    <p>GSTIN: ${esc(r.partyGst || "-")}</p><p>State: ${esc(r.partyState || "-")}</p><p>Reason: ${esc(r.reason || "-")}</p></div></section>
  <section><h3>REFUND DETAILS</h3><div><p>Adjusted in Due: ₹${num(r.dueAdjusted)}</p><p>Refunded: ₹${num(r.refundAmount)}</p>
    <p>Refund Method: ${esc(
      String(r.refundMethod || "-")
        .replace("_", " ")
        .toUpperCase(),
    )}</p></div></section>
</div>
<div class="area"><table>
  <colgroup><col style="width:5%"><col style="width:25%"><col style="width:9%"><col style="width:7%"><col style="width:8%"><col style="width:13%"><col style="width:8%"><col style="width:11%"><col style="width:14%"></colgroup>
  <thead><tr><th>Sl.</th><th class="l">Item Description</th><th>HSN</th><th>Qty</th><th>Unit</th><th>Taxable</th><th>GST %</th><th>GST Amt</th><th>Amount</th></tr></thead>
  <tbody>${rows}<tr class="filler">${"<td></td>".repeat(9)}</tr>
  ${
    last
      ? `<tr class="total"><td></td><td class="l">Total</td><td></td><td></td><td></td><td>₹${num(taxable)}</td><td></td><td>₹${num(gst)}</td><td>₹${num(itemTotal)}</td></tr>`
      : `<tr class="total"><td></td><td class="l" colspan="8">Continued on the next page...</td></tr>`
  }</tbody>
</table></div>
${
  last
    ? `<div class="summary">
  <section><h3>AMOUNT IN WORDS</h3><div><b>${words}</b></div></section>
  <section><h3>TOTALS</h3><div>
    ${gst ? (r.isIgst ? totalLine("IGST", gst) : totalLine("CGST", gst / 2) + totalLine("SGST", gst / 2)) : ""}
    ${Math.abs(roundOff) >= 0.01 ? totalLine("Round Off", roundOff) : ""}
    ${totalLine("RETURN TOTAL", r.totalAmount, "strong")}
  </div></section>
</div>`
    : ""
}
<footer>
  <div class="terms"><h4>TERMS &amp; CONDITIONS</h4><p>${esc(terms)}</p></div>
  <div class="sign"><div>For ${esc(store.name)}</div>
    <div class="ink">${
      store.signatureUrl
        ? `<img crossorigin="anonymous" data-original="${esc(store.signatureUrl)}" src="${esc(store.signatureUrl)}" alt="Signature" onload="prepareInvoiceSignature(this)" onerror="retryInvoiceSignature(this)">`
        : ""
    }</div>
    <div class="signline">Authorized Signatory</div></div>
</footer>
<div class="generated">Amdaani Billing App | amdaani.com${chunks.length > 1 ? ` | Page ${p + 1} of ${chunks.length}` : ""}</div>
</article>`;
    })
    .join("");

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><script>${invoiceSignatureScript}</script>
<title>${title} ${esc(r.returnNumber)}</title><style>
@page{size:210mm ${height}mm;margin:0}
*{box-sizing:border-box;margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font-family:Verdana,Tahoma,Arial,sans-serif;font-size:${isA4 ? 7.5 : 7}pt;color:#000;background:#eee}
.page{position:relative;width:210mm;height:${height - 1}mm;background:#fff;padding:${isA4 ? "8mm 5.2mm 4mm" : "3mm 5.2mm 2mm"};display:flex;flex-direction:column;break-after:page}
.page:last-child{break-after:auto}
p{line-height:1.35}
header{display:flex;align-items:center;gap:2mm;position:relative;border-bottom:.6pt solid #6684aa;padding-bottom:1mm;margin-bottom:1.5mm}
.logo img{width:${isA4 ? 15 : 10}mm;height:${isA4 ? 15 : 10}mm;object-fit:contain;display:block}
.company{max-width:80mm}h1{font-size:${isA4 ? 14 : 11}pt;font-weight:400}
.title{position:absolute;left:0;right:0;top:0;text-align:center;font-size:13pt}
.status{margin-left:auto;border:.6pt solid #000;padding:1mm 3.5mm;font-size:8pt}
.info{display:grid;grid-template-columns:repeat(3,1fr);border-top:.5pt solid #adc3df;border-left:.5pt solid #adc3df;margin-bottom:2mm}
section{border-right:.5pt solid #adc3df;border-bottom:.5pt solid #adc3df;min-width:0;overflow-wrap:anywhere}
h3{background:#e4edf7;border-bottom:.5pt solid #adc3df;font-size:7pt;font-weight:400;padding:.7mm 2mm}
section>div{padding:1mm 2mm}
.area{flex:1;min-height:0}
table{width:100%;height:100%;border-collapse:collapse;table-layout:fixed}
th,td{border-left:.5pt solid #adc3df;border-right:.5pt solid #adc3df;text-align:center;vertical-align:top;padding:.8mm 1mm;overflow-wrap:anywhere}
thead th{background:#e4edf7;font-weight:400;height:5mm;vertical-align:middle;border-top:.5pt solid #adc3df;border-bottom:.5pt solid #adc3df}
tbody tr{height:4.5mm}tbody tr.filler{height:auto}
.total td{background:#e4edf7;border-top:.5pt solid #adc3df;border-bottom:.5pt solid #adc3df}
.l{text-align:left}
.summary{display:grid;grid-template-columns:68% 32%;border-left:.5pt solid #adc3df}
.line{display:flex;justify-content:space-between;line-height:1.5}.strong{font-size:8.5pt;font-weight:700}
footer{display:flex;border-top:.6pt solid #6684aa;margin-top:1.5mm;padding-top:1mm;min-height:${isA4 ? 20 : 17}mm}
.terms{flex:1;padding-right:3mm}h4{font-size:7pt;font-weight:400;margin-bottom:1mm}
.sign{width:55mm;text-align:center;display:flex;flex-direction:column}
.ink{height:${isA4 ? 10 : 8}mm;display:flex;align-items:center;justify-content:center;overflow:hidden}
.ink img{max-width:50mm;height:100%;object-fit:contain;transform:scale(2)}
.ink img[data-cropped="true"]{transform:none}
.signline{border-top:.6pt solid #6684aa;margin-top:auto;padding-top:.8mm}
.generated{text-align:center;font-size:6pt;margin-top:1mm}
.wm{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;overflow:hidden;z-index:2}
.wm img{max-width:${isA4 ? 130 : 90}mm;max-height:${isA4 ? 130 : 75}mm;opacity:.12;transform:rotate(${angle}deg)}
.wm span{font-size:60pt;font-weight:700;white-space:nowrap;color:rgba(60,65,75,.09);transform:rotate(${angle}deg)}
@media print{body{background:#fff}}
</style></head><body>${pages}</body></html>`;
};
