"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { format } from "date-fns";
import { Loader2, FileCheck, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import api from "../../utils/api";
import indianStatesData from "../../src/assets/data/states.json";

const INDIAN_STATES = indianStatesData?.states || [];

const TRANSPORT_MODES = [
  { value: 1, label: "Road" },
  { value: 2, label: "Rail" },
  { value: 3, label: "Air" },
  { value: 4, label: "Ship" },
];

const CANCEL_REASONS = [
  { value: 1, label: "Duplicate" },
  { value: 2, label: "Order Cancelled" },
  { value: 3, label: "Data Entry Mistake" },
  { value: 4, label: "Others" },
];

const VEHICLE_REASONS = [
  { value: 1, label: "Breakdown" },
  { value: 2, label: "Transhipment" },
  { value: 3, label: "Others" },
];

const emptyForm = {
  toGstin: "",
  toName: "",
  toAddr1: "",
  toPlace: "",
  toPincode: "",
  toState: "",
  transMode: 1,
  transDistance: "",
  vehicleNo: "",
  vehicleType: "R",
  transporterId: "",
  transporterName: "",
  transDocNo: "",
  transDocDate: "",
};

const emptyVehicle = {
  vehicleNo: "",
  vehicleType: "R",
  reasonCode: 3,
  remarks: "",
  fromPlace: "",
  fromState: "",
};

const inputCls =
  "w-full h-9 px-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400 bg-white";

const getErr = (err, fallback) => {
  const data = err?.response?.data || err?.data || err;
  const msgs = (Array.isArray(data?.errors) ? data.errors : [])
    .map((e) => e?.message)
    .filter(Boolean);
  if (msgs.length) return msgs.join(" • ");
  return data?.message || err?.message || fallback;
};

function Field({ label, children, className = "" }) {
  return (
    <div className={className}>
      <label className="text-xs font-medium text-slate-500 mb-1 block">
        {label}
      </label>
      {children}
    </div>
  );
}

function StateSelect({ value, onChange }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={inputCls}
    >
      <option value="">Select state</option>
      {INDIAN_STATES.map((s) => (
        <option key={s.id || s.name} value={s.name}>
          {s.name}
        </option>
      ))}
    </select>
  );
}

export default function EwayBillDialog({ open, onClose, invoiceId, onChanged }) {
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState(null);
  const [tab, setTab] = useState("generate"); // generate | manual
  const [panel, setPanel] = useState("view"); // view | vehicle | cancel
  const [form, setForm] = useState(emptyForm);
  const [manual, setManual] = useState({
    ewayBillNo: "",
    validUpto: "",
    vehicleNo: "",
  });
  const [veh, setVeh] = useState(emptyVehicle);
  const [cancel, setCancel] = useState({ reasonCode: 3, remarks: "" });
  const [creds, setCreds] = useState({ username: "", password: "" });

  const setF = (k) => (e) => setForm((p) => ({ ...p, [k]: e.target.value }));

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/invoice/id/${invoiceId}/eway-bill/prefill`);
      const data = res?.data;
      setInfo(data);
      setForm((p) => ({ ...p, ...(data?.defaults || {}) }));
    } catch (err) {
      toast.error(getErr(err, "Failed to load E-way bill details"));
      onClose();
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open || !invoiceId) return;
    setPanel("view");
    setTab("generate");
    setForm(emptyForm);
    setManual({ ewayBillNo: "", validUpto: "", vehicleNo: "" });
    setVeh(emptyVehicle);
    setCancel({ reasonCode: 3, remarks: "" });
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, invoiceId]);

  const run = async (fn, successMsg) => {
    setBusy(true);
    try {
      const res = await fn();
      toast.success(successMsg);
      onChanged?.(res?.data);
      setPanel("view");
      await load();
    } catch (err) {
      toast.error(getErr(err, "Request failed"));
    } finally {
      setBusy(false);
    }
  };

  const base = `/invoice/id/${invoiceId}/eway-bill`;

  const handleGenerate = () =>
    run(
      () =>
        api.post(base, {
          ...form,
          transMode: Number(form.transMode),
          transDistance: Number(form.transDistance) || 0,
          transDocDate: form.transDocDate || null,
        }),
      "E-way bill generated",
    );

  const handleManual = () =>
    run(
      () =>
        api.post(`${base}/manual`, {
          ...manual,
          validUpto: manual.validUpto || null,
        }),
      "E-way bill saved",
    );

  const handleVehicle = () =>
    run(
      () => api.put(`${base}/vehicle`, { ...veh, reasonCode: Number(veh.reasonCode) }),
      "Vehicle updated",
    );

  const handleCancel = () =>
    run(
      () => api.put(`${base}/cancel`, { ...cancel, reasonCode: Number(cancel.reasonCode) }),
      "E-way bill cancelled",
    );

  const handleSaveCreds = async () => {
    setBusy(true);
    try {
      await api.put("/invoice/eway-bill/credentials", creds);
      toast.success("Credentials saved");
      setCreds({ username: "", password: "" });
      await load();
    } catch (err) {
      toast.error(getErr(err, "Failed to save credentials"));
    } finally {
      setBusy(false);
    }
  };

  const eb = info?.ewayBill;
  const isActive = eb?.status === "active";
  const needCreds =
    info && info.providerMode === "live" && !info.credentialsConfigured;

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileCheck className="w-5 h-5 text-blue-600" />
            E-way Bill
            {info?.providerMode === "mock" && (
              <span className="text-[10px] font-semibold bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full">
                TEST MODE
              </span>
            )}
          </DialogTitle>
        </DialogHeader>

        {loading || !info ? (
          <div className="flex items-center justify-center py-12 text-slate-400">
            <Loader2 className="w-5 h-5 animate-spin mr-2" />
            Loading...
          </div>
        ) : (
          <div className="space-y-4">
            {/* Value notice */}
            <div
              className={`flex items-start gap-2 rounded-lg px-3 py-2 text-sm border ${
                info.isRequired
                  ? "bg-amber-50 border-amber-200 text-amber-800"
                  : "bg-slate-50 border-slate-200 text-slate-600"
              }`}
            >
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>
                Invoice value ₹{Number(info.invoiceValue).toFixed(2)}.{" "}
                {info.isRequired
                  ? `E-way bill is mandatory for goods movement above ₹${info.minValue}.`
                  : `E-way bill is optional below ₹${info.minValue}.`}
              </span>
            </div>

            {/* ============ ACTIVE VIEW ============ */}
            {isActive && (
              <>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-1.5 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">E-way Bill No</span>
                    <span className="font-bold text-emerald-700 text-base tracking-wide">
                      {eb.ewayBillNo}
                    </span>
                  </div>
                  {eb.generatedAt && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">Generated</span>
                      <span>{format(new Date(eb.generatedAt), "dd MMM yyyy, hh:mm a")}</span>
                    </div>
                  )}
                  {eb.validUpto && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">Valid Upto</span>
                      <span>{format(new Date(eb.validUpto), "dd MMM yyyy, hh:mm a")}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-slate-500">Vehicle</span>
                    <span>{eb.vehicleNo || "-"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Source</span>
                    <span className="capitalize">{eb.source}</span>
                  </div>
                </div>

                {panel === "view" && (
                  <div className="flex gap-2">
                    <Button variant="outline" onClick={() => setPanel("vehicle")}>
                      Update Vehicle
                    </Button>
                    <Button
                      variant="outline"
                      className="text-red-600 border-red-200 hover:bg-red-50"
                      onClick={() => setPanel("cancel")}
                    >
                      Cancel E-way Bill
                    </Button>
                  </div>
                )}

                {panel === "vehicle" && (
                  <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="New Vehicle No *">
                        <input
                          className={inputCls}
                          value={veh.vehicleNo}
                          onChange={(e) =>
                            setVeh((p) => ({ ...p, vehicleNo: e.target.value.toUpperCase() }))
                          }
                          placeholder="WB12AB1234"
                        />
                      </Field>
                      <Field label="Vehicle Type">
                        <select
                          className={inputCls}
                          value={veh.vehicleType}
                          onChange={(e) => setVeh((p) => ({ ...p, vehicleType: e.target.value }))}
                        >
                          <option value="R">Regular</option>
                          <option value="O">Over Dimensional Cargo</option>
                        </select>
                      </Field>
                      {eb.vehicleNo && (
                        <Field label="Reason">
                          <select
                            className={inputCls}
                            value={veh.reasonCode}
                            onChange={(e) => setVeh((p) => ({ ...p, reasonCode: e.target.value }))}
                          >
                            {VEHICLE_REASONS.map((r) => (
                              <option key={r.value} value={r.value}>
                                {r.label}
                              </option>
                            ))}
                          </select>
                        </Field>
                      )}
                      <Field label="Remarks (max 50)">
                        <input
                          className={inputCls}
                          maxLength={50}
                          value={veh.remarks}
                          onChange={(e) => setVeh((p) => ({ ...p, remarks: e.target.value }))}
                        />
                      </Field>
                      {eb.source === "api" && (
                        <>
                          <Field label="Current Place *">
                            <input
                              className={inputCls}
                              value={veh.fromPlace}
                              onChange={(e) => setVeh((p) => ({ ...p, fromPlace: e.target.value }))}
                            />
                          </Field>
                          <Field label="Current State *">
                            <StateSelect
                              value={veh.fromState}
                              onChange={(v) => setVeh((p) => ({ ...p, fromState: v }))}
                            />
                          </Field>
                        </>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <Button variant="outline" onClick={() => setPanel("view")} disabled={busy}>
                        Back
                      </Button>
                      <Button
                        onClick={handleVehicle}
                        disabled={busy}
                        className="bg-blue-600 hover:bg-blue-700"
                      >
                        {busy && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                        Update Vehicle
                      </Button>
                    </div>
                  </div>
                )}

                {panel === "cancel" && (
                  <div className="rounded-xl border border-red-200 p-4 space-y-3">
                    <p className="text-xs text-slate-500">
                      E-way bill can be cancelled only within 24 hours of generation.
                    </p>
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="Reason">
                        <select
                          className={inputCls}
                          value={cancel.reasonCode}
                          onChange={(e) => setCancel((p) => ({ ...p, reasonCode: e.target.value }))}
                        >
                          {CANCEL_REASONS.map((r) => (
                            <option key={r.value} value={r.value}>
                              {r.label}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Remarks (max 50)">
                        <input
                          className={inputCls}
                          maxLength={50}
                          value={cancel.remarks}
                          onChange={(e) => setCancel((p) => ({ ...p, remarks: e.target.value }))}
                        />
                      </Field>
                    </div>
                    <div className="flex gap-2">
                      <Button variant="outline" onClick={() => setPanel("view")} disabled={busy}>
                        Back
                      </Button>
                      <Button onClick={handleCancel} disabled={busy} className="bg-red-600 hover:bg-red-700">
                        {busy && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                        Confirm Cancel
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}

            {/* ============ CREATE ============ */}
            {!isActive && info.ineligibleReason && (
              <p className="text-sm text-red-600">{info.ineligibleReason}</p>
            )}

            {!isActive && !info.ineligibleReason && (
              <>
                {eb?.status === "cancelled" && (
                  <p className="text-xs text-slate-500">
                    Previous E-way bill {eb.ewayBillNo} was cancelled. You can create a new one.
                  </p>
                )}

                <div className="flex gap-1 bg-slate-100 rounded-lg p-1 w-fit">
                  {[
                    ["generate", "Generate Now"],
                    ["manual", "Already Generated"],
                  ].map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setTab(key)}
                      className={`px-3 py-1 rounded-md text-xs font-semibold ${
                        tab === key ? "bg-white text-blue-600 shadow-sm" : "text-slate-500"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {tab === "generate" && needCreds && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 space-y-3">
                    <p className="text-sm font-medium text-amber-800">
                      Enter your E-way bill portal API credentials (one time setup)
                    </p>
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="Portal Username">
                        <input
                          className={inputCls}
                          value={creds.username}
                          onChange={(e) => setCreds((p) => ({ ...p, username: e.target.value }))}
                        />
                      </Field>
                      <Field label="Portal Password">
                        <input
                          type="password"
                          className={inputCls}
                          value={creds.password}
                          onChange={(e) => setCreds((p) => ({ ...p, password: e.target.value }))}
                        />
                      </Field>
                    </div>
                    <Button onClick={handleSaveCreds} disabled={busy} size="sm" className="bg-blue-600 hover:bg-blue-700">
                      {busy && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                      Save Credentials
                    </Button>
                  </div>
                )}

                {tab === "generate" && !needCreds && (
                  <div className="space-y-4">
                    <div>
                      <p className="text-xs font-semibold uppercase text-slate-400 mb-2">
                        Deliver To
                      </p>
                      <div className="grid grid-cols-2 gap-3">
                        <Field label="Customer GSTIN (blank = unregistered)">
                          <input
                            className={inputCls}
                            value={form.toGstin}
                            maxLength={15}
                            onChange={(e) =>
                              setForm((p) => ({ ...p, toGstin: e.target.value.toUpperCase() }))
                            }
                          />
                        </Field>
                        <Field label="Customer Name *">
                          <input className={inputCls} value={form.toName} onChange={setF("toName")} />
                        </Field>
                        <Field label="Delivery Address *" className="col-span-2">
                          <input
                            className={inputCls}
                            maxLength={120}
                            value={form.toAddr1}
                            onChange={setF("toAddr1")}
                          />
                        </Field>
                        <Field label="Place / City *">
                          <input className={inputCls} value={form.toPlace} onChange={setF("toPlace")} />
                        </Field>
                        <Field label="Pincode *">
                          <input
                            className={inputCls}
                            maxLength={6}
                            inputMode="numeric"
                            value={form.toPincode}
                            onChange={(e) =>
                              setForm((p) => ({ ...p, toPincode: e.target.value.replace(/\D/g, "") }))
                            }
                          />
                        </Field>
                        <Field label="State *" className="col-span-2">
                          <StateSelect
                            value={form.toState}
                            onChange={(v) => setForm((p) => ({ ...p, toState: v }))}
                          />
                        </Field>
                      </div>
                    </div>

                    <div>
                      <p className="text-xs font-semibold uppercase text-slate-400 mb-2">
                        Transport (Part B)
                      </p>
                      <div className="grid grid-cols-2 gap-3">
                        <Field label="Mode">
                          <select className={inputCls} value={form.transMode} onChange={setF("transMode")}>
                            {TRANSPORT_MODES.map((m) => (
                              <option key={m.value} value={m.value}>
                                {m.label}
                              </option>
                            ))}
                          </select>
                        </Field>
                        <Field label="Distance (km, 0 = auto by pincode)">
                          <input
                            className={inputCls}
                            inputMode="numeric"
                            value={form.transDistance}
                            onChange={(e) =>
                              setForm((p) => ({ ...p, transDistance: e.target.value.replace(/\D/g, "") }))
                            }
                          />
                        </Field>
                        {Number(form.transMode) === 1 ? (
                          <>
                            <Field label="Vehicle No">
                              <input
                                className={inputCls}
                                placeholder="WB12AB1234"
                                value={form.vehicleNo}
                                onChange={(e) =>
                                  setForm((p) => ({ ...p, vehicleNo: e.target.value.toUpperCase() }))
                                }
                              />
                            </Field>
                            <Field label="Vehicle Type">
                              <select className={inputCls} value={form.vehicleType} onChange={setF("vehicleType")}>
                                <option value="R">Regular</option>
                                <option value="O">Over Dimensional Cargo</option>
                              </select>
                            </Field>
                            <Field label="Transporter ID (optional)">
                              <input
                                className={inputCls}
                                maxLength={15}
                                value={form.transporterId}
                                onChange={(e) =>
                                  setForm((p) => ({ ...p, transporterId: e.target.value.toUpperCase() }))
                                }
                              />
                            </Field>
                            <Field label="Transporter Name (optional)">
                              <input
                                className={inputCls}
                                value={form.transporterName}
                                onChange={setF("transporterName")}
                              />
                            </Field>
                          </>
                        ) : (
                          <>
                            <Field label="Transport Doc No *">
                              <input
                                className={inputCls}
                                maxLength={15}
                                value={form.transDocNo}
                                onChange={setF("transDocNo")}
                              />
                            </Field>
                            <Field label="Transport Doc Date *">
                              <input
                                type="date"
                                className={inputCls}
                                value={form.transDocDate}
                                onChange={setF("transDocDate")}
                              />
                            </Field>
                          </>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 mt-2">
                        For road transport, enter either a Vehicle No or a Transporter ID.
                      </p>
                    </div>

                    <Button onClick={handleGenerate} disabled={busy} className="bg-blue-600 hover:bg-blue-700">
                      {busy && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                      Generate E-way Bill
                    </Button>
                  </div>
                )}

                {tab === "manual" && (
                  <div className="space-y-3">
                    <p className="text-xs text-slate-500">
                      Already generated this E-way bill on the portal? Save its number here to link it with this invoice.
                    </p>
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="E-way Bill No (12 digits) *">
                        <input
                          className={inputCls}
                          maxLength={12}
                          inputMode="numeric"
                          value={manual.ewayBillNo}
                          onChange={(e) =>
                            setManual((p) => ({ ...p, ewayBillNo: e.target.value.replace(/\D/g, "") }))
                          }
                        />
                      </Field>
                      <Field label="Valid Upto">
                        <input
                          type="datetime-local"
                          className={inputCls}
                          value={manual.validUpto}
                          onChange={(e) => setManual((p) => ({ ...p, validUpto: e.target.value }))}
                        />
                      </Field>
                      <Field label="Vehicle No">
                        <input
                          className={inputCls}
                          value={manual.vehicleNo}
                          onChange={(e) =>
                            setManual((p) => ({ ...p, vehicleNo: e.target.value.toUpperCase() }))
                          }
                        />
                      </Field>
                    </div>
                    <Button onClick={handleManual} disabled={busy} className="bg-blue-600 hover:bg-blue-700">
                      {busy && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                      Save E-way Bill
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}