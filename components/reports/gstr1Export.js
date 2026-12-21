import * as XLSX from "xlsx";

const num = (v) => Number(v || 0);
const r2 = (v) => Math.round((num(v) + Number.EPSILON) * 100) / 100;
const r3 = (v) => Math.round((num(v) + Number.EPSILON) * 1000) / 1000;
const sum = (arr, k) => r2(arr.reduce((s, x) => s + num(x[k]), 0));

export const GSTIN_REGEX = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
export const isValidGstin = (v) =>
  GSTIN_REGEX.test(String(v || "").trim().toUpperCase());

const B2CL_LIMIT = 100000;

const STATES = {
  "01": "Jammu & Kashmir", "02": "Himachal Pradesh", "03": "Punjab",
  "04": "Chandigarh", "05": "Uttarakhand", "06": "Haryana", "07": "Delhi",
  "08": "Rajasthan", "09": "Uttar Pradesh", 10: "Bihar", 11: "Sikkim",
  12: "Arunachal Pradesh", 13: "Nagaland", 14: "Manipur", 15: "Mizoram",
  16: "Tripura", 17: "Meghalaya", 18: "Assam", 19: "West Bengal",
  20: "Jharkhand", 21: "Odisha", 22: "Chhattisgarh", 23: "Madhya Pradesh",
  24: "Gujarat", 26: "Dadra & Nagar Haveli and Daman & Diu",
  27: "Maharashtra", 29: "Karnataka", 30: "Goa", 31: "Lakshadweep",
  32: "Kerala", 33: "Tamil Nadu", 34: "Puducherry",
  35: "Andaman & Nicobar Islands", 36: "Telangana", 37: "Andhra Pradesh",
  38: "Ladakh", 97: "Other Territory",
};
const posLabel = (c) => (c ? `${c}-${STATES[c] || ""}` : "");

const UQC = {
  piece: "PCS-PIECES", pieces: "PCS-PIECES", pcs: "PCS-PIECES",
  box: "BOX-BOX", carton: "CTN-CARTONS", kg: "KGS-KILOGRAMS",
  kgs: "KGS-KILOGRAMS", gm: "GMS-GRAMMES", gram: "GMS-GRAMMES",
  meter: "MTR-METERS", mtr: "MTR-METERS", dozen: "DOZ-DOZENS",
  pair: "PRS-PAIRS", set: "SET-SETS", bottle: "BTL-BOTTLES",
  packet: "PAC-PACKS", bag: "BAG-BAGS",
};
const toUqc = (u) => UQC[String(u || "").trim().toLowerCase()] || "OTH-OTHERS";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July",
  "August", "September", "October", "November", "December"];

// IST date → dd-mm-yyyy
const jsonDate = (d) => {
  const x = new Date(d);
  return isNaN(x)
    ? ""
    : x.toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata" }).replace(/\//g, "-");
};
// dd-mm-yyyy → dd-Mmm-yyyy
const sheetDate = (s) => {
  if (!s) return "";
  const [d, m, y] = s.split("-");
  return `${d}-${MONTHS[m - 1].slice(0, 3)}-${y}`;
};

const groupSum = (lines, keyFn, baseFn) => {
  const map = new Map();
  lines.forEach((l) => {
    const key = keyFn(l);
    if (!map.has(key))
      map.set(key, { ...baseFn(l), qty: 0, txval: 0, iamt: 0, camt: 0, samt: 0 });
    const a = map.get(key);
    a.qty += l.qty;
    a.txval += l.txval;
    a.iamt += l.iamt;
    a.camt += l.camt;
    a.samt += l.samt;
  });
  return [...map.values()].map((a) => ({
    ...a,
    qty: r3(a.qty),
    txval: r2(a.txval),
    iamt: r2(a.iamt),
    camt: r2(a.camt),
    samt: r2(a.samt),
  }));
};

const byRate = (lines) => groupSum(lines, (l) => l.rt, (l) => ({ rt: l.rt }));

const hsnRows = (lines) =>
  groupSum(
    lines.filter((l) => l.hsn),
    (l) => `${l.hsn}|${l.uqc}|${l.rt}`,
    (l) => ({ hsn: l.hsn, desc: l.name, uqc: l.uqc, rt: l.rt }),
  );

const itemRows = (lines) =>
  groupSum(
    lines,
    (l) => `${l.name}|${l.hsn}|${l.uqc}|${l.rt}`,
    (l) => ({ hsn: l.hsn, desc: l.name, uqc: l.uqc, rt: l.rt }),
  );

// ── page-er rows theke GSTR data ─────────────────────────────────────
export const buildModel = (rows, storeGstin, gstType) => {
  const own = String(storeGstin || "").trim().toUpperCase();
  const ownState = own.slice(0, 2);
  const isSales = gstType === "sales";
  const invoices = [];
  const issues = [];

  rows.forEach((r) => {
    if (r.isFirst) {
      const raw = String(r.partyGst || "").trim().toUpperCase();
      const ctin = isValidGstin(raw) ? raw : "";
      const inum = String(r.invoiceNo ?? "");
      const inter = !!r.isIgst || r.igst > 0;
      let pos = ownState;
      if (isSales) pos = ctin ? ctin.slice(0, 2) : r.pos || (inter ? "" : ownState);

      if (isSales) {
        if (raw && raw !== "-" && !ctin) issues.push(`${inum}: customer GSTIN bhul`);
        if (!pos) issues.push(`${inum}: Place of Supply jana nei`);
        else if (inter !== (pos !== ownState))
          issues.push(`${inum}: state ar tax type (IGST/CGST) milche na`);
        if (inum.length > 16) issues.push(`${inum}: invoice no 16 character-er beshi`);
      }

      invoices.push({
        inum,
        idt: jsonDate(r.date),
        val: r2(r.invoiceAmount),
        ctin,
        name: r.partyName || "",
        pos,
        inter,
        lines: [],
      });
    }

    const inv = invoices[invoices.length - 1];
    const hsn = String(r.hsn || "").trim().replace(/^-$/, "");
    if (isSales && !hsn) issues.push(`${inv.inum}: "${r.item}" er HSN nei`);
    const service = hsn.startsWith("99");

    inv.lines.push({
      name: r.item || "",
      hsn,
      uqc: service ? "NA" : toUqc(r.unit),
      qty: service ? 0 : num(r.quantity),
      rt: num(r.gstRate) || r2(r.cgstPct + r.sgstPct + r.igstPct),
      txval: num(r.taxableValue),
      iamt: num(r.igst),
      camt: num(r.cgst),
      samt: num(r.sgst),
    });
  });

  const taxed = (inv) => byRate(inv.lines.filter((l) => l.rt > 0));
  const withTax = invoices.map((i) => ({ ...i, rates: taxed(i) }));

  const b2b = withTax.filter((i) => i.ctin && i.rates.length);
  const unreg = withTax.filter((i) => !i.ctin);
  const isLarge = (i) => i.inter && i.val > B2CL_LIMIT;
  const b2cl = unreg.filter((i) => isLarge(i) && i.rates.length);

  const b2cs = groupSum(
    unreg
      .filter((i) => !isLarge(i))
      .flatMap((i) =>
        i.lines
          .filter((l) => l.rt > 0)
          .map((l) => ({ ...l, pos: i.pos, inter: i.inter })),
      ),
    (l) => `${l.pos}|${l.rt}|${l.inter}`,
    (l) => ({ pos: l.pos, rt: l.rt, inter: l.inter }),
  );

  // Table 8: 0% supply
  const nil = [
    ["INTRB2B", "Inter-State supplies to registered persons", true, true],
    ["INTRAB2B", "Intra-State supplies to registered persons", false, true],
    ["INTRB2C", "Inter-State supplies to unregistered persons", true, false],
    ["INTRAB2C", "Intra-State supplies to unregistered persons", false, false],
  ].map(([code, label, inter, reg]) => ({
    code,
    label,
    amt: r2(
      invoices
        .filter((i) => i.inter === inter && !!i.ctin === reg)
        .flatMap((i) => i.lines)
        .filter((l) => !l.rt)
        .reduce((s, l) => s + l.txval, 0),
    ),
  }));

  const linesOf = (list) => list.flatMap((i) => i.lines);

  // Table 13: protiti series (prefix) alada
  const series = new Map();
  invoices.forEach((i) => {
    const prefix = i.inum.replace(/\d+$/, "");
    if (!series.has(prefix)) series.set(prefix, []);
    series.get(prefix).push(i.inum);
  });
  const docs = [...series.values()].map((list) => {
    list.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    return { from: list[0], to: list[list.length - 1], total: list.length };
  });

  return {
    gstin: own,
    invoices: withTax,
    b2b,
    b2cl,
    b2cs,
    nil,
    docs,
    hsnB2b: hsnRows(linesOf(invoices.filter((i) => i.ctin))),
    hsnB2c: hsnRows(linesOf(unreg)),
    items: itemRows(linesOf(invoices)),
    issues: [...new Set(issues)],
  };
};

// ── Excel sheets ─────────────────────────────────────────────────────
export const mainSheet = (m, { start, end, storeName }) => {
  const head = [
    ["From Year", start.getFullYear(), "To Year", end.getFullYear()],
    ["From Month", MONTHS[start.getMonth()], "To Month", MONTHS[end.getMonth()]],
    [],
    ["1.GSTIN:", m.gstin],
    ["2.(a)Legal name of the registered person:", storeName],
    ["   (b)Trade name, if any", storeName],
    ["3.(a)Aggregate Turnover in the preceeding Financial Year:"],
    ["   (b)Aggregate Turnover - April to June, 2017:"],
    [],
    ["GSTIN/UIN No.", "Party Name", "Transaction Type", "Invoice", "", "", "Rate",
      "CESS Rate", "Taxable Value", "Reverse Charge", "Amount", "", "", "",
      "Place Of Supply"],
    ["GSTIN/UIN No.", "Party Name", "Transaction Type", "No.", "Date", "Value",
      "Rate", "CESS Rate", "Taxable Value", "Reverse Charge", "Integrated Tax",
      "Central Tax", "State/UT Tax", "CESS", "Place Of Supply"],
  ];
  const body = m.invoices.flatMap((i) =>
    byRate(i.lines).map((a) => [
      i.ctin, i.name, "Sale", i.inum, sheetDate(i.idt), i.val, a.rt, 0,
      a.txval, "N", a.iamt, a.camt, a.samt, 0, posLabel(i.pos),
    ]),
  );
  const all = m.invoices.flatMap((i) => i.lines);
  const total = ["Totals", "", "", "", "", sum(m.invoices, "val"), "", "",
    sum(all, "txval"), "", sum(all, "iamt"), sum(all, "camt"), sum(all, "samt"), 0, ""];
  return [...head, ...body, [], total];
};

const hsnSheet = (title, rows) => {
  const value = (a) => r2(a.txval + a.iamt + a.camt + a.samt);
  return [
    [title],
    ["No. of HSN", "", "", "", "Total Value", "", "Total Taxable Value",
      "Total Integrated Tax", "Total Central Tax", "Total State/UT Tax", "Total Cess"],
    [new Set(rows.map((a) => a.hsn).filter(Boolean)).size, "", "", "",
      r2(rows.reduce((s, a) => s + value(a), 0)), "", sum(rows, "txval"),
      sum(rows, "iamt"), sum(rows, "camt"), sum(rows, "samt"), 0],
    ["HSN", "Description", "UQC", "Total Quantity", "Total Value", "Rate",
      "Taxable Value", "Integrated Tax Amount", "Central Tax Amount",
      "State/UT Tax Amount", "Cess Amount"],
    ...rows.map((a) => [a.hsn, a.desc, a.uqc, a.qty, value(a), a.rt, a.txval,
      a.iamt, a.camt, a.samt, 0]),
  ];
};

const merge = (r1, c1, r2_, c2) => ({ s: { r: r1, c: c1 }, e: { r: r2_, c: c2 } });

const addSheet = (wb, name, aoa, merges) => {
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const cols = Math.max(...aoa.map((r) => r.length));
  ws["!cols"] = Array.from({ length: cols }, () => ({ wch: 20 }));
  if (merges) ws["!merges"] = merges;
  XLSX.utils.book_append_sheet(wb, ws, name);
};

const mainMerges = [
  merge(9, 3, 9, 5),
  merge(9, 10, 9, 13),
  ...[0, 1, 2, 6, 7, 8, 9, 14].map((c) => merge(9, c, 10, c)),
];

export const buildSalesWorkbook = (m, meta) => {
  const wb = XLSX.utils.book_new();
  addSheet(wb, "GSTR1 Report", mainSheet(m, meta), mainMerges);

  const b2bRows = m.b2b.flatMap((i) => i.rates);
  addSheet(wb, "b2b,sez,de", [
    ["Summary For B2B, SEZ, DE (4A, 4B, 6B, 6C)"],
    ["No. of Recipients", "", "No. of Invoices", "", "Total Invoice Value", "", "",
      "", "", "", "", "Total Taxable Value", "Total Cess"],
    [new Set(m.b2b.map((i) => i.ctin)).size, "", m.b2b.length, "",
      sum(m.b2b, "val"), "", "", "", "", "", "", sum(b2bRows, "txval"), 0],
    ["GSTIN/UIN of Recipient", "Receiver Name", "Invoice Number", "Invoice date",
      "Invoice Value", "Place Of Supply", "Reverse Charge",
      "Applicable % of Tax Rate", "Invoice Type", "E-Commerce GSTIN", "Rate",
      "Taxable Value", "Cess Amount"],
    ...m.b2b.flatMap((i) =>
      i.rates.map((a) => [i.ctin, i.name, i.inum, sheetDate(i.idt), i.val,
        posLabel(i.pos), "N", "", "Regular B2B", "", a.rt, a.txval, 0]),
    ),
  ]);

  addSheet(wb, "b2cl", [
    ["Summary For B2CL(5)"],
    ["No. of Invoices", "", "Total Invoice Value", "", "", "",
      "Total Taxable Value", "Total Cess"],
    [m.b2cl.length, "", sum(m.b2cl, "val"), "", "", "",
      sum(m.b2cl.flatMap((i) => i.rates), "txval"), 0],
    ["Invoice Number", "Invoice date", "Invoice Value", "Place Of Supply",
      "Applicable % of Tax Rate", "Rate", "Taxable Value", "Cess Amount",
      "E-Commerce GSTIN"],
    ...m.b2cl.flatMap((i) =>
      i.rates.map((a) => [i.inum, sheetDate(i.idt), i.val, posLabel(i.pos), "",
        a.rt, a.txval, 0, ""]),
    ),
  ]);

  addSheet(wb, "b2cs", [
    ["Summary For B2CS(7)"],
    ["", "", "", "", "Total Taxable Value", "Total Cess"],
    ["", "", "", "", sum(m.b2cs, "txval"), 0],
    ["Type", "Place Of Supply", "Applicable % of Tax Rate", "Rate",
      "Taxable Value", "Cess Amount", "E-Commerce GSTIN"],
    ...m.b2cs.map((a) => ["OE", posLabel(a.pos), "", a.rt, a.txval, 0, ""]),
  ]);

  // Ei section gulor data app-e nei, tai shudhu header
  addSheet(wb, "cdnr", [
    ["Summary For CDNR(9B)"],
    ["No. of Recipients", "No. of Notes", "", "", "", "", "", "Total Note Value",
      "", "", "Total Taxable Value", "Total Cess"],
    [0, 0, "", "", "", "", "", 0, "", "", 0, 0],
    ["GSTIN/UIN of Recipient", "Receiver Name", "Note Number", "Note Date",
      "Note Type", "Place Of Supply", "Reverse Charge", "Note Supply Type",
      "Note Value", "Applicable % of Tax Rate", "Rate", "Taxable Value",
      "Cess Amount"],
  ]);
  addSheet(wb, "cdnur", [
    ["Summary For CDNUR(9B)"],
    ["", "No. of Notes/Vouchers", "", "", "", "Total Note Value", "", "",
      "Total Taxable Value", "Total Cess"],
    ["", 0, "", "", "", 0, "", "", 0, 0],
    ["UR Type", "Note Number", "Note Date", "Note Type", "Place Of Supply",
      "Note Value", "Applicable % of Tax Rate", "Rate", "Taxable Value",
      "Cess Amount"],
  ]);
  addSheet(wb, "exp", [
    ["Summary For EXP(6)"],
    ["", "No. of Invoices", "", "Total Invoice Value", "", "No. of Shipping Bill",
      "", "", "Total Taxable Value"],
    [],
    ["Export Type", "Invoice Number", "Invoice date", "Invoice Value",
      "Port Code", "Shipping Bill Number", "Shipping Bill Date", "Rate",
      "Taxable Value"],
  ]);
  [
    ["at", "Summary For Advance Received(11B)", "Received"],
    ["atadj", "Summary For Advance Adjusted(11B)", "Adjusted"],
  ].forEach(([name, title, word]) =>
    addSheet(wb, name, [
      [title],
      ["", "", "", `Total Advance ${word}`, "Total Cess"],
      [],
      ["Place Of Supply", "Applicable % of Tax Rate", "Rate",
        `Gross Advance ${word}`, "Cess Amount"],
    ]),
  );

  addSheet(wb, "exemp", [
    ["Summary For Nil rated, exempted and non GST outward supplies (8)"],
    ["", "Total Nil Rated Supplies", "Total Exempted Supplies",
      "Total Non-GST Supplies"],
    ["", sum(m.nil, "amt"), 0, 0],
    ["Description", "Nil Rated Supplies",
      "Exempted(other than nil rated/non GST supply)", "Non-GST Supplies"],
    [],
    ...m.nil.map((n) => [n.label, n.amt, 0, 0]),
  ]);

  addSheet(wb, "hsn(b2b)", hsnSheet("Summary For HSN(12)", m.hsnB2b));
  addSheet(wb, "hsn(b2c)", hsnSheet("Summary For HSN(12)", m.hsnB2c));

  const total = m.docs.reduce((s, d) => s + d.total, 0);
  addSheet(wb, "docs", [
    ["Summary of documents issued during the tax period (13)"],
    ["", "", "", "Total Number", "Total Cancelled"],
    ["", "", "", total, 0],
    ["Nature of Document", "Sr. No. From", "Sr. No. To", "Total Number", "Cancelled"],
    ...m.docs.map((d) => ["Invoices for outward supply", d.from, d.to, d.total, 0]),
  ]);

  addSheet(wb, "itemWiseSale", hsnSheet("Summary For HSN(12)", m.items));
  addSheet(wb, "itemWiseSaleReturn", hsnSheet("Summary For HSN(12)", []));
  addSheet(wb, "itemSummary", hsnSheet("Summary For HSN(12)", m.items));
  return wb;
};

export const buildPurchaseWorkbook = (m, meta) => {
  const wb = XLSX.utils.book_new();
  const aoa = mainSheet(m, meta).map((row) =>
    row.map((v) => (v === "Sale" ? "Purchase" : v)),
  );
  addSheet(wb, "Purchase Report", aoa, mainMerges);
  return wb;
};

// ── GSTR-1 JSON ──────────────────────────────────────────────────────
const tax = (a, inter) => ({
  txval: a.txval,
  ...(inter ? { iamt: a.iamt } : { camt: a.camt, samt: a.samt }),
  csamt: 0,
});

const invNode = (i) => ({
  inum: i.inum,
  idt: i.idt,
  val: i.val,
  itms: i.rates.map((a, n) => ({
    num: n + 1,
    itm_det: { rt: a.rt, ...tax(a, i.inter) },
  })),
});

const groupInv = (list, key, mapFn) =>
  [...new Set(list.map((i) => i[key]))].map((k) => ({
    [key]: k,
    inv: list.filter((i) => i[key] === k).map(mapFn),
  }));

const hsnJson = (rows) =>
  rows.map((a, n) => ({
    num: n + 1,
    hsn_sc: a.hsn,
    desc: a.desc.slice(0, 30),
    uqc: a.uqc.split("-")[0],
    qty: a.qty,
    rt: a.rt,
    txval: a.txval,
    iamt: a.iamt,
    camt: a.camt,
    samt: a.samt,
    csamt: 0,
  }));

export const buildGstr1Json = (m, fp) => {
  const out = { gstin: m.gstin, fp, version: "GST2.2", hash: "hash" };

  if (m.b2b.length)
    out.b2b = groupInv(m.b2b, "ctin", (i) => ({
      ...invNode(i),
      pos: i.pos,
      rchrg: "N",
      inv_typ: "R",
    }));
  if (m.b2cl.length) out.b2cl = groupInv(m.b2cl, "pos", invNode);
  if (m.b2cs.length)
    out.b2cs = m.b2cs.map((a) => ({
      sply_ty: a.inter ? "INTER" : "INTRA",
      typ: "OE",
      pos: a.pos,
      rt: a.rt,
      ...tax(a, a.inter),
    }));

  const nil = m.nil.filter((n) => n.amt);
  if (nil.length)
    out.nil = {
      inv: nil.map((n) => ({
        sply_ty: n.code,
        nil_amt: n.amt,
        expt_amt: 0,
        ngsup_amt: 0,
      })),
    };

  const hsn = {};
  if (m.hsnB2b.length) hsn.hsn_b2b = hsnJson(m.hsnB2b);
  if (m.hsnB2c.length) hsn.hsn_b2c = hsnJson(m.hsnB2c);
  if (Object.keys(hsn).length) out.hsn = hsn;

  if (m.docs.length)
    out.doc_issue = {
      doc_det: [
        {
          doc_num: 1,
          docs: m.docs.map((d, n) => ({
            num: n + 1,
            from: d.from,
            to: d.to,
            totnum: d.total,
            cancel: 0,
            net_issue: d.total,
          })),
        },
      ],
    };

  return out;
};