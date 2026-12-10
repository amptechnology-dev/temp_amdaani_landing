import { format } from "date-fns";

export const isValidObjectId = (id) => /^[0-9a-fA-F]{24}$/.test(String(id || ""));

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