// components/dashboard/BusinessProfile.jsx
"use client";

import { useEffect, useRef, useState, useMemo } from "react";
import { useFormik } from "formik";
import * as Yup from "yup";
import { toast } from "sonner";
import {
  Store,
  Building2,
  Phone,
  Mail,
  FileText,
  BadgeCheck,
  Signpost,
  MapPin,
  Landmark,
  CreditCard,
  User,
  Banknote,
  QrCode,
  Upload,
  X,
  Save,
  Loader2,
  PenLine,
  Eraser,
} from "lucide-react";
import dynamic from "next/dynamic";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";

import api from "../../utils/api";
import { useAuth } from "../../context/AuthContext";
import { useQueryClient } from "@tanstack/react-query";

const TermsEditor = dynamic(
  () => import("../../components/dashboard/TermsEditor"),
  {
    ssr: false,
    loading: () => (
      <div className="h-32 w-full rounded-lg border border-slate-200 bg-slate-50 animate-pulse" />
    ),
  },
);

// =========================
// Static data
// =========================
const OWNERSHIP_TYPES = [
  "Sole Proprietorship",
  "Partnership",
  "Private Limited Company",
  "LLP",
  "Public Limited Company",
  "OPC",
  "Others",
];

const BUSINESS_TYPES = [
  "Grocery / Retail",
  "Restaurant / Café",
  "Salon / Beauty",
  "Service Provider",
  "Wholesale / Distributor",
  "Pharmacy",
  "Electronics",
  "Clothing / Fashion",
  "Hardware Store",
  "Bakery",
  "Others",
];

const INDIAN_STATES = [
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chhattisgarh",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
  "Andaman and Nicobar Islands",
  "Chandigarh",
  "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi",
  "Jammu and Kashmir",
  "Ladakh",
  "Lakshadweep",
  "Puducherry",
];

const WATERMARK_ORIENTATIONS = [
  { value: "diagonal", label: "Cross", rotate: -30 },
  { value: "horizontal", label: "Horizontal", rotate: 0 },
  { value: "vertical", label: "Vertical", rotate: -90 },
];

const WATERMARK_TYPES = [
  { value: "text", label: "Text" },
  { value: "image", label: "Image" },
];

// Backend multer shudhu jpeg / jpg / png nei
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/jpg", "image/png"];
const MAX_IMAGE_SIZE_MB = 5;

// Backend er errors[0].message > message > fallback
const getApiErrorMessage = (err, fallback) => {
  const data = err?.response?.data || err?.data || err;
  const first = Array.isArray(data?.errors) ? data.errors[0]?.message : null;
  return first || data?.message || err?.message || fallback;
};

// =========================
// Validation schema
// =========================
const validationSchema = Yup.object().shape(
  {
    businessName: Yup.string().required("Business Name is required"),

    gstin: Yup.string()
      .nullable()
      .test(
        "valid-gstin",
        "Invalid GSTIN format",
        (value) =>
          !value ||
          /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(
            value,
          ),
      ),

    phoneNumber: Yup.string().matches(
      /^[0-9]{10}$/,
      "Phone Number must be 10 digits",
    ),
    alternativePhoneNumber: Yup.string()
      .nullable()
      .matches(/^([6-9][0-9]{9})?$/, "Enter a valid 10-digit number")
      .test(
        "not-same-as-phone",
        "Alternative number cannot be same as phone number",
        function (v) {
          return !v || v !== this.parent.phoneNumber;
        },
      ),
    emailId: Yup.string().email("Invalid email"),
    businessType: Yup.string().required("Business Type is required"),
    businessTagline: Yup.string().nullable(),
    registrationNo: Yup.string().nullable(),

    street: Yup.string().required("Street is required"),
    city: Yup.string().required("City is required"),
    state: Yup.string().required("State is required"),
    country: Yup.string().nullable(),

    pincode: Yup.string()
      .required("Pincode is required")
      .matches(/^[0-9]{6}$/, "Pincode must be 6 digits"),

    bankName: Yup.string()
      .nullable()
      .when(["accountNo", "holderName", "ifsc", "branch"], {
        is: (...others) => others.some((v) => v && v.trim()),
        then: (schema) => schema.required("Bank Name is required"),
        otherwise: (schema) => schema,
      }),

    accountNo: Yup.string()
      .nullable()
      .test(
        "accountNo-format",
        "Must be 9–18 digits",
        (v) => !v || /^[0-9]{9,18}$/.test(v),
      )
      .when(["bankName", "holderName", "ifsc", "branch"], {
        is: (...others) => others.some((v) => v && v.trim()),
        then: (schema) => schema.required("Account Number is required"),
        otherwise: (schema) => schema,
      }),

    holderName: Yup.string()
      .nullable()
      .when(["bankName", "accountNo", "ifsc", "branch"], {
        is: (...others) => others.some((v) => v && v.trim()),
        then: (schema) => schema.required("Holder Name is required"),
        otherwise: (schema) => schema,
      }),

    ifsc: Yup.string()
      .nullable()
      .test(
        "ifsc-format",
        "Invalid IFSC code",
        (v) => !v || /^[A-Z]{4}0[A-Z0-9]{6}$/.test(v),
      )
      .when(["bankName", "accountNo", "holderName", "branch"], {
        is: (...others) => others.some((v) => v && v.trim()),
        then: (schema) => schema.required("IFSC Code is required"),
        otherwise: (schema) => schema,
      }),

    branch: Yup.string()
      .nullable()
      .when(["bankName", "accountNo", "holderName", "ifsc"], {
        is: (...others) => others.some((v) => v && v.trim()),
        then: (schema) => schema.required("Branch is required"),
        otherwise: (schema) => schema,
      }),

    upiId: Yup.string()
      .matches(/^\w+@\w+$/, "Invalid UPI ID")
      .nullable(),

    invoicePrefix: Yup.string()
      .trim()
      .required("Invoice prefix is required")
      .test(
        "valid-chars",
        "Prefix can only contain uppercase letters, /, or -",
        (v) => /^[A-Z/-]+$/.test(v || ""),
      )
      .test(
        "length",
        "Prefix must be 2–6 characters. e.g. INV, A2Z, CAFE24",
        (v) => (v ? v.length >= 2 && v.length <= 6 : false),
      ),

    invoiceStartNumber: Yup.string()
      .matches(/^[0-9]+$/, "Must be a number")
      .nullable(),

    userName: Yup.string().required("User Name is required"),
    userEmail: Yup.string().email("Invalid email"),
    userPhone: Yup.string().matches(/^[0-9]{10}$/, "Must be 10 digits"),

    logo: Yup.mixed().nullable(),
    signature: Yup.mixed().nullable(),
    watermarkText: Yup.string().max(40, "Max 40 characters").nullable(),
    watermarkOrientation: Yup.string().oneOf([
      "diagonal",
      "horizontal",
      "vertical",
    ]),
    watermarkType: Yup.string().oneOf(["text", "image"]),
    watermarkImage: Yup.mixed()
      .nullable()
      .test(
        "wm-image-required",
        "Please upload a watermark image",
        function (v) {
          return this.parent.watermarkType !== "image" || !!v;
        },
      ),
  },
  [
    ["bankName", "accountNo"],
    ["bankName", "holderName"],
    ["bankName", "ifsc"],
    ["bankName", "branch"],
    ["accountNo", "holderName"],
    ["accountNo", "ifsc"],
    ["accountNo", "branch"],
    ["holderName", "ifsc"],
    ["holderName", "branch"],
    ["ifsc", "branch"],
  ],
);

// =========================
// Field mappings
// =========================
const FIELD_MAPPINGS = {
  tagline: "businessTagline",
  gstNumber: "gstin",
  registrationNo: "registrationNo",
  contactNo: "phoneNumber",
  alternativeContactNo: "alternativePhoneNumber",
  email: "emailId",
  "address[street]": "street",
  "address[city]": "city",
  "address[state]": "state",
  "address[postalCode]": "pincode",
  "bankDetails[bankName]": "bankName",
  "bankDetails[accountNo]": "accountNo",
  "bankDetails[holderName]": "holderName",
  "bankDetails[ifsc]": "ifsc",
  "bankDetails[branch]": "branch",
  "bankDetails[upiId]": "upiId",
  "settings[invoiceTerms]": "invoiceTerms",
  "settings[invoicePrefix]": "invoicePrefix",
  ownershipType: "ownershipType",
  "settings[watermarkText]": "watermarkText",
  "settings[watermarkOrientation]": "watermarkOrientation",
  "settings[watermarkType]": "watermarkType",
};

export default function BusinessProfile() {
  const { isStaff } = useAuth();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState("basic");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [originalData, setOriginalData] = useState({});

  const logoInputRef = useRef(null);
  const signatureInputRef = useRef(null);
  const watermarkInputRef = useRef(null);
  const [signaturePadOpen, setSignaturePadOpen] = useState(false);

  const formik = useFormik({
    initialValues: {
      businessName: "",
      gstin: "",
      phoneNumber: "",
      alternativePhoneNumber: "",
      emailId: "",
      businessTagline: "",
      registrationNo: "",
      street: "",
      city: "",
      state: "",
      country: "",
      pincode: "",
      ownershipType: "",
      businessType: "",
      bankName: "",
      accountNo: "",
      holderName: "",
      ifsc: "",
      branch: "",
      upiId: "",
      invoicePrefix: "",
      invoiceTerms: "",
      invoiceStartNumber: "",
      userName: "",
      userEmail: "",
      userPhone: "",
      logo: null,
      signature: null,
      watermarkText: "",
      watermarkOrientation: "diagonal",
      watermarkType: "text",
      watermarkImage: null,
    },
    validationSchema,
    onSubmit: handleSave,
  });

  const {
    values,
    errors,
    touched,
    handleChange,
    handleBlur,
    setFieldValue,
    handleSubmit,
  } = formik;

  useEffect(() => {
    fetchProfileData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function fetchProfileData() {
    try {
      setLoading(true);
      const res = await api.get("/auth/me");
      if (res.success && res.data) {
        const { data } = res;
        const store = data.store || {};
        const address = store.address || {};
        const bankDetails = store.bankDetails || {};
        const settings = store.settings || {};

        const mapped = {
          businessName: store.name || "",
          gstin: store.gstNumber || "",
          phoneNumber: store.contactNo || "",
          alternativePhoneNumber: store.alternativeContactNo || "",
          emailId: store.email || "",
          businessTagline: store.tagline || "",
          registrationNo: store.registrationNo || "",
          street: address.street || "",
          city: address.city || "",
          state: address.state || "",
          country: address.country || "",
          pincode: address.postalCode || "",
          ownershipType: store.ownershipType || "",
          businessType: store.type || "",
          bankName: bankDetails.bankName || "",
          accountNo: bankDetails.accountNo || "",
          holderName: bankDetails.holderName || "",
          ifsc: bankDetails.ifsc || "",
          branch: bankDetails.branch || "",
          upiId: bankDetails.upiId || "",
          invoicePrefix: settings.invoicePrefix || "",
          invoiceTerms: settings.invoiceTerms || "",
          invoiceStartNumber: settings.invoiceStartNumber?.toString() || "",
          userName: data.name || "",
          userEmail: data.email || "",
          userPhone: data.phone || "",
          watermarkText: settings.watermarkText || "",
          watermarkOrientation: settings.watermarkOrientation || "diagonal",
          watermarkType: settings.watermarkType || "text",
        };

        const logo = store.logoUrl
          ? {
              uri: store.logoUrl,
              fileName: "business_logo.jpg",
              isOriginal: true,
            }
          : null;
        const signature = store.signatureUrl
          ? {
              uri: store.signatureUrl,
              fileName: "business_signature.jpg",
              isOriginal: true,
            }
          : null;

        const watermarkImage = store.watermarkImageUrl
          ? {
              uri: store.watermarkImageUrl,
              fileName: "watermark.png",
              isOriginal: true,
            }
          : null;

        setOriginalData({ ...mapped, logo, signature, watermarkImage });

        formik.setValues({ ...mapped, logo, signature, watermarkImage });
        formik.setTouched({});
      }
    } catch (err) {
      toast.error("Failed to load profile data");
    } finally {
      setLoading(false);
    }
  }

  function getChangedFields(vals) {
    const changes = {};
    Object.entries(FIELD_MAPPINGS).forEach(([apiField, formField]) => {
      const currentValue = vals[formField] || "";
      const originalValue = originalData[formField] || "";
      if (currentValue !== originalValue) changes[apiField] = currentValue;
    });
    return changes;
  }

  async function handleSave(vals) {
    // Staff profile update korte parbe na (UI-te button nei, eta safety guard)
    if (isStaff) return;

    try {
      setSaving(true);
      const changedFields = getChangedFields(vals);
      const logoChanged = vals.logo && !vals.logo.isOriginal;
      const signatureChanged = vals.signature && !vals.signature.isOriginal;
      const watermarkImageChanged =
        vals.watermarkImage && !vals.watermarkImage.isOriginal;
      const watermarkImageRemoved =
        !vals.watermarkImage && Boolean(originalData.watermarkImage);

      if (
        Object.keys(changedFields).length === 0 &&
        !logoChanged &&
        !signatureChanged &&
        !watermarkImageChanged &&
        !watermarkImageRemoved
      ) {
        toast.info("No changes detected to save.");
        return;
      }

      const formData = new FormData();
      Object.entries(changedFields).forEach(([key, value]) =>
        formData.append(key, value),
      );

      if (logoChanged && vals.logo?.file) {
        formData.append(
          "logo",
          vals.logo.file,
          vals.logo.fileName || "logo.jpg",
        );
      }
      if (signatureChanged && vals.signature?.file) {
        formData.append(
          "signature",
          vals.signature.file,
          vals.signature.fileName || "signature.png",
        );
      }

      if (watermarkImageChanged && vals.watermarkImage?.file) {
        formData.append(
          "watermarkImage",
          vals.watermarkImage.file,
          vals.watermarkImage.fileName || "watermark.png",
        );
      } else if (watermarkImageRemoved) {
        formData.append("removeWatermarkImage", "true");
      }

      const res = await api.put("/store/update-my-store", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      if (res.success) {
        toast.success("Profile updated successfully");
        queryClient.invalidateQueries({ queryKey: ["store-gst"] });
        await fetchProfileData();
      } else {
        toast.error(getApiErrorMessage(res, "Failed to update profile"));
      }
    } catch (err) {
      toast.error(
        getApiErrorMessage(err, "Something went wrong, try again later"),
      );
    } finally {
      setSaving(false);
    }
  }

  const handleFileSelect = (field, file) => {
    if (isStaff || !file) return;

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      toast.error("Only JPG, JPEG or PNG images are allowed");
      return;
    }
    if (file.size > MAX_IMAGE_SIZE_MB * 1024 * 1024) {
      toast.error(`Image must be smaller than ${MAX_IMAGE_SIZE_MB} MB`);
      return;
    }

    const uri = URL.createObjectURL(file);
    setFieldValue(field, { uri, file, fileName: file.name, isOriginal: false });
  };

  const handleCancel = () => {
    formik.setValues({ ...originalData });
    formik.setTouched({});
    toast.info("Changes discarded");
  };

  const businessTypeOptions = useMemo(() => {
    if (values.businessType && !BUSINESS_TYPES.includes(values.businessType)) {
      return [values.businessType, ...BUSINESS_TYPES];
    }
    return BUSINESS_TYPES;
  }, [values.businessType]);

  const stateOptions = useMemo(() => {
    if (values.state && !INDIAN_STATES.includes(values.state)) {
      return [values.state, ...INDIAN_STATES];
    }
    return INDIAN_STATES;
  }, [values.state]);

  if (loading) {
    return (
      <div className="h-full p-6 space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-9 w-80" />
        <div className="grid grid-cols-2 gap-4">
          <Card>
            <CardContent className="p-5 space-y-3">
              {[...Array(4)].map((_, i) => (
                <Skeleton key={i} className="h-10 w-full rounded-lg" />
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-5 space-y-3">
              {[...Array(4)].map((_, i) => (
                <Skeleton key={i} className="h-10 w-full rounded-lg" />
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full bg-slate-50 flex flex-col overflow-hidden">
      <form
        onSubmit={handleSubmit}
        className="flex-1 max-w-7xl w-full mx-auto px-5 sm:px-6 pt-4 pb-3 flex flex-col overflow-hidden"
      >
        {/* Header + Tabs on same row (saves vertical space) */}
        <div className="flex items-center justify-between gap-4 mb-4 shrink-0 flex-wrap">
          <div>
            <h1 className="text-[21px] font-bold text-slate-900 leading-tight">
              Business Profile
            </h1>
            <p className="text-[13px] text-slate-400 leading-tight mt-0.5">
              {isStaff
                ? "View your company details, banking info and invoice preferences"
                : "Manage your company details, banking info and invoice preferences"}
            </p>
          </div>

          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList className="grid grid-cols-2 w-80">
              <TabsTrigger value="basic" className="gap-1.5 text-[13px]">
                <Building2 className="w-4 h-4" />
                Business Details
              </TabsTrigger>
              <TabsTrigger value="business" className="gap-1.5 text-[13px]">
                <Landmark className="w-4 h-4" />
                Bank &amp; Invoice
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        {/* Staff: pura form read-only (disabled fieldset) */}
        <fieldset
          disabled={isStaff}
          className="contents min-w-0 border-0 p-0 m-0"
        >
          {activeTab === "basic" ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 min-h-0">
              {/* ===================== Basic Details ===================== */}
              <Card className="overflow-y-auto">
                <CardHeader className="py-3.5 px-5">
                  <CardTitle className="text-[15.5px]">Basic Details</CardTitle>
                </CardHeader>
                <CardContent className="px-5 pb-5 space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <Field
                      label="Business Name *"
                      icon={Store}
                      error={touched.businessName && errors.businessName}
                    >
                      <Input
                        value={values.businessName}
                        readOnly
                        className="pl-10 h-10 text-[14px] bg-slate-50 text-slate-900 cursor-not-allowed"
                      />
                    </Field>

                    <Field
                      label="Business Type *"
                      icon={Building2}
                      error={touched.businessType && errors.businessType}
                    >
                      <Select
                        value={values.businessType}
                        onValueChange={(v) => setFieldValue("businessType", v)}
                      >
                        <SelectTrigger className="pl-10 h-10 text-[14px]">
                          <SelectValue placeholder="Select type" />
                        </SelectTrigger>
                        <SelectContent>
                          {businessTypeOptions.map((t) => (
                            <SelectItem key={t} value={t}>
                              {t}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>

                    <Field
                      label="Phone Number *"
                      icon={Phone}
                      error={touched.phoneNumber && errors.phoneNumber}
                    >
                      <Input
                        value={values.phoneNumber}
                        onChange={handleChange("phoneNumber")}
                        onBlur={handleBlur("phoneNumber")}
                        maxLength={10}
                        inputMode="numeric"
                        className="pl-10 h-10 text-[14px]"
                      />
                    </Field>

                    <Field
                      label="Alternative Number"
                      icon={Phone}
                      error={
                        touched.alternativePhoneNumber &&
                        errors.alternativePhoneNumber
                      }
                    >
                      <Input
                        value={values.alternativePhoneNumber}
                        onChange={(e) =>
                          setFieldValue(
                            "alternativePhoneNumber",
                            e.target.value.replace(/\D/g, ""),
                          )
                        }
                        onBlur={handleBlur("alternativePhoneNumber")}
                        maxLength={10}
                        inputMode="numeric"
                        placeholder="Optional"
                        className="pl-10 h-10 text-[14px]"
                      />
                    </Field>

                    <Field
                      label="Email ID"
                      icon={Mail}
                      error={touched.emailId && errors.emailId}
                    >
                      <Input
                        type="email"
                        value={values.emailId}
                        onChange={handleChange("emailId")}
                        onBlur={handleBlur("emailId")}
                        className="pl-10 h-10 text-[14px]"
                      />
                    </Field>

                    <Field
                      label="GSTIN"
                      icon={FileText}
                      error={touched.gstin && errors.gstin}
                    >
                      <Input
                        value={values.gstin}
                        onChange={(e) =>
                          setFieldValue("gstin", e.target.value.toUpperCase())
                        }
                        onBlur={handleBlur("gstin")}
                        disabled={!!originalData.gstin}
                        className="pl-10 h-10 text-[14px] uppercase"
                        placeholder="22AAAAA0000A1Z5"
                      />
                    </Field>

                    <div className="col-span-2">
                      <Field
                        label="Registration Number"
                        icon={BadgeCheck}
                        error={touched.registrationNo && errors.registrationNo}
                      >
                        <Input
                          value={values.registrationNo}
                          onChange={handleChange("registrationNo")}
                          onBlur={handleBlur("registrationNo")}
                          disabled={!!originalData.registrationNo}
                          className="pl-10 h-10 text-[14px]"
                        />
                      </Field>
                    </div>
                  </div>

                  <Field
                    label="Business Tagline"
                    icon={FileText}
                    error={touched.businessTagline && errors.businessTagline}
                  >
                    <Input
                      value={values.businessTagline}
                      onChange={handleChange("businessTagline")}
                      onBlur={handleBlur("businessTagline")}
                      className="pl-10 h-10 text-[14px]"
                    />
                  </Field>

                  <div>
                    <Label className="mb-1.5 block text-slate-700 text-[12.5px]">
                      Registration Type
                    </Label>
                    <div className="flex flex-wrap gap-2">
                      {OWNERSHIP_TYPES.map((type) => (
                        <button
                          type="button"
                          key={type}
                          onClick={() => setFieldValue("ownershipType", type)}
                          className={`text-[12px] font-medium px-3 py-1.5 rounded-full border transition-colors ${
                            isStaff ? "cursor-default" : "cursor-pointer"
                          } ${
                            values.ownershipType === type
                              ? "bg-blue-50 text-blue-700 border-blue-300"
                              : "bg-white text-slate-500 border-slate-200 hover:bg-slate-50"
                          }`}
                        >
                          {type}
                        </button>
                      ))}
                    </div>
                    {errors.ownershipType && (
                      <p className="text-[11px] text-red-500 mt-1">
                        {errors.ownershipType}
                      </p>
                    )}
                  </div>
                </CardContent>
              </Card>

              {/* ===================== Address ===================== */}
              <Card className="overflow-y-auto">
                <CardHeader className="py-3 px-4">
                  <CardTitle className="text-[14px]">
                    Business Address
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="col-span-2">
                      <Field
                        label="Street Address *"
                        icon={Signpost}
                        error={touched.street && errors.street}
                      >
                        <Input
                          value={values.street}
                          onChange={handleChange("street")}
                          onBlur={handleBlur("street")}
                          className="pl-10 h-10 text-[14px]"
                        />
                      </Field>
                    </div>

                    <Field
                      label="City *"
                      icon={Building2}
                      error={touched.city && errors.city}
                    >
                      <Input
                        value={values.city}
                        onChange={handleChange("city")}
                        onBlur={handleBlur("city")}
                        maxLength={20}
                        className="pl-10 h-10 text-[14px]"
                      />
                    </Field>

                    <Field
                      label="Pincode *"
                      icon={MapPin}
                      error={touched.pincode && errors.pincode}
                    >
                      <Input
                        value={values.pincode}
                        onChange={handleChange("pincode")}
                        onBlur={handleBlur("pincode")}
                        inputMode="numeric"
                        maxLength={6}
                        className="pl-10 h-10 text-[14px]"
                      />
                    </Field>

                    <div className="col-span-2">
                      <Field
                        label="State *"
                        icon={MapPin}
                        error={touched.state && errors.state}
                      >
                        <Select
                          value={values.state}
                          onValueChange={(v) => setFieldValue("state", v)}
                        >
                          <SelectTrigger className="pl-10 h-10 text-[14px]">
                            <SelectValue placeholder="Select state" />
                          </SelectTrigger>
                          <SelectContent className="max-h-64">
                            {stateOptions.map((s) => (
                              <SelectItem key={s} value={s}>
                                {s}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </Field>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4 mt-5">
                    <div>
                      <Label className="mb-1.5 block text-slate-700 text-[13px]">
                        Business Logo
                      </Label>
                      <ImageUploadBox
                        compact
                        readOnly={isStaff}
                        value={values.logo}
                        onSelect={(file) => handleFileSelect("logo", file)}
                        onRemove={() => setFieldValue("logo", null)}
                        inputRef={logoInputRef}
                        icon={Upload}
                        label="Upload logo"
                      />
                    </div>
                    <div>
                      <Label className="mb-1.5 block text-slate-700 text-[12px]">
                        Digital Signature
                      </Label>
                      <ImageUploadBox
                        compact
                        readOnly={isStaff}
                        value={values.signature}
                        onSelect={(file) => handleFileSelect("signature", file)}
                        onRemove={() => setFieldValue("signature", null)}
                        inputRef={signatureInputRef}
                        icon={Upload}
                        label="Upload signature"
                      />
                      {!isStaff && (
                        <button
                          type="button"
                          onClick={() => setSignaturePadOpen(true)}
                          className="mt-2 w-full flex items-center justify-center gap-1.5 h-8 rounded-lg border border-blue-200 bg-blue-50/60 text-[12px] font-medium text-blue-700 hover:bg-blue-100 transition-colors cursor-pointer"
                        >
                          <PenLine className="w-3.5 h-3.5" />
                          Draw signature
                        </button>
                      )}
                    </div>
                  </div>

                  {/* ===================== Bill Watermark ===================== */}
                  <div className="mt-5 pt-4 border-t border-slate-100">
                    <div className="flex items-center justify-between mb-1.5">
                      <Label className="block text-slate-700 text-[13px]">
                        Bill Watermark
                      </Label>
                      {/* Text / Image toggle */}
                      <div className="flex items-center gap-1 bg-slate-100 rounded-lg p-1 border border-slate-200">
                        {WATERMARK_TYPES.map((t) => (
                          <button
                            type="button"
                            key={t.value}
                            onClick={() =>
                              setFieldValue("watermarkType", t.value)
                            }
                            className={`px-3 py-1 rounded-md text-[11.5px] font-semibold transition-colors ${
                              isStaff ? "cursor-default" : "cursor-pointer"
                            } ${
                              values.watermarkType === t.value
                                ? "bg-white text-blue-600 shadow-sm"
                                : "text-slate-500 hover:text-slate-700"
                            }`}
                          >
                            {t.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {values.watermarkType === "image" ? (
                        <div>
                          <ImageUploadBox
                            compact
                            readOnly={isStaff}
                            value={values.watermarkImage}
                            onSelect={(file) =>
                              handleFileSelect("watermarkImage", file)
                            }
                            onRemove={() =>
                              setFieldValue("watermarkImage", null)
                            }
                            inputRef={watermarkInputRef}
                            icon={Upload}
                            label="Upload watermark image"
                            sublabel="JPG or PNG, up to 5 MB"
                          />
                          {errors.watermarkImage && (
                            <p className="text-[11.5px] text-red-500 mt-1">
                              {errors.watermarkImage}
                            </p>
                          )}
                        </div>
                      ) : (
                        <div>
                          <Input
                            value={values.watermarkText}
                            onChange={handleChange("watermarkText")}
                            onBlur={handleBlur("watermarkText")}
                            maxLength={40}
                            placeholder="e.g. ORIGINAL / Your Shop Name"
                            className="h-10 text-[14px]"
                          />
                          {touched.watermarkText && errors.watermarkText && (
                            <p className="text-[11.5px] text-red-500 mt-1">
                              {errors.watermarkText}
                            </p>
                          )}
                        </div>
                      )}

                      <div className="grid grid-cols-3 gap-2 self-start">
                        {WATERMARK_ORIENTATIONS.map((o) => (
                          <button
                            type="button"
                            key={o.value}
                            onClick={() =>
                              setFieldValue("watermarkOrientation", o.value)
                            }
                            className={`h-10 rounded-lg text-[12px] font-semibold border transition-colors ${
                              isStaff ? "cursor-default" : "cursor-pointer"
                            } ${
                              values.watermarkOrientation === o.value
                                ? "bg-blue-600 border-blue-600 text-white"
                                : "border-slate-200 text-slate-600 hover:bg-slate-50"
                            }`}
                          >
                            {o.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Live preview */}
                    {(() => {
                      const rotate =
                        WATERMARK_ORIENTATIONS.find(
                          (o) => o.value === values.watermarkOrientation,
                        )?.rotate ?? -30;
                      return (
                        <div className="mt-3 h-24 rounded-lg border border-dashed border-slate-200 bg-white relative overflow-hidden flex items-center justify-center">
                          {values.watermarkType === "image" ? (
                            values.watermarkImage?.uri ? (
                              <img
                                src={values.watermarkImage.uri}
                                alt="Watermark preview"
                                className="max-h-20 max-w-[60%] object-contain select-none pointer-events-none"
                                style={{
                                  opacity: 0.15,
                                  transform: `rotate(${rotate}deg)`,
                                }}
                              />
                            ) : (
                              <span className="text-[11px] text-slate-300">
                                Watermark image preview
                              </span>
                            )
                          ) : values.watermarkText?.trim() ? (
                            <span
                              className="text-[16px] font-extrabold text-slate-300 whitespace-nowrap select-none"
                              style={{ transform: `rotate(${rotate}deg)` }}
                            >
                              {values.watermarkText}
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-300">
                              Watermark preview
                            </span>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                </CardContent>
              </Card>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 min-h-0">
              {/* ===================== Bank Details ===================== */}
              <Card className="overflow-y-auto">
                <CardHeader className="py-3 px-4">
                  <CardTitle className="text-[14px]">Bank Details</CardTitle>
                  <CardDescription className="text-[11.5px]">
                    Payment and banking information
                  </CardDescription>
                </CardHeader>
                <CardContent className="px-4 pb-4">
                  <div className="grid grid-cols-2 gap-3">
                    <Field
                      label="Bank Name"
                      icon={Landmark}
                      error={touched.bankName && errors.bankName}
                    >
                      <Input
                        value={values.bankName}
                        onChange={handleChange("bankName")}
                        onBlur={handleBlur("bankName")}
                        className="pl-10 h-10 text-[14px]"
                      />
                    </Field>

                    <Field
                      label="Account Number"
                      icon={CreditCard}
                      error={touched.accountNo && errors.accountNo}
                    >
                      <Input
                        value={values.accountNo}
                        onChange={handleChange("accountNo")}
                        onBlur={handleBlur("accountNo")}
                        inputMode="numeric"
                        maxLength={18}
                        className="pl-10 h-10 text-[14px]"
                      />
                    </Field>

                    <Field
                      label="Account Holder Name"
                      icon={User}
                      error={touched.holderName && errors.holderName}
                    >
                      <Input
                        value={values.holderName}
                        onChange={handleChange("holderName")}
                        onBlur={handleBlur("holderName")}
                        maxLength={25}
                        className="pl-10 h-10 text-[14px]"
                      />
                    </Field>

                    <Field
                      label="IFSC Code"
                      icon={Banknote}
                      error={touched.ifsc && errors.ifsc}
                    >
                      <Input
                        value={values.ifsc}
                        onChange={(e) =>
                          setFieldValue("ifsc", e.target.value.toUpperCase())
                        }
                        onBlur={handleBlur("ifsc")}
                        maxLength={20}
                        className="pl-10 h-10 text-[14px] uppercase"
                      />
                    </Field>

                    <Field
                      label="Branch"
                      icon={Landmark}
                      error={touched.branch && errors.branch}
                    >
                      <Input
                        value={values.branch}
                        onChange={handleChange("branch")}
                        onBlur={handleBlur("branch")}
                        maxLength={20}
                        className="pl-10 h-10 text-[14px]"
                      />
                    </Field>

                    <Field
                      label="UPI ID"
                      icon={QrCode}
                      error={touched.upiId && errors.upiId}
                    >
                      <Input
                        value={values.upiId}
                        onChange={handleChange("upiId")}
                        onBlur={handleBlur("upiId")}
                        maxLength={70}
                        placeholder="name@bank"
                        className="pl-10 h-10 text-[14px]"
                      />
                    </Field>
                  </div>
                </CardContent>
              </Card>

              {/* ===================== Invoice Settings ===================== */}
              <Card className="overflow-y-auto">
                <CardHeader className="py-3 px-4">
                  <CardTitle className="text-[14px]">
                    Invoice Settings
                  </CardTitle>
                  <CardDescription className="text-[11.5px]">
                    Configure invoice preferences
                  </CardDescription>
                </CardHeader>
                <CardContent className="px-4 pb-4 space-y-2.5">
                  <div className="grid grid-cols-2 gap-3">
                    <Field
                      label="Invoice Prefix *"
                      icon={FileText}
                      error={touched.invoicePrefix && errors.invoicePrefix}
                    >
                      <Input
                        value={values.invoicePrefix}
                        onChange={(e) =>
                          setFieldValue(
                            "invoicePrefix",
                            e.target.value.toUpperCase(),
                          )
                        }
                        onBlur={handleBlur("invoicePrefix")}
                        maxLength={8}
                        placeholder="e.g. INV"
                        className="pl-10 h-10 text-[14px] uppercase"
                      />
                    </Field>

                    <Field
                      label="Invoice Start Number"
                      icon={FileText}
                      error={
                        touched.invoiceStartNumber && errors.invoiceStartNumber
                      }
                    >
                      <Input
                        value={values.invoiceStartNumber}
                        onChange={handleChange("invoiceStartNumber")}
                        onBlur={handleBlur("invoiceStartNumber")}
                        inputMode="numeric"
                        className="pl-10 h-10 text-[14px]"
                      />
                    </Field>
                  </div>

                  <div>
                    <Label className="mb-1.5 block text-slate-700 text-[12.5px]">
                      Invoice Terms &amp; Conditions
                    </Label>
                    <div
                      className={`rounded-lg border border-slate-200 overflow-hidden
                      [&_.ck-editor__editable]:min-h-[120px]
                      [&_.ck-editor__editable]:text-[13px]
                      [&_.ck-editor__editable]:px-3
                      [&_.ck-toolbar]:rounded-t-lg
                      [&_.ck-toolbar]:border-0
                      [&_.ck-editor__editable]:border-0 ${
                        isStaff ? "pointer-events-none opacity-80" : ""
                      }`}
                    >
                      <TermsEditor
                        value={values.invoiceTerms}
                        onChange={(html) => {
                          if (!isStaff) setFieldValue("invoiceTerms", html);
                        }}
                      />
                    </div>
                    {!isStaff && (
                      <p className="text-[11px] text-slate-400 mt-1">
                        Use the toolbar to add bold, lists, or line breaks —
                        formatting will reflect exactly on your printed
                        invoices.
                      </p>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </fieldset>
      </form>

      {/* Bottom action bar — staff-er jonno hide (Save / Cancel thakbe na) */}
      {!isStaff && (
        <div className="bg-white border-t border-slate-200 px-5 sm:px-6 py-2.5 shrink-0">
          <div className="max-w-7xl mx-auto flex justify-end gap-3">
            <Button
              type="button"
              variant="outline"
              className="px-6"
              onClick={handleCancel}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button
              type="button"
              className="px-6"
              onClick={handleSubmit}
              disabled={saving}
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="w-4 h-4 mr-2" />
                  Save Profile
                </>
              )}
            </Button>
          </div>
        </div>
      )}

      <SignaturePadModal
        open={signaturePadOpen}
        onClose={() => setSignaturePadOpen(false)}
        onSave={(file) => handleFileSelect("signature", file)}
      />
    </div>
  );
}

function SignaturePadModal({ open, onClose, onSave }) {
  const canvasRef = useRef(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef({ x: 0, y: 0 });
  const [isEmpty, setIsEmpty] = useState(true);

  // Modal khulle canvas ready koro (high-DPI screen-e sharp rakhar jonno)
  useEffect(() => {
    if (!open) return;
    setIsEmpty(true);

    const t = setTimeout(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const ratio = window.devicePixelRatio || 1;
      canvas.width = rect.width * ratio;
      canvas.height = rect.height * ratio;
      const ctx = canvas.getContext("2d");
      ctx.scale(ratio, ratio);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, rect.width, rect.height);
      ctx.lineWidth = 2.5;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#111827";
    }, 50);

    return () => clearTimeout(t);
  }, [open]);

  const getPoint = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const handlePointerDown = (e) => {
    e.preventDefault();
    canvasRef.current.setPointerCapture?.(e.pointerId);
    drawingRef.current = true;
    const p = getPoint(e);
    lastPointRef.current = p;

    // Ekta dot-o jate ake (just click korle)
    const ctx = canvasRef.current.getContext("2d");
    ctx.beginPath();
    ctx.arc(p.x, p.y, 1.2, 0, Math.PI * 2);
    ctx.fillStyle = "#111827";
    ctx.fill();
    setIsEmpty(false);
  };

  const handlePointerMove = (e) => {
    if (!drawingRef.current) return;
    e.preventDefault();
    const ctx = canvasRef.current.getContext("2d");
    const p = getPoint(e);
    ctx.beginPath();
    ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    lastPointRef.current = p;
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, rect.width, rect.height);
    setIsEmpty(true);
  };

  const handleSave = () => {
    const canvas = canvasRef.current;
    if (!canvas || isEmpty) return;

    // White background ke transparent kore PNG banano (invoice-e sundor dekhabe)
    const out = document.createElement("canvas");
    out.width = canvas.width;
    out.height = canvas.height;
    const octx = out.getContext("2d");
    octx.drawImage(canvas, 0, 0);

    const imgData = octx.getImageData(0, 0, out.width, out.height);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      // jeta white-er kachakachi, oita transparent
      const brightness = (d[i] + d[i + 1] + d[i + 2]) / 3;
      if (brightness > 245) {
        d[i + 3] = 0;
      } else if (brightness > 200) {
        // edge smooth rakhar jonno partial alpha
        d[i + 3] = Math.round(((245 - brightness) / 45) * 255);
      }
    }
    octx.putImageData(imgData, 0, 0);

    out.toBlob((blob) => {
      if (!blob) {
        toast.error("Failed to create signature");
        return;
      }
      const file = new File([blob], "signature.png", { type: "image/png" });
      onSave(file);
      onClose();
    }, "image/png");
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white rounded-2xl shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
          <h3 className="text-[15px] font-semibold text-slate-800 flex items-center gap-2">
            <PenLine className="w-4 h-4 text-blue-600" />
            Draw your signature
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-slate-100 text-slate-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4">
          <div className="relative rounded-xl border-2 border-dashed border-slate-300 bg-white overflow-hidden">
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="w-full h-56 cursor-crosshair touch-none block"
            />
            {isEmpty && (
              <span className="absolute inset-0 flex items-center justify-center text-sm text-slate-300 pointer-events-none select-none">
                Sign here using your mouse or touch
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 px-4 py-3 border-t border-slate-100 bg-slate-50">
          <Button
            type="button"
            variant="outline"
            onClick={handleClear}
            disabled={isEmpty}
            className="gap-1.5"
          >
            <Eraser className="w-4 h-4" />
            Clear
          </Button>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="button" onClick={handleSave} disabled={isEmpty}>
              Use Signature
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Field({ label, icon: Icon, error, children }) {
  return (
    <div>
      <Label className="mb-1.5 block text-slate-700 text-[13px]">{label}</Label>
      <div className="relative">
        {Icon && (
          <Icon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 z-10 pointer-events-none" />
        )}
        {children}
      </div>
      {error && <p className="text-[11.5px] text-red-500 mt-1">{error}</p>}
    </div>
  );
}

function ImageUploadBox({
  value,
  onSelect,
  onRemove,
  inputRef,
  icon: Icon,
  label,
  sublabel,
  compact,
  readOnly,
}) {
  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          // same file abar select korle jate onChange fire hoy
          e.target.value = "";
          onSelect(file);
        }}
      />
      {value ? (
        <div className="relative inline-block">
          <img
            src={value.uri}
            alt="preview"
            className={`${compact ? "w-full h-20" : "w-40 h-24"} object-contain rounded-lg border border-slate-200 bg-slate-50`}
          />
          {!value.isOriginal && (
            <Badge
              variant="secondary"
              className="absolute -top-2 -left-2 text-[9px] px-1.5 py-0"
            >
              New
            </Badge>
          )}
          {!readOnly && (
            <button
              type="button"
              onClick={onRemove}
              className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-red-500 text-white flex items-center justify-center hover:bg-red-600 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      ) : readOnly ? (
        <div
          className={`w-full border-2 border-dashed border-slate-200 rounded-xl ${
            compact ? "py-3" : "py-8"
          } flex items-center justify-center text-[11px] text-slate-400`}
        >
          Not added
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className={`w-full border-2 border-dashed border-slate-200 rounded-xl ${
            compact ? "py-3" : "py-8"
          } flex flex-col items-center justify-center gap-1.5 hover:border-blue-300 hover:bg-blue-50/40 transition-colors cursor-pointer`}
        >
          <Icon
            className={
              compact ? "w-5 h-5 text-blue-500" : "w-8 h-8 text-blue-500"
            }
          />
          <span
            className={`font-medium text-slate-700 ${compact ? "text-[11px]" : "text-sm"}`}
          >
            {label}
          </span>
          {sublabel && (
            <span className="text-[10px] text-slate-400">{sublabel}</span>
          )}
        </button>
      )}
    </div>
  );
}
