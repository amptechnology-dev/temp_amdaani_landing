// Backend er errors[].message ke prothome dekhabe, "Duplicate key" er moto generic message na
export const getApiErrorMessages = (err, fallback = "Something went wrong") => {
  const data = err?.response?.data || err?.data || err;
  const msgs = (Array.isArray(data?.errors) ? data.errors : [])
    .map((e) => e?.message)
    .filter(Boolean);

  if (msgs.length) return msgs;
  return [data?.message || err?.message || fallback];
};

export const showApiError = (toast, err, fallback) => {
  getApiErrorMessages(err, fallback).forEach((m) => toast.error(m));
};