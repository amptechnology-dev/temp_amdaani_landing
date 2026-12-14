import numberToWords from "number-to-words";

const n = (v) => Number(v) || 0;
const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const money = (v) =>
  n(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const generateQuotationHTML = (q, store = {}, pageFormat = "a4") => {
  const isA4 = pageFormat === "a4";
  const height = isA4 ? 297 : 148;
  const perPage = isA4 ? 28 : 9;

  const items = (q.items || []).map((i) => {
    const qty = n(i.quantity);
    const rate = n(i.gstRate);
    const net = n(i.sellingPrice) * qty;
    const taxable = i.isTaxInclusive ? net / (1 + rate / 100) : net;
    const gst = i.isTaxInclusive ? net - taxable : (net * rate) / 100;
    return { ...i, qty, rate, gst, base: qty ? taxable / qty : 0, total: taxable + gst };
  });

  const sum = items.reduce((s, i) => s + i.total, 0);
  const totalGst = items.reduce((s, i) => s + i.gst, 0);
  const grandTotal = q.grandTotal != null ? n(q.grandTotal) : Math.round(sum);
  const words = numberToWords
    .toWords(Math.max(0, Math.round(grandTotal)))
    .replace(/\b\w/g, (c) => c.toUpperCase());

  const a = store.address;
  const address =
    typeof a === "string"
      ? a
      : [a?.street, a?.city, a?.postalCode, a?.state].filter(Boolean).join(", ");

  const pages = [];
  for (let i = 0; i < items.length || !pages.length; i += perPage)
    pages.push(items.slice(i, i + perPage));

  const header = `
    <header>
      ${store.logoUrl ? `<img class="logo" src="${esc(store.logoUrl)}" alt="">` : ""}
      <div>
        <h1>${esc(String(store.name || "").toUpperCase())}</h1>
        <p>${esc(address)}</p>
        <p>Contact: ${esc(store.contactNo || store.phone || "-")} | GSTIN: ${esc(store.gstNumber || "-")}</p>
      </div>
      <h2>QUOTATION</h2>
    </header>
    <div class="info">
      <section>
        <h3>CUSTOMER DETAILS</h3>
        <div>
          <p><b>${esc(q.customerName || "-")}</b></p>
          <p>Address: ${esc(q.customerAddress || "-")}</p>
          <p>Contact: ${esc(q.customerMobile || "-")}</p>
          <p>GSTIN: ${esc(q.customerGstNumber || "-")}</p>
        </div>
      </section>
      <section>
        <h3>QUOTATION NUMBER</h3>
        <div><p><b>${esc(q.quotationNumber)}</b></p></div>
      </section>
    </div>`;

  const body = pages
    .map((list, p) => {
      const last = p === pages.length - 1;
      const rows = list
        .map(
          (i, x) => `<tr>
            <td>${p * perPage + x + 1}</td>
            <td class="left"><b>${esc(i.name)}</b></td>
            <td>${esc(i.hsn || i.hsnCode || "-")}</td>
            <td>${i.qty}</td>
            <td>${esc(i.unit || "Pcs")}</td>
            <td>${money(i.base)}</td>
            <td>${i.rate}%</td>
            <td>${money(i.gst)}</td>
            <td>${money(i.total)}</td>
          </tr>`,
        )
        .join("");

      const summary = `
        <div class="summary">
          <div class="words"><b>AMOUNT IN WORDS</b><br>${words} Rupees Only</div>
          <div class="totals">
            <p><span>GST</span><span>₹${money(totalGst)}</span></p>
            <p><span>Round Off</span><span>₹${money(grandTotal - sum)}</span></p>
            <p class="net"><span>NET TOTAL</span><span>₹${money(grandTotal)}</span></p>
          </div>
        </div>`;

      return `<article class="page">
        ${header}
        <table>
          <thead><tr>
            <th style="width:5%">Sl.</th><th class="left" style="width:29%">Item Description</th>
            <th>HSN</th><th>Qty</th><th>Unit</th><th>Price/Unit</th><th>GST %</th><th>GST Amt</th><th>Amount (₹)</th>
          </tr></thead>
          <tbody>${rows}</tbody>
        </table>
        ${last ? summary : "<p>Continued on next page...</p>"}
        <footer>
          <div>${last && q.remarks ? `Remarks: ${esc(q.remarks)}` : ""}</div>
          <div class="sign">
            <b>For ${esc(store.name)}</b>
            ${store.signatureUrl ? `<img src="${esc(store.signatureUrl)}" alt="">` : "<br><br>"}
            <span>Authorized Signatory</span>
          </div>
        </footer>
      </article>`;
    })
    .join("");

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    *{box-sizing:border-box;margin:0;padding:0}
    body{font-family:Verdana,Arial,sans-serif;font-size:7.5pt;color:#000;background:#eee}
    @page{size:210mm ${height}mm;margin:0}
    .page{width:210mm;height:${height - 1}mm;padding:${isA4 ? 8 : 5}mm 5mm;background:#fff;display:flex;flex-direction:column;break-after:page}
    .page:last-child{break-after:auto}
    header{display:flex;gap:3mm;align-items:center;border-bottom:.6pt solid #6684aa;padding-bottom:1.5mm;margin-bottom:2mm}
    .logo{width:14mm;height:14mm;object-fit:contain}
    h1{font-size:13pt;color:#2e5282}
    h2{margin-left:auto;font-size:13pt;color:#2e5282}
    .info{display:grid;grid-template-columns:2fr 1fr;border:.5pt solid #adc3df;margin-bottom:2mm}
    section+section{border-left:.5pt solid #adc3df}
    h3{background:#e4edf7;color:#2d5384;font-size:7pt;padding:.7mm 2mm}
    section div{padding:1mm 2mm;line-height:1.4}
    table{width:100%;border-collapse:collapse;table-layout:fixed}
    th{background:#e4edf7;color:#2d5384}
    th,td{border:.5pt solid #adc3df;padding:.8mm 1mm;text-align:center;overflow-wrap:anywhere}
    .left{text-align:left}
    .summary{display:grid;grid-template-columns:2fr 1fr;border:.5pt solid #adc3df;border-top:0}
    .words,.totals{padding:1.5mm 2mm;line-height:1.5}
    .totals{border-left:.5pt solid #adc3df}
    .totals p{display:flex;justify-content:space-between}
    .net{font-weight:700;font-size:9pt}
    footer{margin-top:auto;border-top:.6pt solid #6684aa;padding-top:1.5mm;display:flex;justify-content:space-between}
    .sign{text-align:center;display:flex;flex-direction:column;align-items:center;min-width:55mm}
    .sign img{height:9mm;max-width:50mm;object-fit:contain}
    @media screen{.page{margin-bottom:12px}}
    @media print{body{background:#fff}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
  </style></head><body>${body}</body></html>`;
};