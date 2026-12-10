import { format } from "date-fns";

const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );

const qtyText = (v) =>
  Number(v || 0)
    .toFixed(3)
    .replace(/\.?0+$/, "");

const toDate = (v) => {
  const d = new Date(v || Date.now());
  return Number.isNaN(d.getTime()) ? new Date() : d;
};

// Same character-width estimate the invoice template uses for text watermark
const fitFontSize = (text, widthMm) =>
  Math.min(
    100,
    (widthMm * 2.835) /
      Math.max(
        1,
        Array.from(text).reduce(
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

// ---------- Layout constants (mm) ----------
const PAGE_H = 296; // 1mm less than A4 to avoid a trailing blank page
const PAD_Y = 8; // top/bottom padding of .page
const INNER_MM = PAGE_H - PAD_Y * 2; // usable height inside a page
const FIXED_MM = 84; // heading + title + meta + table head + tfoot + footer line + page no.
const SIGN_MM = 30; // signature block (only on the last page)
const ROW_MM = 6.8; // one-line item row
const WRAP_MM = 3.9; // each extra wrapped line in a row
const BATCH_MM = 3.6; // each batch line under an item
const NAME_CHARS = 50; // approx chars per line in ITEM NAME column (9pt bold)
const UNIT_CHARS = 10; // approx chars per line in UNIT column
const INVOICE_LINE_CHARS = 100; // approx chars per line in the "Invoice No" block

export const generateRunningSheetHTML = ({ storedata = {}, result = {} }) => {
  const orders = result.orders || [];

  // Same product across orders => one line with summed quantity (and merged batches)
  const map = new Map();
  orders.forEach((o) =>
    (o.items || []).forEach((it) => {
      const key = `${it.product || it.name}|${it.unit || ""}`;
      let row = map.get(key);
      if (!row) {
        row = {
          name: it.name || "-",
          unit: it.unit || "-",
          quantity: 0,
          batchMap: new Map(),
        };
        map.set(key, row);
      }
      row.quantity += Number(it.quantity || 0);
      (it.batches || []).forEach((b) => {
        const no = String(b.batchNo || "").trim();
        if (!no) return;
        row.batchMap.set(no, (row.batchMap.get(no) || 0) + Number(b.quantity || 0));
      });
    }),
  );

  const rows = [...map.values()]
    .map((r) => ({
      name: r.name,
      unit: r.unit,
      quantity: r.quantity,
      batches: [...r.batchMap.entries()].map(([batchNo, quantity]) => ({
        batchNo,
        quantity,
      })),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const totalQty = rows.reduce((s, r) => s + r.quantity, 0);

  // Unique invoice numbers (in order)
  const invoiceNumbers = [
    ...new Set(
      orders.map((o) => String(o.invoiceNumber || "").trim()).filter(Boolean),
    ),
  ];
  const invoiceText = invoiceNumbers.join(", ");
  const invoiceMm = invoiceNumbers.length
    ? Math.ceil(invoiceText.length / INVOICE_LINE_CHARS) * 4 + 3
    : 0;

  const company = storedata.name || "";
  const address =
    typeof storedata.address === "string"
      ? storedata.address
      : [
          storedata.address?.street,
          storedata.address?.city,
          storedata.address?.postalCode,
          storedata.address?.state,
        ]
          .filter(Boolean)
          .join(", ");

  // ---------- Watermark (same rules as the bill) ----------
  const wmText = String(storedata.settings?.watermarkText ?? "").trim();
  const wmOrientation = storedata.settings?.watermarkOrientation;
  const wmAngle =
    wmOrientation === "horizontal" ? 0 : wmOrientation === "vertical" ? -90 : -35;
  const wmType = storedata.settings?.watermarkType || "text";
  const wmImage = String(storedata.watermarkImageUrl || "").trim();
  const useImage = wmType === "image" && Boolean(wmImage);
  const wmWidth =
    wmOrientation === "vertical" ? PAGE_H - 30 : wmOrientation === "horizontal" ? 185 : 210;
  const wmFont = wmText ? fitFontSize(wmText, wmWidth) : 0;

  const watermark = useImage
    ? `<div class="bill-watermark" aria-hidden="true"><img src="${esc(wmImage)}" alt="" onerror="this.style.display='none'"></div>`
    : wmText
      ? `<div class="bill-watermark" aria-hidden="true"><span>${esc(wmText)}</span></div>`
      : "";

  const when = toDate(result.deliveredAt);

  // ---------- Pagination ----------
  const linesOf = (r) =>
    Math.max(
      1,
      Math.ceil(String(r.name || "").length / NAME_CHARS),
      Math.ceil(String(r.unit || "").length / UNIT_CHARS),
    );
  const heightOf = (r) =>
    ROW_MM + (linesOf(r) - 1) * WRAP_MM + r.batches.length * BATCH_MM;
  const heightSum = (list) => list.reduce((s, e) => s + heightOf(e.row), 0);

  const taglineExtra = storedata.tagline ? 3 : 0;

  // Rows that fit on a page without signatures, and on the last page with them
  const rowCap = INNER_MM - FIXED_MM - taglineExtra;
  const lastCap = rowCap - SIGN_MM - invoiceMm;

  const pages = [];
  let current = [];
  let used = 0;
  rows.forEach((row, index) => {
    const h = heightOf(row);
    if (current.length && used + h > rowCap) {
      pages.push(current);
      current = [];
      used = 0;
    }
    current.push({ row, index });
    used += h;
  });
  pages.push(current);

  // If the invoice line + signatures don't fit under the last rows, move trailing rows to a new page
  const lastPage = pages[pages.length - 1];
  if (heightSum(lastPage) > lastCap) {
    const moved = [];
    while (lastPage.length > 1 && heightSum(lastPage) > lastCap) {
      moved.unshift(lastPage.pop());
    }
    pages.push(moved);
  }

  const totalPages = pages.length;

  // ---------- Shared blocks ----------
  const headerHTML = `
    <header class="heading">
      ${storedata.logoUrl ? `<img class="logo" src="${esc(storedata.logoUrl)}" alt="" onerror="this.style.visibility='hidden'">` : ""}
      <div class="company">
        <h1>${esc(String(company).toUpperCase())}</h1>
        ${storedata.tagline ? `<p>${esc(storedata.tagline)}</p>` : ""}
        <p>${esc(address)}</p>
        <p>Contact: ${esc(storedata.contactNo || storedata.phone || "-")} &nbsp;|&nbsp; GSTIN: ${esc(storedata.gstNumber || "-")}</p>
      </div>
    </header>

    <div class="doc-title">LOADING SHEET</div>

    <div class="meta">
      <div><b>Delivery Date:</b> ${format(when, "dd-MMM-yyyy")}</div>
      <div><b>Delivery Time:</b> ${format(when, "hh:mm a")}</div>
      <div><b>Vehicle No:</b> ${esc(result.lorryNumber || "-")}</div>
      <div><b>Delivered By:</b> ${esc(result.deliveredBy || "-")}</div>
      <div class="span2"><b>Phone:</b> ${esc(result.deliveredByPhone || "-")}</div>
    </div>`;

  const colgroup = `<colgroup><col style="width:11%"><col style="width:57%"><col style="width:14%"><col style="width:18%"></colgroup>`;
  const thead = `<thead><tr><th>SL NO</th><th style="text-align:left">ITEM NAME</th><th>UNIT</th><th>QUANTITY</th></tr></thead>`;
  const filler = `<tr class="filler"><td></td><td></td><td></td><td></td></tr>`;

  const renderRow = ({ row, index }) => {
    const batchHTML = row.batches
      .map(
        (b) =>
          `<div class="batch">Batch ${esc(b.batchNo)} : ${qtyText(b.quantity)}</div>`,
      )
      .join("");
    return `<tr class="item"><td>${index + 1}</td><td class="name">${esc(row.name)}${batchHTML}</td><td>${esc(row.unit)}</td><td class="qty">${qtyText(row.quantity)}</td></tr>`;
  };

  const renderPage = (pageRows, pageIndex) => {
    const isLast = pageIndex === totalPages - 1;

    const bodyRows = pageRows.length
      ? pageRows.map(renderRow).join("")
      : rows.length
        ? ""
        : `<tr class="item"><td colspan="4">No items</td></tr>`;

    const tfoot = isLast
      ? `<tfoot><tr class="total"><td></td><td style="text-align:left">Total</td><td></td><td>${qtyText(totalQty)}</td></tr></tfoot>`
      : `<tfoot><tr class="continued"><td></td><td colspan="3" style="text-align:left">continued in the next page...</td></tr></tfoot>`;

    return `<article class="page">
      ${watermark}
      <div class="content">
        ${headerHTML}
        <div class="item-area">
          <table class="items">
            ${colgroup}
            ${thead}
            <tbody>${bodyRows}${filler}</tbody>
            ${tfoot}
          </table>
        </div>
        <div class="bottom">
          ${
            isLast && invoiceNumbers.length
              ? `<div class="invoices"><b>Invoice No:</b> ${esc(invoiceText)}</div>`
              : ""
          }
          ${
            isLast
              ? `<div class="signs">
            <div>Delivered By</div>
            <div>Received By</div>
            <div>Authorized Signatory</div>
          </div>`
              : ""
          }
          <div class="foot">Amdaani Billing App | amdaani.com</div>
          ${totalPages > 1 ? `<div class="page-number">Page ${pageIndex + 1} of ${totalPages}</div>` : ""}
        </div>
      </div>
    </article>`;
  };

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Loading Sheet</title><style>
    *{box-sizing:border-box}
    html,body{margin:0;padding:0;font-family:Verdana,Tahoma,Arial,sans-serif;color:#000;font-size:8.5pt;background:#eee}
    @page{size:210mm 297mm;margin:0}

    .page{position:relative;width:210mm;height:${PAGE_H}mm;padding:${PAD_Y}mm 6mm;margin:0 auto;background:#fff;overflow:hidden;break-after:page;page-break-after:always}
    .page:last-child{break-after:auto;page-break-after:auto}
    .content{position:relative;z-index:1;height:100%;display:flex;flex-direction:column}

    .bill-watermark{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;z-index:2;overflow:hidden}
    .bill-watermark span{display:block;flex-shrink:0;width:${wmWidth}mm;text-align:center;white-space:nowrap;font-size:${wmFont.toFixed(2)}pt;line-height:1;font-weight:700;color:rgba(60,65,75,0.09);transform:rotate(${wmAngle}deg)}
    .bill-watermark img{display:block;max-width:130mm;max-height:130mm;width:auto;height:auto;object-fit:contain;opacity:0.09;transform:rotate(${wmAngle}deg)}

    .heading,.doc-title,.meta,.bottom{flex-shrink:0}
    .heading{display:flex;align-items:center;gap:3mm;border-bottom:0.6pt solid #6684aa;padding-bottom:2mm;margin-bottom:2mm}
    .logo{width:15mm;height:15mm;object-fit:contain}
    .company h1{margin:0 0 0.5mm;font-size:14pt;color:#000}
    .company p{margin:0;line-height:1.35;font-size:7.5pt}
    .doc-title{text-align:center;font-size:13pt;font-weight:700;letter-spacing:1px;margin:2mm 0 3mm}
    .meta{display:grid;grid-template-columns:repeat(3,1fr);border-top:0.5pt solid #adc3df;border-left:0.5pt solid #adc3df;margin-bottom:3mm}
    .meta div{border-right:0.5pt solid #adc3df;border-bottom:0.5pt solid #adc3df;padding:1.2mm 2mm;line-height:1.4;overflow-wrap:anywhere}
    .meta .span2{grid-column:span 2}
    .meta b{color:#2d5384}

    .item-area{flex:1 1 auto;min-height:0;display:flex;flex-direction:column}
    table.items{flex:1 1 auto;width:100%;height:100%;border-collapse:collapse;table-layout:fixed;font-size:9pt}
    .items th{background:#e4edf7;color:#000;border:0.5pt solid #adc3df;padding:1.5mm 2mm;font-size:8.5pt}
    .items thead tr{height:6.5mm}
    .items td{border-left:0.5pt solid #adc3df;border-right:0.5pt solid #adc3df;border-top:none;border-bottom:none;padding:1.3mm 2mm;text-align:center;overflow-wrap:anywhere;vertical-align:top}
    .items tr.item{height:${ROW_MM}mm}
    .items td.name{text-align:left;font-weight:700}
    .items td.name .batch{font-weight:400;font-size:7.5pt;color:#333;margin-top:0.6mm;padding-left:3mm;line-height:1.3}
    .items td.qty{font-weight:700}
    .items tr.filler{height:auto}
    .items tr.filler td{padding:0;height:auto}
    .items tfoot tr{height:6.5mm}
    .items tfoot td{border:0.5pt solid #adc3df;vertical-align:middle}
    .items tfoot .total td{background:#e4edf7;font-weight:700}
    .items tfoot .continued td{background:#e4edf7;font-size:8pt;font-style:italic}

    .bottom{margin-top:auto;padding-top:2mm}
    .invoices{margin-top:2mm;font-size:8pt;line-height:1.45;overflow-wrap:anywhere}
    .invoices b{color:#2d5384}
    .signs{display:flex;justify-content:space-between;gap:8mm;margin-top:16mm;break-inside:avoid;page-break-inside:avoid}
    .signs div{flex:1;text-align:center;border-top:0.6pt solid #6684aa;padding-top:1mm;font-weight:700;font-size:8.5pt}
    .foot{margin-top:4mm;text-align:center;font-size:6.5pt;color:#555}
    .page-number{margin-top:1mm;text-align:right;font-size:6.5pt}

    @media screen{.page{margin:0 auto 12px;box-shadow:0 1px 4px rgba(0,0,0,0.15)}}
    @media print{html,body{background:#fff}.page{margin:0;box-shadow:none}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
  </style></head><body>
  ${pages.map(renderPage).join("")}
  </body></html>`;
};