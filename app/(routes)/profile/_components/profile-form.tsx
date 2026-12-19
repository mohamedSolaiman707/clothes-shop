"use client";

import { FormEvent, useEffect, useState } from "react";
import { http as axios } from "@/lib/http";
import { toast } from "@/lib/toast";
import { useAuthState } from "@/providers/clerk-gate";

import { Button } from "@/components/ui/button";
import useDeliveryDetails from "@/hooks/use-delivery-details";
import {
  normalizeDeliveryDetails,
  validateDeliveryDetails,
  type DeliveryDetails,
  type DeliveryFieldErrors,
} from "@/lib/delivery-details";
import { GOVERNORATES } from "@/lib/governorates";

// Saved-address phase: «بياناتي» form — the signed-in customer views
// and edits the one saved delivery address used to prefill checkout.
// Loads the authoritative copy from /api/profile (falling back to the
// local store mirror if the fetch fails), saves via PUT, and keeps
// the local store in step so checkout reflects the edit immediately.

const inputClass = (hasError?: string) =>
  `flex h-12 w-full border-2 bg-white px-3 py-2 text-base font-semibold outline-none transition focus:shadow-hard ${
    hasError ? "border-red-600" : "border-ink"
  }`;

const emptyForm: DeliveryDetails = {
  name: "",
  phone: "",
  governorate: "",
  address: "",
};

const ProfileForm = () => {
  const { userId } = useAuthState();
  const [form, setForm] = useState<DeliveryDetails>(emptyForm);
  const [fieldErrors, setFieldErrors] = useState<DeliveryFieldErrors>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [hasSaved, setHasSaved] = useState(false);
  // Shipping-upgrade phase: governorates the admin disabled. A saved
  // disabled governorate stays visible (marked) so the customer can
  // see and change it; it just cannot be newly chosen for checkout.
  const [disabledGovernorates, setDisabledGovernorates] = useState<string[]>(
    []
  );

  useEffect(() => {
    axios
      .get("/api/shipping")
      .then(({ data }) => {
        const rates = Array.isArray(data?.rates) ? data.rates : [];
        setDisabledGovernorates(
          rates
            .filter((rate: any) => rate?.enabled === false)
            .map((rate: any) => String(rate.governorate))
        );
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;

    // Instant paint from the local mirror while the fetch runs.
    const local = useDeliveryDetails.getState().details;
    if (local) {
      setForm(local);
      setHasSaved(true);
    }

    axios
      .get("/api/profile")
      .then(({ data }) => {
        if (cancelled) return;
        if (data?.profile) {
          const profile = normalizeDeliveryDetails(data.profile);
          setForm(profile);
          setHasSaved(true);
          if (userId) {
            useDeliveryDetails.getState().setAccountDetails(userId, profile);
          }
        }
      })
      .catch(() => {
        if (!cancelled && !local) {
          toast.error("حصلت مشكلة واحنا بنجيب بياناتك. حدّث الصفحة وحاول مرة أخرى.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateField = (field: keyof DeliveryDetails, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;

    const details = normalizeDeliveryDetails(form);
    const errors = validateDeliveryDetails(details);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      toast.error("راجع البيانات المظللة وحاول مرة أخرى.");
      return;
    }

    setSaving(true);
    try {
      const { data } = await axios.put("/api/profile", details);
      const saved = normalizeDeliveryDetails(data?.profile ?? details);
      setForm(saved);
      setHasSaved(true);
      if (userId) {
        useDeliveryDetails.getState().setAccountDetails(userId, saved);
      }
      toast.success("اتحفظت بياناتك");
    } catch (error: any) {
      const serverFieldErrors = error?.response?.data?.fieldErrors;
      if (serverFieldErrors && typeof serverFieldErrors === "object") {
        setFieldErrors(serverFieldErrors);
      }
      toast.error(
        error?.response?.data?.error ??
          "حصلت مشكلة واحنا بنحفظ بياناتك. حاول مرة أخرى."
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading && !hasSaved) {
    return (
      <div
        aria-label="جاري تحميل بياناتك"
        className="mt-5 space-y-4 border-2 border-ink bg-white p-4 shadow-hard sm:mt-8 sm:p-7"
      >
        <div className="h-12 animate-pulse bg-neutral-200" />
        <div className="h-12 animate-pulse bg-neutral-200" />
        <div className="h-24 animate-pulse bg-neutral-200" />
      </div>
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="mt-5 border-2 border-ink bg-white p-4 shadow-hard sm:mt-8 sm:p-7"
    >
      <h2 className="text-lg font-extrabold sm:text-xl">بيانات التوصيل</h2>
      <p className="mt-1.5 text-sm font-semibold leading-relaxed text-neutral-600 sm:mt-2 sm:text-base">
        {hasSaved
          ? "دي البيانات اللي هتلاقيها جاهزة في صفحة إتمام الطلب. عدّلها هنا في أي وقت."
          : "احفظ بياناتك مرة واحدة وهتلاقيها جاهزة في كل طلب بعد كده."}
      </p>

      <div className="mt-4 grid gap-4 sm:mt-5 sm:gap-5 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <label htmlFor="profileName" className="font-bold">
            الاسم بالكامل
          </label>
          <input
            id="profileName"
            autoComplete="name"
            className={inputClass(fieldErrors.name)}
            value={form.name}
            onChange={(e) => updateField("name", e.target.value)}
            aria-invalid={!!fieldErrors.name}
          />
          {fieldErrors.name ? (
            <p role="alert" className="text-sm font-bold text-red-600">
              {fieldErrors.name}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="profilePhone" className="font-bold">
            رقم الموبايل
          </label>
          <input
            id="profilePhone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            dir="ltr"
            placeholder="01xxxxxxxxx"
            className={`${inputClass(fieldErrors.phone)} text-left`}
            value={form.phone}
            onChange={(e) => updateField("phone", e.target.value)}
            aria-invalid={!!fieldErrors.phone}
          />
          {fieldErrors.phone ? (
            <p role="alert" className="text-sm font-bold text-red-600">
              {fieldErrors.phone}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="profileGovernorate" className="font-bold">
            المحافظة
          </label>
          <select
            id="profileGovernorate"
            className={inputClass(fieldErrors.governorate)}
            value={form.governorate}
            onChange={(e) => updateField("governorate", e.target.value)}
            aria-invalid={!!fieldErrors.governorate}
          >
            <option value="">اختر المحافظة</option>
            {GOVERNORATES.filter(
              (name) =>
                !disabledGovernorates.includes(name) ||
                name === form.governorate
            ).map((name) => (
              <option key={name} value={name}>
                {disabledGovernorates.includes(name)
                  ? `${name} (غير متاحة للشحن حاليًا)`
                  : name}
              </option>
            ))}
          </select>
          {fieldErrors.governorate ? (
            <p role="alert" className="text-sm font-bold text-red-600">
              {fieldErrors.governorate}
            </p>
          ) : disabledGovernorates.includes(form.governorate) ? (
            <p role="alert" className="text-sm font-bold text-red-600">
              المحافظة المحفوظة مش متاحة للشحن حاليًا — اختر محافظة تانية
              عشان تقدر تكمل طلباتك.
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-2 sm:col-span-2">
          <label htmlFor="profileAddress" className="font-bold">
            العنوان بالتفصيل
          </label>
          <textarea
            id="profileAddress"
            autoComplete="street-address"
            rows={3}
            placeholder="المنطقة، الشارع، رقم العمارة والدور، وأقرب علامة مميزة"
            className={`${inputClass(fieldErrors.address)} h-auto`}
            value={form.address}
            onChange={(e) => updateField("address", e.target.value)}
            aria-invalid={!!fieldErrors.address}
          />
          {fieldErrors.address ? (
            <p role="alert" className="text-sm font-bold text-red-600">
              {fieldErrors.address}
            </p>
          ) : null}
        </div>
      </div>

      <Button
        type="submit"
        disabled={saving}
        className="mt-5 h-12 w-full text-sm sm:mt-6 sm:h-14 sm:text-base border-2 border-ink bg-ink font-extrabold text-paper shadow-hard hover:bg-brand hover:text-white disabled:opacity-60 sm:w-auto sm:px-12"
      >
        {saving ? "جاري الحفظ…" : "حفظ البيانات"}
      </Button>
    </form>
  );
};

export default ProfileForm;
