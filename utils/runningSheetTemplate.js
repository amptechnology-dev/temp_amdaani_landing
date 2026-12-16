import { format } from "date-fns";

const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );

const qtyText = (v) =>
  Number(v || 0)
    .toFixed(3)
    .replace(/\.?0+$/, "");

const toDate = (v) => {
  const d = new Date(v || Date.now());
  return Number.isNaN(d.getTime()) ? new Date() : d;
};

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
const PAGE_H = 296;
const PAD_Y = 8;
const INNER_MM = PAGE_H - PAD_Y * 2;
const FIXED_MM = 84; // heading + title + 2 meta row + table head + tfoot + footer + page no.
const META_ROW_MM = 6.5; // ২টার বেশি meta row হলে প্রতিটা extra row
const SIGN_MM = 30;
const ROW_MM = 6.8;
const WRAP_MM = 3.9;
const SUB_MM = 3.6; // item-এর নিচের প্রতিটা ছোট line (batch / invoice / HSN)
const NAME_CHARS = 42;
const UNIT_CHARS = 10;
const SUB_CHARS = 70;
const PARTY_MM = 22; // challan-এর customer block

// Same product একাধিক order-এ থাকলে এক line; qty + batch + invoice(qty) merge
const buildRows = (orders = [], withInvoice = true) => {
  const map = new Map();

  orders.forEach((o) => {
    const inv = withInvoice ? String(o.invoiceNumber || "").trim() : "";
    (o.items || []).forEach((it) => {
      const key = `${it.product || it.name}|${it.unit || ""}`;
      let row = map.get(key);
      if (!row) {
        row = {
          name: it.name || "-",
          unit: it.unit || "-",
          hsn: it.hsn || "",
          quantity: 0,
          batchMap: new Map(),
          invoices: new Map(), // invoiceNo -> qty
          addedInInvoice: false,
        };
        map.set(key, row);
      }
      const q = Number(it.quantity || 0);
      row.quantity += q;
      if (inv) row.invoices.set(inv, (row.invoices.get(inv) || 0) + q);
      if (it.addedInInvoice) row.addedInInvoice = true;
      if (!row.hsn && it.hsn) row.hsn = it.hsn;
      (it.batches || []).forEach((b) => {
        const no = String(b.batchNo || "").trim();
        if (!no) return;
        row.batchMap.set(
          no,
          (row.batchMap.get(no) || 0) + Number(b.quantity || 0),
        );
      });
    });
  });

  return [...map.values()]
    .map((r) => ({
      name: r.name,
      unit: r.unit,
      hsn: r.hsn,
      quantity: r.quantity,
      addedInInvoice: r.addedInInvoice,
      // e.g. "ANYTH-2627-1021 (Qty 5), ANYTH-2627-1022 (Qty 3)"
      invoiceText: [...r.invoices.entries()]
        .map(([no, q]) => `${no} (Qty ${qtyText(q)})`)
        .join(", "),
      batches: [...r.batchMap.entries()].map(([batchNo, quantity]) => ({
        batchNo,
        quantity,
      })),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
};

const renderDocument = ({
  storedata = {},
  rows = [],
  title,
  docTitle,
  metaCells = [],
  partyHTML = "",
  partyMm = 0,
  signs = [],
  note = "",
  showHsn = false,
}) => {
  const totalQty = rows.reduce((s, r) => s + r.quantity, 0);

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

  // ---------- Watermark ----------
  const wmText = String(storedata.settings?.watermarkText ?? "").trim();
  const wmOrientation = storedata.settings?.watermarkOrientation;
  const wmAngle =
    wmOrientation === "horizontal"
      ? 0
      : wmOrientation === "vertical"
        ? -90
        : -35;
  const wmType = storedata.settings?.watermarkType || "text";
  const wmImage = String(storedata.watermarkImageUrl || "").trim();
  const useImage = wmType === "image" && Boolean(wmImage);
  const wmWidth =
    wmOrientation === "vertical"
      ? PAGE_H - 30
      : wmOrientation === "horizontal"
        ? 185
        : 210;
  const wmFont = wmText ? fitFontSize(wmText, wmWidth) : 0;

  const watermark = useImage
    ? `<div class="bill-watermark" aria-hidden="true"><img src="${esc(wmImage)}" alt="" onerror="this.style.display='none'"></div>`
    : wmText
      ? `<div class="bill-watermark" aria-hidden="true"><span>${esc(wmText)}</span></div>`
      : "";

  // ---------- Height estimate ----------
  const metaUnits = metaCells.reduce((s, c) => s + (c.span || 1), 0);
  const metaRows = Math.ceil(metaUnits / 3);
  const metaWrapMm = metaCells.reduce((s, c) => {
    const chars = String(c.label).length + String(c.value ?? "").length + 2;
    return s + Math.max(0, Math.ceil(chars / (36 * (c.span || 1))) - 1) * 4;
  }, 0);
  const metaExtra = Math.max(0, metaRows - 2) * META_ROW_MM + metaWrapMm;

  const linesOf = (r) =>
    Math.max(
      1,
      Math.ceil(String(r.name || "").length / NAME_CHARS),
      Math.ceil(String(r.unit || "").length / UNIT_CHARS),
    );
  const subLinesOf = (r) =>
    r.batches.length +
    (showHsn && r.hsn ? 1 : 0) +
    (r.invoiceText ? Math.ceil(r.invoiceText.length / SUB_CHARS) : 0);
  const heightOf = (r) =>
    ROW_MM + (linesOf(r) - 1) * WRAP_MM + subLinesOf(r) * SUB_MM;
  const heightSum = (list) => list.reduce((s, e) => s + heightOf(e.row), 0);

  const taglineExtra = storedata.tagline ? 3 : 0;
  const rowCap = INNER_MM - FIXED_MM - taglineExtra - metaExtra - partyMm;
  const lastCap = rowCap - SIGN_MM - (note ? 5 : 0);

  // ---------- Pagination ----------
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
  const metaHTML = metaCells
    .map(
      (c) =>
        `<div${c.span > 1 ? ` style="grid-column:span ${c.span}"` : ""}><b>${esc(c.label)}:</b> ${esc(c.value ?? "-")}</div>`,
    )
    .join("");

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
    <div class="doc-title">${esc(title)}</div>
    <div class="meta">${metaHTML}</div>
    ${partyHTML}`;

  const colgroup = `<colgroup><col style="width:11%"><col style="width:57%"><col style="width:14%"><col style="width:18%"></colgroup>`;
  const thead = `<thead><tr><th>SL NO</th><th style="text-align:left">ITEM NAME</th><th>UNIT</th><th>QUANTITY</th></tr></thead>`;
  const filler = `<tr class="filler"><td></td><td></td><td></td><td></td></tr>`;

  const renderRow = ({ row, index }) => {
    const sub = [
      showHsn && row.hsn ? `<div class="sub">HSN: ${esc(row.hsn)}</div>` : "",
      ...row.batches.map(
        (b) =>
          `<div class="sub">Batch ${esc(b.batchNo)} : ${qtyText(b.quantity)}</div>`,
      ),
      row.invoiceText
        ? `<div class="sub inv">Invoice: ${esc(row.invoiceText)}</div>`
        : "",
    ].join("");
    const tag = row.addedInInvoice
      ? `<span class="tag">Added at invoice</span>`
      : "";
    return `<tr class="item"><td>${index + 1}</td><td class="name">${esc(row.name)}${tag}${sub}</td><td>${esc(row.unit)}</td><td class="qty">${qtyText(row.quantity)}</td></tr>`;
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
          <table class="items">${colgroup}${thead}<tbody>${bodyRows}${filler}</tbody>${tfoot}</table>
        </div>
        <div class="bottom">
          ${isLast && note ? `<div class="note">${esc(note)}</div>` : ""}
          ${isLast ? `<div class="signs">${signs.map((s) => `<div>${esc(s)}</div>`).join("")}</div>` : ""}
          <div class="foot">Amdaani Billing App | amdaani.com</div>
          ${totalPages > 1 ? `<div class="page-number">Page ${pageIndex + 1} of ${totalPages}</div>` : ""}
        </div>
      </div>
    </article>`;
  };

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(docTitle)}</title><style>
    *{box-sizing:border-box}
    html,body{margin:0;padding:0;font-family:Verdana,Tahoma,Arial,sans-serif;color:#000;font-size:8.5pt;background:#eee}
    @page{size:210mm 297mm;margin:0}
    .page{position:relative;width:210mm;height:${PAGE_H}mm;padding:${PAD_Y}mm 6mm;margin:0 auto;background:#fff;overflow:hidden;break-after:page;page-break-after:always}
    .page:last-child{break-after:auto;page-break-after:auto}
    .content{position:relative;z-index:1;height:100%;display:flex;flex-direction:column}
    .bill-watermark{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;z-index:2;overflow:hidden}
    .bill-watermark span{display:block;flex-shrink:0;width:${wmWidth}mm;text-align:center;white-space:nowrap;font-size:${wmFont.toFixed(2)}pt;line-height:1;font-weight:700;color:rgba(60,65,75,0.09);transform:rotate(${wmAngle}deg)}
    .bill-watermark img{display:block;max-width:130mm;max-height:130mm;width:auto;height:auto;object-fit:contain;opacity:0.09;transform:rotate(${wmAngle}deg)}
    .heading,.doc-title,.meta,.party,.bottom{flex-shrink:0}
    .heading{display:flex;align-items:center;gap:3mm;border-bottom:0.6pt solid #6684aa;padding-bottom:2mm;margin-bottom:2mm}
    .logo{width:15mm;height:15mm;object-fit:contain}
    .company h1{margin:0 0 0.5mm;font-size:14pt;color:#000}
    .company p{margin:0;line-height:1.35;font-size:7.5pt}
    .doc-title{text-align:center;font-size:13pt;font-weight:700;letter-spacing:1px;margin:2mm 0 3mm}
    .meta{display:grid;grid-template-columns:repeat(3,1fr);border-top:0.5pt solid #adc3df;border-left:0.5pt solid #adc3df;margin-bottom:3mm}
    .meta div{border-right:0.5pt solid #adc3df;border-bottom:0.5pt solid #adc3df;padding:1.2mm 2mm;line-height:1.4;overflow-wrap:anywhere}
    .meta b{color:#2d5384}
    .party{display:grid;grid-template-columns:1fr 1fr;border:0.5pt solid #adc3df;margin-bottom:3mm}
    .party > div{padding:1.5mm 2mm;line-height:1.45;overflow-wrap:anywhere}
    .party > div + div{border-left:0.5pt solid #adc3df}
    .party .ttl{font-weight:700;color:#2d5384;margin-bottom:0.5mm}
    .item-area{flex:1 1 auto;min-height:0;display:flex;flex-direction:column}
    table.items{flex:1 1 auto;width:100%;height:100%;border-collapse:collapse;table-layout:fixed;font-size:9pt}
    .items th{background:#e4edf7;color:#000;border:0.5pt solid #adc3df;padding:1.5mm 2mm;font-size:8.5pt}
    .items thead tr{height:6.5mm}
    .items td{border-left:0.5pt solid #adc3df;border-right:0.5pt solid #adc3df;border-top:none;border-bottom:none;padding:1.3mm 2mm;text-align:center;overflow-wrap:anywhere;vertical-align:top}
    .items tr.item{height:${ROW_MM}mm}
    .items td.name{text-align:left;font-weight:700}
    .items td.name .sub{font-weight:400;font-size:7.5pt;color:#333;margin-top:0.6mm;padding-left:3mm;line-height:1.3}
    .items td.name .sub.inv{color:#2d5384}
    .items td.name .tag{display:inline-block;margin-left:2mm;font-size:6.5pt;font-weight:700;color:#86198f;border:0.5pt solid #d8a5dd;background:#fdf4ff;border-radius:1mm;padding:0 1.2mm;vertical-align:middle}
    .items td.qty{font-weight:700}
    .items tr.filler{height:auto}
    .items tr.filler td{padding:0;height:auto}
    .items tfoot tr{height:6.5mm}
    .items tfoot td{border:0.5pt solid #adc3df;vertical-align:middle}
    .items tfoot .total td{background:#e4edf7;font-weight:700}
    .items tfoot .continued td{background:#e4edf7;font-size:8pt;font-style:italic}
    .bottom{margin-top:auto;padding-top:2mm}
    .note{margin-top:2mm;font-size:7.5pt;font-style:italic}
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

export const generateRunningSheetHTML = ({ storedata = {}, result = {} }) => {
  const orders = result.orders || [];
  const rows = buildRows(orders, true);
  const when = toDate(result.deliveredAt);

  const isInvoiceSheet =
    result.source === "invoice" ||
    (orders.length > 0 && orders.every((o) => !o.orderNumber));

  const refText = orders
    .map((o) => {
      const ref = (isInvoiceSheet ? o.invoiceNumber : o.orderNumber) || "-";
      const addr = String(o.deliveryAddress || "").trim();
      return `${ref}${o.customerName ? ` (${o.customerName})` : ""}${addr ? ` - Delivery: ${addr}` : ""}`;
    })
    .join(" | ");

  const metaCells = [
    ...(result.sheetNumber
      ? [{ label: "Sheet No", value: result.sheetNumber }]
      : []),
    { label: "Delivery Date", value: format(when, "dd-MMM-yyyy") },
    { label: "Delivery Time", value: format(when, "hh:mm a") },
    { label: "Vehicle No", value: result.lorryNumber || "-" },
    { label: "Delivered By", value: result.deliveredBy || "-" },
    {
      label: "Phone",
      value: result.deliveredByPhone || "-",
      span: result.sheetNumber ? 1 : 2,
    },
    {
      label: `${isInvoiceSheet ? "Invoices" : "Orders"} (${orders.length})`,
      value: refText || "-",
      span: 3,
    },
  ];

  return renderDocument({
    storedata,
    rows,
    title: "LOADING SHEET",
    docTitle: "Loading Sheet",
    metaCells,
    signs: ["Delivered By", "Received By", "Authorized Signatory"],
  });
};

// ================= DELIVERY CHALLAN =================
export const generateChallanHTML = ({ storedata = {}, challan = {} }) => {
  const rows = buildRows([{ items: challan.items || [] }], false);
  const when = toDate(challan.challanDate || challan.createdAt);

  const metaCells = [
    { label: "Challan No", value: challan.challanNumber || "-" },
    { label: "Challan Date", value: format(when, "dd-MMM-yyyy") },
    { label: "Invoice No", value: challan.invoiceNumber || "-" },
    ...(challan.orderNumber
      ? [{ label: "Order No", value: challan.orderNumber }]
      : []),
    { label: "Vehicle No", value: challan.lorryNumber || "-" },
    { label: "Delivered By", value: challan.deliveredBy || "-" },
    {
      label: "Phone",
      value: challan.deliveredByPhone || "-",
      span: challan.orderNumber ? 3 : 1,
    },
  ];

  const custAddress = String(challan.customerAddress || "").trim();
  const delivAddress = String(challan.deliveryAddress || "").trim();
  const showRight = Boolean(delivAddress || challan.remarks);

  const partyHTML = `<div class="party"${showRight ? "" : ' style="grid-template-columns:1fr"'}>
    <div>
      <div class="ttl">Consignee (Bill To)</div>
      <div><b>${esc(challan.customerName || "Cash Customer")}</b></div>
      ${challan.customerMobile ? `<div>Mobile: ${esc(challan.customerMobile)}</div>` : ""}
      ${challan.customerGstNumber ? `<div>GSTIN: ${esc(challan.customerGstNumber)}</div>` : ""}
      ${custAddress ? `<div>${esc(custAddress)}</div>` : ""}
    </div>
    ${
      showRight
        ? `<div>
      ${delivAddress ? `<div class="ttl">Delivery Address</div><div>${esc(delivAddress)}</div>` : ""}
      ${challan.remarks ? `<div style="margin-top:1mm"><b>Remarks:</b> ${esc(challan.remarks)}</div>` : ""}
    </div>`
        : ""
    }
  </div>`;

  const longest = Math.max(custAddress.length, delivAddress.length);
  const partyMm = PARTY_MM + Math.max(0, Math.ceil(longest / 50) - 1) * 4;

  return renderDocument({
    storedata,
    rows,
    title: "DELIVERY CHALLAN",
    docTitle: `Challan ${challan.challanNumber || ""}`,
    metaCells,
    partyHTML,
    partyMm,
    showHsn: true,
    note: "Received the above goods in good condition.",
    signs: ["Delivered By", "Receiver's Signature", "Authorized Signatory"],
  });
};
