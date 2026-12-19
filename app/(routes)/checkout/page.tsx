"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import axios from "axios";
import toast from "react-hot-toast";
import { useUser } from "@clerk/nextjs";
import { Banknote, CreditCard, ShoppingBag } from "lucide-react";

import Image from "next/image";

import Footer from "@/components/footer";
import { imageUrlForColor, resolveImageUrl } from "@/lib/images";
import { Button } from "@/components/ui/button";
import useCart from "@/hooks/use-cart";
import useDeliveryDetails from "@/hooks/use-delivery-details";
import useTasteProfile from "@/hooks/use-taste-profile";
import {
  isValidDeliveryDetails,
  normalizeDeliveryDetails,
} from "@/lib/delivery-details";
import { formatDeliveryEstimate } from "@/lib/shipping";
import {
  LAST_ORDER_STORAGE_KEY,
  validateCheckoutCustomer,
  type CheckoutFieldErrors,
} from "@/lib/checkout";
import { formatPrice } from "@/lib/format";
import { GOVERNORATES } from "@/lib/governorates";
import FreeShippingProgress from "@/components/free-shipping-progress";
import { DISABLED_GOVERNORATE_MESSAGE } from "@/lib/shipping";
import { useStoreTheme } from "@/components/store-theme-context";
import {
  ZOMA_DEMO_BANNER,
  ZOMA_DEMO_ORDER_MESSAGE,
  ZOMA_PHONE_DISPLAY,
  ZOMA_WHATSAPP_NUMBER,
} from "@/lib/zoma-preset";
import {
  isPricedShippingRate,
  UNPRICED_GOVERNORATE_MESSAGE,
} from "@/lib/hardening";

type ShippingRateItem = {
  governorate: string;
  price: number;
  enabled?: boolean;
  priced?: boolean;
  deliveryEstimate?: string;
};

function newIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `checkout-${Date.now()}-${Math.random().toString(36).slice(2, 14)}`;
}

const inputClass = (hasError?: string) =>
  `flex h-12 w-full border-2 bg-white px-3 py-2 text-base font-semibold outline-none transition focus:shadow-hard ${
    hasError ? "border-red-600" : "border-ink"
  }`;

const CheckoutPage = () => {
  const router = useRouter();
  // ZOMA demo preset: browsing/cart work for the pitch, but no real
  // order can be submitted (server enforces the same guard).
  const isZomaDemo = useStoreTheme() === "zoma";
  const items = useCart((state) => state.items);
  const governorate = useCart((state) => state.governorate);
  const setGovernorate = useCart((state) => state.setGovernorate);
  const removeAllCart = useCart((state) => state.removeAllCart);
  const sanitizedNotice = useCart((state) => state.sanitizedNotice);
  const clearSanitizedNotice = useCart(
    (state) => state.clearSanitizedNotice
  );

  const [isMounted, setIsMounted] = useState(false);
  const [rates, setRates] = useState<ShippingRateItem[]>([]);
  const [ratesLoaded, setRatesLoaded] = useState(false);
  const [freeShippingThreshold, setFreeShippingThreshold] = useState(0);
  const [form, setForm] = useState({
    customerName: "",
    customerPhone: "",
    address: "",
    notes: "",
  });
  const [fieldErrors, setFieldErrors] = useState<CheckoutFieldErrors>({});
  const [submitting, setSubmitting] = useState(false);
  // Coupons phase: applied coupon preview from the server (code +
  // discount). The server re-validates and recomputes at submit; this
  // state is display only.
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountAmount: number;
  } | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [prefilled, setPrefilled] = useState(false);
  // Smart-recovery phase: explicit opt-in to save this cart + get ONE
  // WhatsApp reminder if she does not finish. Unchecked by default;
  // nothing is stored until she ticks it with a valid mobile.
  const [recoveryConsent, setRecoveryConsent] = useState(false);
  // Kids theme: gift wrap + card. Fee is display-only here (from
  // /api/shipping); the server re-reads the setting at submit.
  const [giftWrap, setGiftWrap] = useState(false);
  const [giftMessage, setGiftMessage] = useState("");
  const [giftWrapFee, setGiftWrapFee] = useState(0);
  // Saved-address phase: saved delivery details (account mirror or
  // guest localStorage) prefill the form. Fields the customer has
  // already touched in this session are never overwritten, even if
  // the account copy arrives after they started typing.
  const { isSignedIn, user } = useUser();
  const savedDetails = useDeliveryDetails((state) => state.details);
  const touchedFieldsRef = useRef<Set<string>>(new Set());
  // One key per checkout attempt: kept across retries of this page so a
  // lost response / double submit can never create a duplicate order.
  const idempotencyKeyRef = useRef<string>("");
  if (!idempotencyKeyRef.current) {
    idempotencyKeyRef.current = newIdempotencyKey();
  }

  useEffect(() => setIsMounted(true), []);

  // Prefill from saved details whenever they become available (local
  // guest copy instantly, account copy after profile-sync fetches).
  // Untouched fields follow the saved copy; touched fields are the
  // customer's own typing and always win. The prefilled governorate
  // goes through setGovernorate exactly like a manual selection, so
  // the shipping calculation below reacts identically.
  useEffect(() => {
    if (!savedDetails || !isValidDeliveryDetails(savedDetails)) return;
    const touched = touchedFieldsRef.current;

    setForm((current) => {
      const next = { ...current };
      if (!touched.has("customerName")) next.customerName = savedDetails.name;
      if (!touched.has("customerPhone"))
        next.customerPhone = savedDetails.phone;
      if (!touched.has("address")) next.address = savedDetails.address;
      return next;
    });
    if (!touched.has("governorate")) {
      setGovernorate(savedDetails.governorate);
    }
    setPrefilled(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedDetails]);

  useEffect(() => {
    axios
      .get("/api/shipping")
      .then(({ data }) => {
        setRates(data.rates ?? []);
        setFreeShippingThreshold(Number(data.freeShippingThreshold) || 0);
        setGiftWrapFee(Math.max(0, Number(data.giftWrapFee) || 0));
        setRatesLoaded(true);
      })
      .catch((error) => console.error("Error getting shipping rates", error));
  }, []);

  const subtotal = useMemo(
    () =>
      items.reduce((total, item) => total + Number(item.totalPrice ?? 0), 0),
    [items]
  );
  // Hardening: only enabled AND priced governorates can take orders.
  const enabledRates = rates.filter((rate) => isPricedShippingRate(rate));
  const selectedRate = enabledRates.find(
    (rate) => rate.governorate === governorate
  );
  const selectedDisabled =
    ratesLoaded &&
    !!governorate &&
    rates.some(
      (rate) => rate.governorate === governorate && rate.enabled === false
    );
  const selectedUnpriced =
    ratesLoaded &&
    !!governorate &&
    !selectedDisabled &&
    !selectedRate;
  // Confirm stays blocked until a priced governorate is chosen (the
  // saved/prefilled governorate triggers this on load exactly like a
  // manual selection, since both flow through the same state).
  const shippingReady = ratesLoaded && Boolean(selectedRate);

  // Saved/cart governorate disabled or unpriced since it was chosen:
  // clear it and explain, instead of submitting into a rejection.
  useEffect(() => {
    if (!selectedDisabled && !selectedUnpriced) return;
    setGovernorate("");
    setFieldErrors((current) => ({
      ...current,
      governorate: selectedDisabled
        ? DISABLED_GOVERNORATE_MESSAGE
        : UNPRICED_GOVERNORATE_MESSAGE,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDisabled, selectedUnpriced]);
  const discountAmount = appliedCoupon
    ? Math.min(appliedCoupon.discountAmount, subtotal)
    : 0;
  const discountedSubtotal = Math.max(0, subtotal - discountAmount);
  // Same rule as the server: free-shipping threshold is judged after
  // the coupon discount.
  const isFreeShipping =
    freeShippingThreshold > 0 &&
    discountedSubtotal >= freeShippingThreshold;
  const shippingCost = !selectedRate
    ? 0
    : isFreeShipping
    ? 0
    : selectedRate.price;
  const grandTotal =
    discountedSubtotal + shippingCost + (giftWrap ? giftWrapFee : 0);

  const cartItemsPayload = () =>
    items.map((item) => ({
      productId: item.id,
      color: item.color ?? null,
      size: item.size ?? null,
      quantity: item.quantity,
    }));

  const applyCoupon = async (code: string) => {
    const trimmed = code.trim();
    if (!trimmed || applyingCoupon) return;
    setApplyingCoupon(true);
    setCouponError(null);
    try {
      const { data } = await axios.post("/api/coupons/validate", {
        code: trimmed,
        customerPhone: form.customerPhone.trim(),
        items: cartItemsPayload(),
      });
      setAppliedCoupon({
        code: data.code,
        discountAmount: Number(data.discountAmount) || 0,
      });
      setCouponInput(data.code);
      toast.success("تم تطبيق كود الخصم 🎉");
    } catch (error: any) {
      setAppliedCoupon(null);
      setCouponError(
        error?.response?.data?.error ?? "كود الخصم غير صالح."
      );
    } finally {
      setApplyingCoupon(false);
    }
  };

  const removeCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput("");
    setCouponError(null);
  };

  // Cart changed under an applied coupon: re-validate silently so the
  // previewed discount (and minimum-subtotal rule) stays truthful.
  const subtotalRef = useRef(subtotal);
  useEffect(() => {
    if (subtotalRef.current === subtotal) return;
    subtotalRef.current = subtotal;
    if (appliedCoupon) {
      applyCoupon(appliedCoupon.code);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subtotal]);

  useEffect(() => {
    if (isZomaDemo || !recoveryConsent || items.length === 0) return;
    const phone = form.customerPhone.replace(/[\s-]/g, "");
    if (!/^01\d{9}$/.test(phone)) return;
    const timer = window.setTimeout(() => {
      axios
        .post("/api/saved-cart", {
          phone,
          consent: true,
          source: "checkout",
          customerName: form.customerName.trim() || undefined,
          items: cartItemsPayload(),
        })
        .catch(() => {});
    }, 1200);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recoveryConsent, form.customerPhone, form.customerName, items]);

  const updateField = (field: keyof typeof form, value: string) => {
    touchedFieldsRef.current.add(field);
    setForm((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isZomaDemo) {
      toast.error(ZOMA_DEMO_ORDER_MESSAGE);
      return;
    }
    if (submitting || items.length === 0) return;

    const errors = validateCheckoutCustomer({ ...form, governorate });
    if (
      governorate &&
      !(GOVERNORATES as readonly string[]).includes(governorate)
    ) {
      errors.governorate = "اختر محافظة من القائمة.";
    }
    if (selectedDisabled) {
      errors.governorate = DISABLED_GOVERNORATE_MESSAGE;
    }
    if (!shippingReady && !errors.governorate) {
      errors.governorate = governorate
        ? UNPRICED_GOVERNORATE_MESSAGE
        : "اختر المحافظة عشان نحسب الشحن والإجمالي.";
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      toast.error("راجع البيانات المظللة وحاول مرة أخرى.");
      return;
    }

    setSubmitting(true);
    try {
      // Identifiers only — the server recomputes every price and total.
      const { data } = await axios.post("/api/checkout", {
        customerName: form.customerName.trim(),
        customerPhone: form.customerPhone.trim(),
        governorate,
        address: form.address.trim(),
        notes: form.notes.trim(),
        paymentMethod: "cod",
        couponCode: appliedCoupon?.code ?? null,
        giftWrap,
        giftMessage: giftWrap ? giftMessage.trim() : "",
        idempotencyKey: idempotencyKeyRef.current,
        items: items.map((item) => ({
          productId: item.id,
          color: item.color ?? null,
          size: item.size ?? null,
          quantity: item.quantity,
        })),
      });

      // Saved-address phase: remember these delivery details for the
      // next order (account when signed in, this device when guest).
      // Fire-and-forget — a failed save must never fail or block an
      // order that already succeeded.
      const submittedDetails = normalizeDeliveryDetails({
        name: form.customerName,
        phone: form.customerPhone,
        governorate,
        address: form.address,
      });
      if (isValidDeliveryDetails(submittedDetails)) {
        if (isSignedIn && user?.id) {
          useDeliveryDetails
            .getState()
            .setAccountDetails(user.id, submittedDetails);
          axios.put("/api/profile", submittedDetails).catch(() => {});
        } else {
          useDeliveryDetails.getState().setGuestDetails(submittedDetails);
        }
      }

      try {
        sessionStorage.setItem(
          LAST_ORDER_STORAGE_KEY,
          JSON.stringify(data.order)
        );
      } catch {
        // Confirmation page falls back to a neutral state without it.
      }
      // Smart package 2: a placed order is the strongest taste
      // signal (size/category/color), stored on-device only.
      for (const item of items) {
        useTasteProfile
          .getState()
          .record(item, "purchase", { size: item.size, color: item.color });
      }
      removeAllCart();
      router.push("/checkout/confirmation");
    } catch (error: any) {
      const serverFieldErrors = error?.response?.data?.fieldErrors;
      if (serverFieldErrors && typeof serverFieldErrors === "object") {
        setFieldErrors(serverFieldErrors);
      }
      if (error?.response?.data?.couponError) {
        // Coupon exhausted/invalid between preview and submit: clear
        // it so the customer consciously retries at the shown total.
        setAppliedCoupon(null);
        setCouponError(error.response.data.error);
      }
      toast.error(
        error?.response?.data?.error ??
          "حدث خطأ أثناء تأكيد الطلب. حاول مرة أخرى."
      );
      setSubmitting(false);
    }
  };

  if (!isMounted) return null;

  return (
    <div>
      <div className="mx-auto min-h-screen max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <h1 className="text-[26px] font-extrabold lg:text-[32px]">
          إتمام الطلب
          <span className="mt-2 block h-1.5 w-16 bg-brand" />
        </h1>
        <p className="mt-3 font-semibold text-neutral-600">
          {isZomaDemo
            ? "جرّبي تجربة الشراء كاملة في نسخة العرض — تأكيد الطلب متوقف هنا."
            : "املأ بياناتك وهنتصل بيك لتأكيد الطلب — الدفع عند الاستلام، ومن غير ما تحتاج تعمل حساب."}
        </p>
        {sanitizedNotice ? (
          <div
            role="status"
            className="mt-4 flex items-start justify-between gap-3 rounded-3xl border-2 border-dashed border-brand bg-[#FFF3D6] px-4 py-3 font-bold leading-relaxed"
          >
            <p>{sanitizedNotice}</p>
            <button
              type="button"
              onClick={clearSanitizedNotice}
              aria-label="إغلاق التنبيه"
              className="shrink-0 font-black text-brand-dark"
            >
              ✕
            </button>
          </div>
        ) : null}
        {isZomaDemo && (
          <div className="mt-4 rounded-3xl border-2 border-dashed border-brand bg-[#E3F2E9] px-4 py-3 font-bold leading-relaxed">
            <p>{ZOMA_DEMO_BANNER}</p>
            <p className="mt-1 text-sm font-semibold text-neutral-700">
              {ZOMA_DEMO_ORDER_MESSAGE}{" "}
              <a
                href={`https://wa.me/${ZOMA_WHATSAPP_NUMBER}`}
                target="_blank"
                rel="noreferrer"
                className="font-extrabold text-brand-dark underline decoration-2 underline-offset-4"
              >
                واتساب الفرع <span dir="ltr">{ZOMA_PHONE_DISPLAY}</span>
              </a>
            </p>
          </div>
        )}

        {items.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-4 py-24 text-center">
            <ShoppingBag className="h-16 w-16" />
            <p className="text-lg font-bold">سلتك فارغة.</p>
            <Button
              asChild
              className="h-12 border-2 border-ink bg-ink px-8 font-extrabold text-paper shadow-hard hover:bg-brand hover:text-white"
            >
              <Link href="/shop">كمّل تسوق</Link>
            </Button>
          </div>
        ) : (
          <form
            onSubmit={onSubmit}
            noValidate
            className="mt-8 grid items-start gap-10 lg:grid-cols-12"
          >
            <section className="border-2 border-ink bg-white p-5 shadow-hard sm:p-7 lg:col-span-7">
              <h2 className="text-xl font-extrabold">بيانات التوصيل</h2>
              {prefilled ? (
                <p className="mt-2 text-sm font-bold text-brand">
                  بياناتك المحفوظة جاهزة — راجعها وعدّل أي حاجة قبل التأكيد.
                </p>
              ) : null}
              <div className="mt-5 grid gap-5 sm:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <label htmlFor="customerName" className="font-bold">
                    الاسم بالكامل
                  </label>
                  <input
                    id="customerName"
                    autoComplete="name"
                    className={inputClass(fieldErrors.customerName)}
                    value={form.customerName}
                    onChange={(e) => updateField("customerName", e.target.value)}
                    aria-invalid={!!fieldErrors.customerName}
                  />
                  {fieldErrors.customerName ? (
                    <p role="alert" className="text-sm font-bold text-red-600">
                      {fieldErrors.customerName}
                    </p>
                  ) : null}
                </div>

                <div className="flex flex-col gap-2">
                  <label htmlFor="customerPhone" className="font-bold">
                    رقم الموبايل
                  </label>
                  <input
                    id="customerPhone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    dir="ltr"
                    placeholder="01xxxxxxxxx"
                    className={`${inputClass(fieldErrors.customerPhone)} text-left`}
                    value={form.customerPhone}
                    onChange={(e) => updateField("customerPhone", e.target.value)}
                    aria-invalid={!!fieldErrors.customerPhone}
                  />
                  {fieldErrors.customerPhone ? (
                    <p role="alert" className="text-sm font-bold text-red-600">
                      {fieldErrors.customerPhone}
                    </p>
                  ) : null}
                </div>

                <label className="flex cursor-pointer items-start gap-2 text-sm font-semibold text-neutral-700 sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={recoveryConsent}
                    onChange={(e) => setRecoveryConsent(e.target.checked)}
                    className="mt-0.5 h-5 w-5 shrink-0 accent-[#FF4D00]"
                  />
                  لو ما كملتش الطلب، ابعتولي تذكير واتساب واحد بلينك
                  سلة الشراء عشان أكملها.
                </label>

                <div className="flex flex-col gap-2">
                  <label htmlFor="checkoutGovernorate" className="font-bold">
                    المحافظة
                  </label>
                  <select
                    id="checkoutGovernorate"
                    className={inputClass(fieldErrors.governorate)}
                    value={governorate}
                    onChange={(e) => {
                      touchedFieldsRef.current.add("governorate");
                      setGovernorate(e.target.value);
                      setFieldErrors((current) => ({
                        ...current,
                        governorate: undefined,
                      }));
                    }}
                    aria-invalid={!!fieldErrors.governorate}
                  >
                    <option value="">اختر المحافظة</option>
                    {(ratesLoaded
                      ? enabledRates.map((rate) => rate.governorate)
                      : GOVERNORATES
                    ).map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                  {fieldErrors.governorate ? (
                    <p role="alert" className="text-sm font-bold text-red-600">
                      {fieldErrors.governorate}
                    </p>
                  ) : selectedRate?.deliveryEstimate ? (
                    <p className="text-sm font-semibold text-neutral-500">
                      {`مدة التوصيل التقديرية: ${formatDeliveryEstimate(selectedRate.deliveryEstimate)}`}
                    </p>
                  ) : null}
                </div>

                <div className="flex flex-col gap-2 sm:col-span-2">
                  <label htmlFor="address" className="font-bold">
                    العنوان بالتفصيل
                  </label>
                  <textarea
                    id="address"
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

                <div className="flex flex-col gap-2 sm:col-span-2">
                  <label htmlFor="notes" className="font-bold">
                    ملاحظات <span className="text-neutral-500">(اختياري)</span>
                  </label>
                  <textarea
                    id="notes"
                    rows={2}
                    className={`${inputClass(fieldErrors.notes)} h-auto`}
                    value={form.notes}
                    onChange={(e) => updateField("notes", e.target.value)}
                    aria-invalid={!!fieldErrors.notes}
                  />
                  {fieldErrors.notes ? (
                    <p role="alert" className="text-sm font-bold text-red-600">
                      {fieldErrors.notes}
                    </p>
                  ) : null}
                </div>
              </div>

              <h2 className="mt-8 text-xl font-extrabold">طريقة الدفع</h2>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <label className="flex cursor-pointer items-center gap-3 border-2 border-ink bg-paper p-4 font-extrabold shadow-hard">
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="cod"
                    checked
                    readOnly
                    className="h-5 w-5 accent-[#FF4D00]"
                  />
                  <Banknote className="h-6 w-6 text-brand" />
                  الدفع عند الاستلام
                </label>
                <label
                  aria-disabled="true"
                  className="flex cursor-not-allowed items-center gap-3 border-2 border-ink/25 bg-neutral-100 p-4 font-extrabold text-neutral-400"
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="online"
                    disabled
                    className="h-5 w-5"
                  />
                  <CreditCard className="h-6 w-6" />
                  دفع أونلاين
                  <span className="ms-auto bg-neutral-300 px-2 py-0.5 text-xs font-black text-neutral-600">
                    قريبًا
                  </span>
                </label>
              </div>
            </section>

            <aside className="border-2 border-ink bg-white p-5 shadow-hard sm:p-7 lg:col-span-5">
              <h2 className="text-xl font-extrabold">ملخص الطلب</h2>
              <ul className="mt-5 space-y-4">
                {items.map((item, index) => (
                  <li
                    key={`${item.id}-${item.color ?? ""}-${item.size ?? ""}-${index}`}
                    className="flex items-start justify-between gap-4 border-b border-ink/10 pb-3"
                  >
                    <div className="relative h-16 w-16 shrink-0 overflow-hidden border-2 border-ink bg-[#E3F2E9]">
                      {resolveImageUrl(
                        imageUrlForColor(item, item.color)
                      ) ? (
                        <Image
                          fill
                          src={
                            resolveImageUrl(
                              imageUrlForColor(item, item.color)
                            ) as string
                          }
                          alt={item.title || "منتج ZOMA"}
                          sizes="64px"
                          className="object-cover object-center"
                        />
                      ) : (
                        <span
                          aria-hidden
                          className="absolute inset-0 flex items-center justify-center px-1 text-center text-[10px] font-extrabold text-neutral-400"
                        >
                          صورة المنتج قريبًا
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-extrabold">
                        {item.title || "منتج ZOMA"}
                      </p>
                      <p className="mt-1 text-sm font-semibold text-neutral-500">
                        {[
                          item.color && item.color !== "Default"
                            ? item.color
                            : null,
                          item.size ? `مقاس ${item.size}` : null,
                          `الكمية ${Math.max(1, Math.floor(Number(item.quantity)) || 1)}`,
                        ]
                          .filter(Boolean)
                          .join(" / ")}
                      </p>
                    </div>
                    <p className="shrink-0 font-extrabold">
                      {formatPrice(
                        Number.isFinite(Number(item.totalPrice))
                          ? Number(item.totalPrice)
                          : 0
                      )}
                    </p>
                  </li>
                ))}
              </ul>

              <div className="mt-5 border-t border-ink/10 pt-4">
                <label htmlFor="couponCode" className="font-bold">
                  كود الخصم{" "}
                  <span className="text-neutral-500">(اختياري)</span>
                </label>
                {appliedCoupon ? (
                  <div className="mt-2 flex items-center justify-between gap-3 border-2 border-green-700 bg-green-50 px-3 py-2.5 font-extrabold text-green-800">
                    <span dir="ltr">{appliedCoupon.code}</span>
                    <span>خصم {formatPrice(discountAmount)}</span>
                    <button
                      type="button"
                      onClick={removeCoupon}
                      className="text-sm font-extrabold text-red-600 underline"
                    >
                      إزالة
                    </button>
                  </div>
                ) : (
                  <div className="mt-2 flex gap-2">
                    <input
                      id="couponCode"
                      dir="ltr"
                      placeholder="WELCOME10"
                      className={`${inputClass(couponError ?? undefined)} text-left uppercase`}
                      value={couponInput}
                      onChange={(e) => {
                        setCouponInput(e.target.value.toUpperCase());
                        setCouponError(null);
                      }}
                      aria-invalid={!!couponError}
                    />
                    <button
                      type="button"
                      disabled={applyingCoupon || !couponInput.trim()}
                      onClick={() => applyCoupon(couponInput)}
                      className="h-12 shrink-0 border-2 border-ink bg-ink px-5 font-extrabold text-paper shadow-hard hover:bg-brand hover:text-white disabled:opacity-50"
                    >
                      {applyingCoupon ? "جاري التحقق…" : "تطبيق"}
                    </button>
                  </div>
                )}
                {couponError ? (
                  <p role="alert" className="mt-2 text-sm font-bold text-red-600">
                    {couponError}
                  </p>
                ) : null}
              </div>

              {/* Kids theme: gift-ready wrap + card message. */}
              <div className="mt-5 border-2 border-ink bg-paper p-4 shadow-hard">
                <label className="flex min-h-11 cursor-pointer items-center gap-3 font-extrabold">
                  <input
                    type="checkbox"
                    checked={giftWrap}
                    onChange={(e) => setGiftWrap(e.target.checked)}
                    className="h-5 w-5 accent-[#2FA37C]"
                  />
                  تغليف هدية وكارت إهداء
                  <span className="text-sm font-bold text-neutral-500">
                    {giftWrapFee > 0 ? `+${formatPrice(giftWrapFee)}` : "مجاني"}
                  </span>
                </label>
                {giftWrap && (
                  <div className="mt-3">
                    <label htmlFor="giftMessage" className="font-bold">
                      رسالة الكارت
                    </label>
                    <textarea
                      id="giftMessage"
                      maxLength={200}
                      rows={2}
                      value={giftMessage}
                      onChange={(e) => setGiftMessage(e.target.value)}
                      placeholder="اكتبي رسالة قصيرة توصل مع الهدية…"
                      className="mt-1 w-full border-2 border-ink bg-white px-3 py-2 font-semibold"
                    />
                  </div>
                )}
              </div>

              <div className="mt-5 space-y-3">
                <div className="flex items-center justify-between font-bold">
                  <span>المجموع الفرعي</span>
                  <span>{formatPrice(subtotal)}</span>
                </div>
                {appliedCoupon && discountAmount > 0 ? (
                  <div className="flex items-center justify-between font-bold text-green-700">
                    <span>
                      خصم الكوبون (
                      <span dir="ltr">{appliedCoupon.code}</span>)
                    </span>
                    <span>-{formatPrice(discountAmount)}</span>
                  </div>
                ) : null}
                <div className="flex items-center justify-between font-bold">
                  <span>الشحن{governorate ? ` — ${governorate}` : ""}</span>
                  {!selectedRate ? (
                    <span className="text-sm text-neutral-500">
                      اختر المحافظة
                    </span>
                  ) : isFreeShipping ? (
                    <span className="font-extrabold text-green-700">شحن مجاني</span>
                  ) : (
                    <span>{formatPrice(shippingCost)}</span>
                  )}
                </div>
                {giftWrap && (
                  <div className="flex items-center justify-between font-bold">
                    <span>تغليف هدية</span>
                    <span>
                      {giftWrapFee > 0 ? formatPrice(giftWrapFee) : "مجاني"}
                    </span>
                  </div>
                )}
                <FreeShippingProgress
                  threshold={freeShippingThreshold}
                  subtotal={discountedSubtotal}
                />
                {selectedRate?.deliveryEstimate ? (
                  <p className="text-sm font-semibold text-neutral-500">
                    {`مدة التوصيل التقديرية: ${formatDeliveryEstimate(selectedRate.deliveryEstimate)}`}
                  </p>
                ) : null}
                <div className="flex items-center justify-between border-t-2 border-ink pt-4 text-lg font-extrabold">
                  <span>الإجمالي عند الاستلام</span>
                  {shippingReady ? (
                    <span className="text-brand">
                      {formatPrice(grandTotal)}
                    </span>
                  ) : (
                    <span className="text-sm font-bold text-neutral-500">
                      اختر المحافظة لحساب الإجمالي
                    </span>
                  )}
                </div>
              </div>

              <Button
                type="submit"
                disabled={isZomaDemo || submitting || !shippingReady}
                className="mt-6 h-14 w-full border-2 border-ink bg-ink text-base font-extrabold text-paper shadow-hard hover:bg-brand hover:text-white disabled:opacity-60"
              >
                {isZomaDemo
                  ? "نسخة عرض — الطلبات متوقفة"
                  : submitting
                    ? "جاري تأكيد الطلب…"
                    : !ratesLoaded
                    ? "جاري حساب الشحن…"
                    : !shippingReady
                      ? "اختر المحافظة الأول"
                      : "تأكيد الطلب"}
              </Button>
              <p className="mt-3 text-center text-sm font-semibold text-neutral-500">
                بالضغط على تأكيد الطلب هنتصل بيك لتأكيد الطلب قبل الشحن،
                وبكده أنت موافق على{" "}
                <Link
                  href="/terms"
                  className="font-extrabold text-ink underline decoration-brand decoration-2 underline-offset-4"
                >
                  الشروط والأحكام
                </Link>{" "}
                و
                <Link
                  href="/privacy"
                  className="font-extrabold text-ink underline decoration-brand decoration-2 underline-offset-4"
                >
                  سياسة الخصوصية
                </Link>
                .
              </p>
            </aside>
          </form>
        )}
      </div>
      <Footer />
    </div>
  );
};

export default CheckoutPage;
