"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  ChevronDown,
  FileText,
  Hash,
  Image as ImageIcon,
  Loader2,
  Mail,
  MapPin,
  PenLine,
  Phone,
  Plus,
  Sparkles,
  Store as StoreIcon,
  Tag,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useAuth } from "../../context/AuthContext";

// ======================================================
// STATIC DATA
// ======================================================
const STORE_TYPES = [
  { value: "retail", label: "Retail" },
  { value: "wholesale", label: "Wholesale" },
  { value: "service", label: "Service" },
  { value: "manufacturing", label: "Manufacturing" },
  { value: "other", label: "Other" },
];

const OWNERSHIP_TYPES = [
  "Sole Proprietorship",
  "Partnership",
  "Private Limited Company",
  "LLP",
  "Public Limited Company",
  "OPC",
  "Others",
];

const INDIAN_STATES = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa",
  "Gujarat", "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala",
  "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland",
  "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura",
  "Uttar Pradesh", "Uttarakhand", "West Bengal", "Andaman and Nicobar Islands",
  "Chandigarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi",
  "Jammu and Kashmir", "Ladakh", "Lakshadweep", "Puducherry",
];

const STEPS = [
  { key: "business", label: "Business", icon: Building2 },
  { key: "contact", label: "Contact & Address", icon: MapPin },
];

const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/jpg", "image/png"];
const MAX_IMAGE_SIZE_MB = 5;

const getApiErrorMessage = (err, fallback) => {
  const data = err?.response?.data || err?.data || err;
  const first = Array.isArray(data?.errors) ? data.errors[0]?.message : null;
  return first || data?.message || err?.message || fallback;
};

// ======================================================
// SHARED FORM BLOCKS
// NOTE: Component-er BAIRE thakte hobe, noile protibar re-render e
// remount hoye input focus hariye jay.
// ======================================================
function FormField({ label, required, error, icon: Icon, children }) {
  return (
    <div className="w-full">
      <label className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-700 mb-1.5">
        {Icon && <Icon className="w-3.5 h-3.5 text-slate-400" />}
        {label}
        {required && <span className="text-red-500">*</span>}
      </label>
      {children}
      {error && <p className="text-xs text-red-500 mt-1 ml-0.5">{error}</p>}
    </div>
  );
}

function TextInput({ icon: Icon, error, className = "", ...rest }) {
  return (
    <div className="relative">
      {Icon && (
        <Icon className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
      )}
      <input
        autoComplete="off"
        className={`w-full h-11 ${Icon ? "pl-10" : "pl-4"} pr-4 rounded-xl border text-[14px] bg-slate-50/60 text-slate-800 placeholder:text-slate-400
          ${error ? "border-red-400 focus:ring-red-500/20" : "border-slate-200 focus:ring-blue-500/20"}
          focus:outline-none focus:ring-4 focus:border-blue-500 focus:bg-white transition-all disabled:opacity-60 ${className}`}
        {...rest}
      />
    </div>
  );
}

function SelectInput({ icon: Icon, error, children, ...rest }) {
  return (
    <div className="relative">
      {Icon && (
        <Icon className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
      )}
      <select
        className={`w-full h-11 ${Icon ? "pl-10" : "pl-4"} pr-9 rounded-xl border text-[14px] bg-slate-50/60 text-slate-800 appearance-none cursor-pointer
          ${error ? "border-red-400" : "border-slate-200"}
          focus:outline-none focus:ring-4 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white transition-all disabled:opacity-60`}
        {...rest}
      >
        {children}
      </select>
      <ChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
    </div>
  );
}

function FileField({ label, icon: Icon, file, onChange, disabled }) {
  return (
    <div>
      <label className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-700 mb-1.5">
        <Icon className="w-3.5 h-3.5 text-slate-400" />
        {label}
        <span className="text-slate-300 font-normal">(optional)</span>
      </label>
      <label
        className={`flex items-center gap-2.5 h-11 px-3.5 rounded-xl border border-dashed text-[13px] cursor-pointer transition-colors ${
          file
            ? "border-blue-300 bg-blue-50/50 text-blue-700"
            : "border-slate-300 bg-slate-50/60 text-slate-500 hover:border-blue-300 hover:bg-blue-50/40"
        } ${disabled ? "opacity-60 pointer-events-none" : ""}`}
      >
        <Upload className="w-4 h-4 shrink-0" />
        <span className="truncate flex-1">
          {file ? file.name : "JPG or PNG, up to 5 MB"}
        </span>
        {file && (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              onChange(null);
            }}
            className="w-5 h-5 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-500 hover:text-red-500"
          >
            <X className="w-3 h-3" />
          </button>
        )}
        <input
          type="file"
          accept="image/jpeg,image/png"
          className="hidden"
          disabled={disabled}
          onChange={(e) => {
            const f = e.target.files?.[0] || null;
            e.target.value = "";
            if (!f) return;
            if (!ALLOWED_IMAGE_TYPES.includes(f.type)) {
              toast.error("Only JPG, JPEG or PNG images are allowed");
              return;
            }
            if (f.size > MAX_IMAGE_SIZE_MB * 1024 * 1024) {
              toast.error(`Image must be smaller than ${MAX_IMAGE_SIZE_MB} MB`);
              return;
            }
            onChange(f);
          }}
        />
      </label>
    </div>
  );
}

function Stepper({ step }) {
  return (
    <div className="flex items-center justify-center gap-3">
      {STEPS.map((s, i) => {
        const Icon = s.icon;
        const active = i === step;
        const done = i < step;
        return (
          <div key={s.key} className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center transition-all ${
                  done
                    ? "bg-blue-500 text-white"
                    : active
                      ? "bg-blue-500 text-white ring-4 ring-blue-500/20"
                      : "bg-slate-100 text-slate-400"
                }`}
              >
                {done ? <Check className="w-4 h-4" /> : <Icon className="w-4 h-4" />}
              </div>
              <span
                className={`text-xs font-semibold hidden sm:block ${
                  active || done ? "text-slate-800" : "text-slate-400"
                }`}
              >
                {s.label}
              </span>
            </div>
            {i < STEPS.length - 1 && (
              <div
                className={`w-10 sm:w-16 h-1 rounded-full ${
                  done ? "bg-blue-500" : "bg-slate-100"
                }`}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

// ======================================================
// SWITCH STORE DIALOG
// ======================================================
export function SwitchStoreDialog({ open, onClose, onAddStore }) {
  const { authState, getMyStores, switchStore } = useAuth();

  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(false);
  const [switchingId, setSwitchingId] = useState(null);

  const currentStoreId =
    authState?.user?.store?._id || authState?.user?.store || null;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    (async () => {
      setLoading(true);
      try {
        const res = await getMyStores();
        if (cancelled) return;

        if (res?.success) {
          setStores(Array.isArray(res.data) ? res.data : []);
        } else {
          toast.error(res?.message || "Failed to load stores");
        }
      } catch (err) {
        if (!cancelled) toast.error("Failed to load stores");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const getId = (s) => s.storeId || s.store?._id || s._id;
  const getName = (s) => s.name || s.store?.name || "Store";
  const getLogo = (s) => s.logoUrl || s.store?.logoUrl;
  const getRole = (s) => s.role?.name || s.role;

  const handleSwitch = async (store) => {
    const id = String(getId(store));
    if (id === String(currentStoreId)) {
      onClose();
      return;
    }

    setSwitchingId(id);
    try {
      const res = await switchStore(id);

      if (res?.success) {
        toast.success(`Switched to ${getName(store)}`);
        onClose();
        window.location.href = "/dashboard";
      } else {
        toast.error(res?.message || "Failed to switch store");
        setSwitchingId(null);
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to switch store"));
      setSwitchingId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !switchingId && onClose()}>
      <DialogContent className="max-w-md p-0 gap-0 overflow-hidden rounded-3xl border-slate-200 shadow-2xl">
        <DialogHeader className="px-6 pt-6 pb-4 text-center sm:text-center space-y-1.5">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-blue-600 flex items-center justify-center shadow-lg shadow-blue-500/25 mb-1">
            <StoreIcon className="w-6 h-6 text-white" />
          </div>
          <DialogTitle className="text-xl font-extrabold text-slate-900">
            Switch Store
          </DialogTitle>
          <DialogDescription className="text-sm text-slate-500">
            Select a store to continue working.
          </DialogDescription>
        </DialogHeader>

        <div className="px-6 space-y-2.5 max-h-72 overflow-y-auto pb-2">
          {loading ? (
            <div className="flex justify-center py-10">
              <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
            </div>
          ) : stores.length === 0 ? (
            <p className="text-sm text-center text-slate-500 py-8">
              No stores found
            </p>
          ) : (
            stores.map((store) => {
              const id = String(getId(store));
              const isCurrent = id === String(currentStoreId);
              const isSwitching = switchingId === id;

              return (
                <button
                  key={id}
                  type="button"
                  disabled={!!switchingId}
                  onClick={() => handleSwitch(store)}
                  className={`w-full flex items-center gap-3 p-3 rounded-2xl border-2 text-left transition-all cursor-pointer disabled:opacity-60 ${
                    isCurrent
                      ? "border-blue-500 bg-blue-50/60"
                      : "border-slate-200 hover:border-blue-300 hover:bg-slate-50"
                  }`}
                >
                  <div className="w-11 h-11 rounded-xl bg-slate-100 flex items-center justify-center overflow-hidden shrink-0 ring-1 ring-slate-200/70">
                    {getLogo(store) ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={getLogo(store)}
                        alt={getName(store)}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <StoreIcon className="w-5 h-5 text-slate-400" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-slate-800 truncate">
                      {getName(store)}
                    </p>
                    <p className="text-xs capitalize text-slate-500">
                      {getRole(store) || "—"}
                      {isCurrent && " · Current"}
                    </p>
                  </div>
                  {isSwitching ? (
                    <Loader2 className="w-4 h-4 animate-spin text-blue-500 shrink-0" />
                  ) : isCurrent ? (
                    <span className="w-6 h-6 rounded-full bg-blue-500 flex items-center justify-center shrink-0">
                      <Check className="w-3.5 h-3.5 text-white" />
                    </span>
                  ) : null}
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between gap-3 px-6 py-4 mt-2 border-t border-slate-100 bg-slate-50/70">
          <Button
            variant="ghost"
            onClick={onClose}
            disabled={!!switchingId}
            className="h-11 px-5 rounded-xl"
          >
            Close
          </Button>
          <Button
            onClick={() => {
              onClose();
              onAddStore();
            }}
            disabled={!!switchingId}
            className="h-11 px-5 rounded-xl font-semibold bg-blue-600 hover:bg-blue-700 text-white"
          >
            <Plus className="w-4 h-4 mr-1.5" />
            Add New Store
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ======================================================
// CREATE STORE DIALOG
// ======================================================
const emptyForm = {
  name: "",
  type: "retail",
  tagline: "",
  ownershipType: "",
  gstNumber: "",
  panNumber: "",
  registrationNo: "",
  usedReferralCode: "",
  contactNo: "",
  alternativeContactNo: "",
  email: "",
  street: "",
  city: "",
  state: "",
  postalCode: "",
};

const GST_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const MOBILE_REGEX = /^[6-9]\d{9}$/;

export function CreateStoreDialog({ open, onClose, onCreated }) {
  const { createStore } = useAuth();

  const [step, setStep] = useState(0);
  const [form, setForm] = useState(emptyForm);
  const [errors, setErrors] = useState({});
  const [logo, setLogo] = useState(null);
  const [signature, setSignature] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (open) {
      setStep(0);
      setForm(emptyForm);
      setErrors({});
      setLogo(null);
      setSignature(null);
    }
  }, [open]);

  const setField = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => (prev[name] ? { ...prev, [name]: undefined } : prev));
  };

  const handleChange = (e) => setField(e.target.name, e.target.value);

  const validateStep0 = () => {
    const e = {};
    if (!form.name.trim()) e.name = "Store name is required";
    if (!form.type.trim()) e.type = "Select a store type";
    if (form.gstNumber.trim() && !GST_REGEX.test(form.gstNumber.trim()))
      e.gstNumber = "Invalid GST number format";
    if (form.panNumber.trim() && !PAN_REGEX.test(form.panNumber.trim()))
      e.panNumber = "Invalid PAN number format";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const validateStep1 = () => {
    const e = {};
    const contact = form.contactNo.trim();
    const alt = form.alternativeContactNo.trim();

    if (contact && !MOBILE_REGEX.test(contact))
      e.contactNo = "Enter a valid 10-digit number";
    if (alt && !MOBILE_REGEX.test(alt))
      e.alternativeContactNo = "Enter a valid 10-digit number";
    if (alt && contact && alt === contact)
      e.alternativeContactNo = "Cannot be same as phone number";
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()))
      e.email = "Enter a valid email";
    if (form.postalCode.trim() && !/^\d{6}$/.test(form.postalCode.trim()))
      e.postalCode = "Pincode must be 6 digits";

    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const goNext = () => {
    if (step === 0 && validateStep0()) setStep(1);
  };

  const goBack = () => {
    setErrors({});
    setStep(0);
  };

  const handleSubmit = async () => {
    if (loading) return;
    if (!validateStep0()) {
      setStep(0);
      return;
    }
    if (!validateStep1()) return;

    const fd = new FormData();
    const simple = [
      "name",
      "type",
      "tagline",
      "ownershipType",
      "gstNumber",
      "panNumber",
      "registrationNo",
      "contactNo",
      "alternativeContactNo",
      "email",
      "usedReferralCode",
    ];
    simple.forEach((k) => {
      if (form[k]?.trim()) fd.append(k, form[k].trim());
    });

    if (form.street.trim()) fd.append("address[street]", form.street.trim());
    if (form.city.trim()) fd.append("address[city]", form.city.trim());
    if (form.state.trim()) fd.append("address[state]", form.state.trim());
    if (form.postalCode.trim())
      fd.append("address[postalCode]", form.postalCode.trim());

    if (logo) fd.append("logo", logo);
    if (signature) fd.append("signature", signature);

    setLoading(true);
    try {
      const res = await createStore(fd);

      if (res?.success) {
        toast.success(res.message || "Store created successfully");
        onClose();
        onCreated?.();
      } else {
        toast.error(getApiErrorMessage(res, "Failed to create store"));
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to create store"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !loading && onClose()}>
      <DialogContent className="max-w-2xl p-0 gap-0 overflow-hidden rounded-3xl border-slate-200 shadow-2xl max-h-[92vh] flex flex-col">
        {/* Hero */}
        <DialogHeader className="px-6 pt-6 pb-4 text-center sm:text-center space-y-1.5 shrink-0 bg-gradient-to-b from-blue-50/70 to-transparent">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-blue-600 flex items-center justify-center shadow-lg shadow-blue-500/25 mb-1">
            <StoreIcon className="w-6 h-6 text-white" />
          </div>
          <DialogTitle className="text-xl font-extrabold text-slate-900">
            Add New Store
          </DialogTitle>
          <DialogDescription className="text-sm text-slate-500 flex items-center justify-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-blue-500" />
            Create another business under your account
          </DialogDescription>
          <div className="pt-3">
            <Stepper step={step} />
          </div>
        </DialogHeader>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 pb-5">
          <AnimatePresence mode="wait">
            {step === 0 ? (
              <motion.div
                key="step-business"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                transition={{ duration: 0.22 }}
                className="space-y-4 pt-2"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <FormField label="Store Name" required icon={Building2} error={errors.name}>
                    <TextInput
                      name="name"
                      icon={Building2}
                      value={form.name}
                      onChange={handleChange}
                      placeholder="e.g. Ayendri Store"
                      error={errors.name}
                      disabled={loading}
                    />
                  </FormField>

                  <FormField label="Store Type" required icon={Tag} error={errors.type}>
                    <SelectInput
                      name="type"
                      icon={Tag}
                      value={form.type}
                      onChange={handleChange}
                      error={errors.type}
                      disabled={loading}
                    >
                      {STORE_TYPES.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </SelectInput>
                  </FormField>

                  <FormField label="Tagline" icon={FileText}>
                    <TextInput
                      name="tagline"
                      icon={FileText}
                      value={form.tagline}
                      onChange={handleChange}
                      placeholder="Best quality products"
                      maxLength={100}
                      disabled={loading}
                    />
                  </FormField>

                  <FormField label="Ownership Type" icon={Building2}>
                    <SelectInput
                      name="ownershipType"
                      icon={Building2}
                      value={form.ownershipType}
                      onChange={handleChange}
                      disabled={loading}
                    >
                      <option value="">Select ownership</option>
                      {OWNERSHIP_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </SelectInput>
                  </FormField>

                  <FormField label="GST Number" icon={FileText} error={errors.gstNumber}>
                    <TextInput
                      name="gstNumber"
                      icon={FileText}
                      value={form.gstNumber}
                      onChange={(e) => setField("gstNumber", e.target.value.toUpperCase())}
                      placeholder="22AAAAA0000A1Z5"
                      maxLength={15}
                      error={errors.gstNumber}
                      disabled={loading}
                    />
                  </FormField>

                  <FormField label="PAN Number" icon={FileText} error={errors.panNumber}>
                    <TextInput
                      name="panNumber"
                      icon={FileText}
                      value={form.panNumber}
                      onChange={(e) => setField("panNumber", e.target.value.toUpperCase())}
                      placeholder="AAAAA0000A"
                      maxLength={10}
                      error={errors.panNumber}
                      disabled={loading}
                    />
                  </FormField>

                  <FormField label="Registration No" icon={Hash}>
                    <TextInput
                      name="registrationNo"
                      icon={Hash}
                      value={form.registrationNo}
                      onChange={handleChange}
                      placeholder="REG123456"
                      disabled={loading}
                    />
                  </FormField>

                  <FormField label="Referral Code" icon={Sparkles}>
                    <TextInput
                      name="usedReferralCode"
                      icon={Sparkles}
                      value={form.usedReferralCode}
                      onChange={(e) =>
                        setField("usedReferralCode", e.target.value.toUpperCase())
                      }
                      placeholder="Optional"
                      disabled={loading}
                    />
                  </FormField>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="step-contact"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.22 }}
                className="space-y-4 pt-2"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <FormField label="Phone Number" icon={Phone} error={errors.contactNo}>
                    <TextInput
                      name="contactNo"
                      icon={Phone}
                      value={form.contactNo}
                      onChange={(e) => setField("contactNo", e.target.value.replace(/\D/g, ""))}
                      placeholder="9876543210"
                      maxLength={10}
                      inputMode="numeric"
                      error={errors.contactNo}
                      disabled={loading}
                    />
                  </FormField>

                  <FormField
                    label="Alternative Number"
                    icon={Phone}
                    error={errors.alternativeContactNo}
                  >
                    <TextInput
                      name="alternativeContactNo"
                      icon={Phone}
                      value={form.alternativeContactNo}
                      onChange={(e) =>
                        setField("alternativeContactNo", e.target.value.replace(/\D/g, ""))
                      }
                      placeholder="Optional"
                      maxLength={10}
                      inputMode="numeric"
                      error={errors.alternativeContactNo}
                      disabled={loading}
                    />
                  </FormField>

                  <div className="sm:col-span-2">
                    <FormField label="Email Address" icon={Mail} error={errors.email}>
                      <TextInput
                        name="email"
                        type="email"
                        icon={Mail}
                        value={form.email}
                        onChange={handleChange}
                        placeholder="store@example.com"
                        error={errors.email}
                        disabled={loading}
                      />
                    </FormField>
                  </div>

                  <div className="sm:col-span-2">
                    <FormField label="Street Address" icon={MapPin}>
                      <TextInput
                        name="street"
                        icon={MapPin}
                        value={form.street}
                        onChange={handleChange}
                        placeholder="123 Main Street"
                        disabled={loading}
                      />
                    </FormField>
                  </div>

                  <FormField label="City" icon={MapPin}>
                    <TextInput
                      name="city"
                      icon={MapPin}
                      value={form.city}
                      onChange={handleChange}
                      placeholder="Kolkata"
                      disabled={loading}
                    />
                  </FormField>

                  <FormField label="Pincode" icon={Hash} error={errors.postalCode}>
                    <TextInput
                      name="postalCode"
                      icon={Hash}
                      value={form.postalCode}
                      onChange={(e) => setField("postalCode", e.target.value.replace(/\D/g, ""))}
                      placeholder="700001"
                      maxLength={6}
                      inputMode="numeric"
                      error={errors.postalCode}
                      disabled={loading}
                    />
                  </FormField>

                  <div className="sm:col-span-2">
                    <FormField label="State" icon={MapPin}>
                      <SelectInput
                        name="state"
                        icon={MapPin}
                        value={form.state}
                        onChange={handleChange}
                        disabled={loading}
                      >
                        <option value="">Select state</option>
                        {INDIAN_STATES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </SelectInput>
                    </FormField>
                  </div>

                  <FileField
                    label="Logo"
                    icon={ImageIcon}
                    file={logo}
                    onChange={setLogo}
                    disabled={loading}
                  />
                  <FileField
                    label="Signature"
                    icon={PenLine}
                    file={signature}
                    onChange={setSignature}
                    disabled={loading}
                  />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-t border-slate-100 bg-slate-50/70 shrink-0">
          {step === 0 ? (
            <Button
              variant="ghost"
              onClick={onClose}
              disabled={loading}
              className="h-11 px-5 rounded-xl"
            >
              Cancel
            </Button>
          ) : (
            <Button
              variant="ghost"
              onClick={goBack}
              disabled={loading}
              className="h-11 px-5 rounded-xl flex items-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" /> Back
            </Button>
          )}

          {step === 0 ? (
            <Button
              onClick={goNext}
              className="h-11 px-7 rounded-xl text-[15px] font-semibold bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-2"
            >
              Continue <ArrowRight className="w-4 h-4" />
            </Button>
          ) : (
            <Button
              onClick={handleSubmit}
              disabled={loading}
              className="h-11 px-7 rounded-xl text-[15px] font-semibold bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-2"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Creating...
                </>
              ) : (
                "Create Store"
              )}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}