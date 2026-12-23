import { format } from "date-fns";

export const isValidObjectId = (id) =>
  /^[0-9a-fA-F]{24}$/.test(String(id || ""));

// stored "2026-12-31T00:00:00Z" → "2026-12-31" (for <input type="date">)
export const toDateInput = (d) => {
  if (!d) return "";
  const x = new Date(d);
  return isNaN(x.getTime()) ? "" : x.toISOString().slice(0, 10);
};

export const todayInput = () => format(new Date(), "yyyy-MM-dd");

export const formatDate = (d) =>
  d
    ? new Date(d).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "-";

// negative = expired, 0 = expires today
export const daysUntil = (d) => {
  if (!d) return null;
  const t = new Date();
  t.setHours(0, 0, 0, 0);
  return Math.floor((new Date(d) - t) / 86400000);
};

export const normalizeDate = (v) => {
  if (!v) return null;
  const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
};

// kamponokkhe ekta letter / digit thakte hobe ("--" cholbe na)
export const isValidBatchNo = (v) => /[A-Za-z0-9]/.test(String(v || "").trim());

export const BATCH_NO_FORMAT_MSG =
  "Batch number must contain at least one letter (A-Z) or digit (0-9)";

export const productSaleFields = (p) => {
  const isPct = p?.discountType === "percentage";
  return {
    sellingPrice: Number(p?.sellingPrice || 0),
    isTaxInclusive: Boolean(p?.isTaxInclusive),
    gstRate: Number(p?.gstRate || 0),
    mrp: Number(p?.mrp || 0),
    discountType: isPct ? "percent" : "amount",
    discount: Number((isPct ? p?.discountPercentage : p?.discountPrice) || 0),
  };
};

export const batchSaleFields = (b) => {
  if (!b) return {};
  const out = {};
  if (b.sellingPrice != null) {
    out.sellingPrice = Number(b.sellingPrice);
    out.isTaxInclusive = Boolean(b.isTaxInclusive);
  }
  if (b.gstRate != null) out.gstRate = Number(b.gstRate);
  if (Number(b.mrp) > 0) out.mrp = Number(b.mrp);
  if (
    b.sellingPrice != null ||
    b.discountPrice > 0 ||
    b.discountPercentage > 0
  ) {
    const isPct = b.discountType === "percentage";
    out.discountType = isPct ? "percent" : "amount";
    out.discount = Number(
      (isPct ? b.discountPercentage : b.discountPrice) || 0,
    );
  }
  return out;
};
