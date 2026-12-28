"use client";

// Perf phase 2: cart/checkout stay dynamic — money/stock never ISR.
export const dynamic = "force-dynamic";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { http as axios } from "@/lib/http";
import { toast } from "@/lib/toast";
import { useAuthState } from "@/providers/clerk-gate";
import { Banknote, ChevronDown, Gift, ShoppingBag, TicketPercent, Truck } from "lucide-react";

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
import { resolveGiftWrapFee } from "@/lib/kids-theme";
import { GOVERNORATES } from "@/lib/governorates";
import FreeShippingProgress from "@/components/free-shipping-progress";
import { DISABLED_GOVERNORATE_MESSAGE } from "@/lib/shipping";
import { CHECKOUT_DRAFT_KEY, CHECKOUT_TIMEOUT_MS, UNCERTAIN_ORDER_MESSAGE, cartChangeMessages, isUncertainCheckoutError } from "@/lib/resilience";
import SafeImage from "@/components/safe-image";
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


const inputClass = (hasError?: string) =>
  `flex h-12 w-full rounded-2xl border bg-white px-4 py-2 text-base font-semibold outline-none transition focus:ring-2 focus:ring-[#2FA37C]/40 ${
    hasError ? "border-red-500" : "border-[#BFE3D2]"
  }`;

const CheckoutPage = () => {
  const router = useRouter();
  const items = useCart((state) => state.items);
  const governorate = useCart((state) => state.governorate);
  const setGovernorate = useCart((state) => state.setGovernorate);
  const removeAllCart = useCart((state) => state.removeAllCart);
  const checkoutAttempt = useCart((state)=>state.checkoutAttempt);
  const ensureCheckoutAttempt = useCart((state)=>state.ensureCheckoutAttempt);
  const markCheckoutUncertain = useCart((state)=>state.markCheckoutUncertain);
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
  // Gift wrap control: hidden unless the admin enabled it (default
  // hidden — never offer wrap the brand may not provide). Settings
  // here are display-only (from /api/shipping); the server re-reads
  // them and recomputes the fee at submit.
  const [giftWrap, setGiftWrap] = useState(false);
  const [giftMessage, setGiftMessage] = useState("");
  const [giftWrapEnabled, setGiftWrapEnabled] = useState(false);
  // Bosta customer phase: trust line only when the admin toggle is
  // on (from /api/shipping) — never promise a carrier not in use.
  const [bostaEnabled, setBostaEnabled] = useState(false);
  const [giftWrapFee, setGiftWrapFee] = useState(0);
  const [giftWrapFreeAbove, setGiftWrapFreeAbove] = useState(0);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);
  // Order-transition phase: set the moment an order is confirmed,
  // BEFORE the cart is cleared, so the empty-cart branch can never
  // flash during the async navigation to the confirmation page.
  const [orderFinishing, setOrderFinishing] = useState(false);
  const [cartChanges, setCartChanges] = useState<string[]>([]);
  const [captchaToken, setCaptchaToken] = useState("");
  const captchaSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const [couponOpen, setCouponOpen] = useState(false);
  const [giftOpen, setGiftOpen] = useState(false);
  // Saved-address phase: saved delivery details (account mirror or
  // guest localStorage) prefill the form. Fields the customer has
  // already touched in this session are never overwritten, even if
  // the account copy arrives after they started typing.
  const { isSignedIn, userId } = useAuthState();
  const savedDetails = useDeliveryDetails((state) => state.details);
  const touchedFieldsRef = useRef<Set<string>>(new Set());
  // One key per checkout attempt: kept across retries of this page so a
  // lost response / double submit can never create a duplicate order.

  useEffect(() => { setIsMounted(true); try{const draft=JSON.parse(localStorage.getItem(CHECKOUT_DRAFT_KEY)??"null"); if(draft&&typeof draft==="object"){setForm(f=>({...f,customerName:String(draft.customerName??f.customerName),customerPhone:String(draft.customerPhone??f.customerPhone),address:String(draft.address??f.address),notes:String(draft.notes??f.notes)})); if(draft.governorate)setGovernorate(String(draft.governorate)); setGiftWrap(Boolean(draft.giftWrap)); setGiftMessage(String(draft.giftMessage??"")); Object.keys(draft).forEach(k=>touchedFieldsRef.current.add(k));}}catch{} }, [setGovernorate]);
  useEffect(()=>{if(!isMounted)return;try{localStorage.setItem(CHECKOUT_DRAFT_KEY,JSON.stringify({...form,governorate,giftWrap,giftMessage}));}catch{}},[isMounted,form,governorate,giftWrap,giftMessage]);
  useEffect(()=>{if(checkoutAttempt?.uncertain)setUncertain(true);},[checkoutAttempt?.uncertain]);
  useEffect(()=>{if(!items.length)return;axios.post("/api/cart/validate",{items:items.map(i=>({productId:i.id,title:i.title,color:i.color,size:i.size,quantity:i.quantity}))},{timeoutMs:8000}).then(({data})=>{const byId=new Map(items.map(i=>[i.id,i]));setCartChanges(cartChangeMessages((data.changes??[]).map((c:any)=>({...c,oldPrice:Number(byId.get(c.productId)?.finalPrice||byId.get(c.productId)?.price||0)}))));}).catch(()=>{});},[items]);
  useEffect(()=>{if(!captchaSiteKey||document.querySelector('script[src*="turnstile"]'))return;const sc=document.createElement("script");sc.src="https://challenges.cloudflare.com/turnstile/v0/api.js";sc.async=true;document.head.appendChild(sc);(window as any).__zomaCaptcha=(t:string)=>setCaptchaToken(t);},[captchaSiteKey]);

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
        const giftEnabled = data.giftWrapEnabled === true;
        setGiftWrapEnabled(giftEnabled);
        setBostaEnabled(data.bostaEnabled === true);
        setGiftWrapFee(Math.max(0, Number(data.giftWrapFee) || 0));
        setGiftWrapFreeAbove(
          Math.max(0, Number(data.giftWrapFreeAbove) || 0)
        );
        if (!giftEnabled) {
          // A restored draft may have ticked wrap before settings
          // loaded; disabled means it does not exist for her.
          setGiftWrap(false);
          setGiftOpen(false);
        }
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
  // Same rule as the server (lib/kids-theme resolveGiftWrapFee):
  // free at/above the admin threshold, else the admin fee.
  const effectiveGiftFee = resolveGiftWrapFee(
    {
      enabled: giftWrapEnabled,
      fee: giftWrapFee,
      freeAbove: giftWrapFreeAbove,
    },
    subtotal
  );
  const giftSelected = giftWrapEnabled && giftWrap;
  const grandTotal =
    discountedSubtotal + shippingCost + (giftSelected ? effectiveGiftFee : 0);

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
    if (!recoveryConsent || items.length === 0) return;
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

  // Prefetch the confirmation page while she fills the form so the
  // post-order navigation gap is as short as possible. No side
  // effects: the page only reads sessionStorage on mount.
  useEffect(()=>{router.prefetch("/checkout/confirmation");},[router]);
  const finishOrder=(order:any)=>{setOrderFinishing(true);try{sessionStorage.setItem(LAST_ORDER_STORAGE_KEY,JSON.stringify(order));}catch{} try{localStorage.removeItem(CHECKOUT_DRAFT_KEY);}catch{} removeAllCart();router.push("/checkout/confirmation");};
  const checkOrderStatus=async()=>{const key=checkoutAttempt?.key;if(!key)return false;setCheckingStatus(true);try{const {data}=await axios.get("/api/checkout/status",{params:{key},timeoutMs:8000});if(data.found&&data.order){markCheckoutUncertain(false);setUncertain(false);finishOrder(data.order);return true;}return false;}catch{return false;}finally{setCheckingStatus(false);}};
  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting || items.length === 0) return;

    const errors = validateCheckoutCustomer({ ...form, governorate });
    if (
      governorate &&
      !(GOVERNORATES as readonly string[]).includes(governorate)
    ) {
      errors.governorate = "اختاري محافظة من القائمة.";
    }
    if (selectedDisabled) {
      errors.governorate = DISABLED_GOVERNORATE_MESSAGE;
    }
    if (!shippingReady && !errors.governorate) {
      errors.governorate = governorate
        ? UNPRICED_GOVERNORATE_MESSAGE
        : "اختاري المحافظة عشان نحسب الشحن والإجمالي.";
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      toast.error("راجعي البيانات المظللة وحاولي مرة أخرى.");
      return;
    }

    if(uncertain){const found=await checkOrderStatus();if(found)return;setUncertain(false);markCheckoutUncertain(false);}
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
        giftWrap: giftSelected,
        giftMessage: giftSelected ? giftMessage.trim() : "",
        idempotencyKey: ensureCheckoutAttempt(), captchaToken,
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
        if (isSignedIn && userId) {
          useDeliveryDetails
            .getState()
            .setAccountDetails(userId, submittedDetails);
          axios.put("/api/profile", submittedDetails).catch(() => {});
        } else {
          useDeliveryDetails.getState().setGuestDetails(submittedDetails);
        }
      }


      // Smart package 2: a placed order is the strongest taste
      // signal (size/category/color), stored on-device only.
      for (const item of items) {
        useTasteProfile
          .getState()
          .record(item, "purchase", { size: item.size, color: item.color });
      }
      finishOrder(data.order);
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
      if(isUncertainCheckoutError(error)){markCheckoutUncertain(true);setUncertain(true);toast.error(UNCERTAIN_ORDER_MESSAGE);}else toast.error(error?.response?.data?.error ?? "حدث خطأ أثناء تأكيد الطلب. حاولي مرة أخرى.");
      setSubmitting(false);
    }
  };

  if (!isMounted) return <div className="mx-auto max-w-3xl px-4 py-6 sm:py-10" aria-busy="true"><div className="h-8 w-44 animate-pulse rounded-full bg-[#DDEEE5]"/><div className="mt-6 space-y-4">{[1,2,3,4].map(i=><div key={i} className="h-14 animate-pulse rounded-2xl bg-[#EEF6F1]"/>)}</div></div>;

  // While an order is being confirmed (submitting, or confirmed and
  // navigating away) an empty cart means "order placed", never
  // «سلتك فارغة». A genuinely empty cart on arrival still shows the
  // empty state exactly as before.
  const finishing = submitting || orderFinishing;

  return (
    <div>
      <div className="mx-auto min-h-screen max-w-7xl scroll-mt-16 px-4 pb-6 pt-4 sm:px-6 sm:py-8 lg:px-8">
        <h1 className="text-[20px] font-extrabold leading-tight lg:text-[32px]">
          إتمام الطلب
          <span className="mt-1.5 block h-1 w-12 rounded-full bg-[#2FA37C] lg:mt-2 lg:h-1.5 lg:w-16" />
        </h1>
        <p className="mt-2 text-sm font-semibold leading-relaxed text-neutral-600 lg:mt-3 lg:text-base">
          املأي بياناتك وهنتصل بيكي لتأكيد الطلب — الدفع عند الاستلام، ومن غير ما تحتاجي تعملي حساب.
        </p>
        {sanitizedNotice && !finishing ? (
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

        {uncertain && !finishing ? <div role="alert" className="mt-4 rounded-3xl bg-[#FFF3D6] p-4 font-bold leading-relaxed ring-1 ring-[#F3DFB8]"><p>{UNCERTAIN_ORDER_MESSAGE}</p><button type="button" disabled={checkingStatus} onClick={checkOrderStatus} className="mt-3 h-11 rounded-full bg-[#2FA37C] px-6 font-extrabold text-white disabled:opacity-50">{checkingStatus?"بنتحقق…":"اتحقق من طلبي"}</button></div>:null}
        {cartChanges.length && !finishing?<div role="status" className="mt-4 rounded-3xl bg-[#FFF7E8] p-4 font-bold leading-relaxed ring-1 ring-[#F3DFB8]"><p>حصل تحديث في سلتك قبل التأكيد:</p><ul className="mt-2 list-disc ps-5">{cartChanges.map((m,i)=><li key={i}>{m}</li>)}</ul><p className="mt-2 text-sm">الإجمالي النهائي بيتحسب من الأسعار الحالية قبل تأكيد الطلب.</p></div>:null}
        {items.length === 0 && finishing ? (
          <div
            role="status"
            aria-live="polite"
            aria-busy="true"
            className="order-transition flex min-h-[58dvh] flex-col items-center justify-center px-4 py-12 text-center sm:min-h-[62dvh] sm:py-24"
          >
            <span className="order-transition-badge relative flex h-24 w-24 items-center justify-center rounded-full bg-[#E3F2E9] ring-1 ring-[#BFE3D2] sm:h-28 sm:w-28">
              <svg
                viewBox="0 0 72 72"
                className="h-16 w-16 sm:h-[4.5rem] sm:w-[4.5rem]"
                fill="none"
                aria-hidden="true"
              >
                <circle
                  cx="36"
                  cy="36"
                  r="31"
                  pathLength={100}
                  className="order-transition-ring"
                  stroke="#2FA37C"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
                <path
                  d="M23 37.5 32.5 47 50 27"
                  pathLength={100}
                  className="order-transition-check"
                  stroke="#1F7A5C"
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <p className="mt-6 text-xl font-extrabold text-[#173F35] sm:text-2xl">
              جاري تأكيد طلبك…
            </p>
            <p className="mt-2 max-w-sm font-semibold leading-relaxed text-neutral-600">
              لحظة واحدة وهنوصلك لصفحة تأكيد الطلب.
            </p>
            <span className="order-transition-dots mt-6 flex items-center gap-1.5" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-4 py-12 text-center sm:py-24">
            <ShoppingBag className="h-11 w-11 sm:h-16 sm:w-16" />
            <p className="text-lg font-bold">سلتك فارغة.</p>
            <Button
              asChild
              className="h-12 rounded-full bg-[#2FA37C] px-8 font-extrabold text-white shadow-sm hover:bg-[#278A6A]"
            >
              <Link href="/shop">كمّلي تسوق</Link>
            </Button>
          </div>
        ) : (
          <form
            onSubmit={onSubmit}
            noValidate
            className="mt-4 grid items-start gap-4 pb-28 lg:mt-8 lg:grid-cols-12 lg:gap-10 lg:pb-0"
          >
            <section className="order-2 rounded-[24px] bg-white p-4 ring-1 ring-[#DDEEE5] sm:p-7 lg:order-1 lg:col-span-7">
              <h2 className="text-lg font-extrabold lg:text-xl">بيانات التوصيل</h2>
              {prefilled ? (
                <p className="mt-2 text-sm font-bold text-brand">
                  بياناتك المحفوظة جاهزة — راجعيها وعدّلي أي حاجة قبل التأكيد.
                </p>
              ) : null}
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <label htmlFor="customerName" className="text-sm font-bold">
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
                    <option value="">اختاري المحافظة</option>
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

              <div className="mt-5 flex scroll-mb-28 items-center gap-3 rounded-3xl bg-[#E3F2E9] p-3.5 ring-1 ring-[#BFE3D2] lg:mt-7 lg:p-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-[#2FA37C]"><Banknote size={22} /></span>
                <div>
                  <p className="font-extrabold text-[#173F35]">الدفع عند الاستلام</p>
                  <p className="text-sm font-semibold text-neutral-600">هتدفعي كاش لما طلبك يوصلك، وهنتصل بيكي للتأكيد قبل الشحن.</p>
                </div>
              </div>
              {captchaSiteKey?<div className="cf-turnstile mt-5" data-sitekey={captchaSiteKey} data-callback="__zomaCaptcha" />:null}
              <label className="mt-5 flex cursor-pointer items-start gap-2 text-sm font-semibold text-neutral-600">
                <input type="checkbox" checked={recoveryConsent} onChange={(e) => setRecoveryConsent(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[#2FA37C]" />
                لو ما كمّلتش الطلب، ابعتولي تذكير واتساب واحد بلينك السلة عشان أكمّلها.
              </label>
            </section>

            <aside className="order-1 rounded-[24px] bg-white p-4 ring-1 ring-[#DDEEE5] sm:p-7 lg:order-2 lg:col-span-5">
              <button type="button" onClick={() => setSummaryOpen((v) => !v)} aria-expanded={summaryOpen} className="flex w-full items-center justify-between gap-3 text-start lg:pointer-events-none">
                <span className="text-lg font-extrabold">ملخص الطلب <span className="text-sm font-bold text-neutral-500">({items.length} {items.length === 1 ? "قطعة" : "قطع"})</span></span>
                <span className="flex items-center gap-2 font-extrabold text-[#1F7A5C]">{shippingReady ? formatPrice(grandTotal) : formatPrice(subtotal)}<ChevronDown size={18} className={`transition lg:hidden ${summaryOpen ? "rotate-180" : ""}`} /></span>
              </button>
              <div className={`${summaryOpen ? "block" : "hidden"} lg:block`}>
              <ul className="mt-5 space-y-4">
                {items.map((item, index) => (
                  <li
                    key={`${item.id}-${item.color ?? ""}-${item.size ?? ""}-${index}`}
                    className="flex items-start justify-between gap-4 border-b border-[#E3F2E9] pb-3"
                  >
                    <div className="relative h-14 w-14 shrink-0 sm:h-16 sm:w-16 overflow-hidden border border-[#BFE3D2] bg-[#E3F2E9]">
                      {resolveImageUrl(
                        imageUrlForColor(item, item.color)
                      ) ? (
                        <SafeImage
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

              <div className="mt-5 border-t border-[#E3F2E9] pt-4">
                {!couponOpen && !appliedCoupon ? (
                  <button type="button" onClick={() => setCouponOpen(true)} className="flex min-h-11 items-center gap-2 font-extrabold text-[#1F7A5C]"><TicketPercent size={19} />عندك كود خصم؟</button>
                ) : (<>
                <label htmlFor="couponCode" className="font-bold">كود الخصم</label>
                {appliedCoupon ? (
                  <div className="mt-2 flex items-center justify-between gap-3 rounded-2xl bg-green-50 ring-1 ring-green-200 px-3 py-2.5 font-extrabold text-green-800">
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
                      className="h-12 shrink-0 rounded-full bg-[#2FA37C] px-5 font-extrabold text-white hover:bg-[#278A6A] disabled:opacity-50"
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
                </>)}
              </div>

              {/* Gift wrap: only when the admin enabled it. */}
              {giftWrapEnabled && (
              <div className="mt-4 rounded-3xl bg-[#FFF7E8] p-4 ring-1 ring-[#F3DFB8]">
                {!giftOpen && !giftWrap ? (
                  <button type="button" onClick={() => setGiftOpen(true)} className="flex min-h-11 items-center gap-2 font-extrabold text-[#8A6414]"><Gift size={19} />دي هدية؟ ضيفي تغليف هدية مولود وكارت<span className="text-sm font-bold text-neutral-500">{effectiveGiftFee > 0 ? `+${formatPrice(effectiveGiftFee)}` : "مجاني"}</span></button>
                ) : (<>
                <label className="flex min-h-11 cursor-pointer items-center gap-3 font-extrabold">
                  <input
                    type="checkbox"
                    checked={giftWrap}
                    onChange={(e) => setGiftWrap(e.target.checked)}
                    className="h-5 w-5 accent-[#2FA37C]"
                  />
                  تغليف هدية مولود وكارت إهداء
                  <span className="text-sm font-bold text-neutral-500">
                    {effectiveGiftFee > 0
                      ? `+${formatPrice(effectiveGiftFee)}`
                      : "مجاني"}
                  </span>
                </label>
                {giftWrapFreeAbove > 0 && effectiveGiftFee > 0 ? (
                  <p className="mt-1 text-sm font-semibold text-neutral-500">
                    {`مجاني للطلبات فوق ${formatPrice(giftWrapFreeAbove)}`}
                  </p>
                ) : null}
                {giftWrapFreeAbove > 0 &&
                effectiveGiftFee === 0 &&
                giftWrapFee > 0 ? (
                  <p className="mt-1 text-sm font-semibold text-green-700">
                    التغليف مجاني لطلبك
                  </p>
                ) : null}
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
                      className="mt-1 w-full bg-white ring-1 ring-[#DDEEE5] px-3 py-2 font-semibold"
                    />
                  </div>
                )}
                </>)}
              </div>
              )}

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
                {giftSelected && (
                  <div className="flex items-center justify-between font-bold">
                    <span>تغليف هدية مولود</span>
                    <span>
                      {effectiveGiftFee > 0
                        ? formatPrice(effectiveGiftFee)
                        : "مجاني"}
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
                {bostaEnabled ? (
                  <p className="flex items-center gap-1.5 text-sm font-bold text-[#1F7A5C]">
                    <Truck size={16} strokeWidth={2.4} aria-hidden />
                    الشحن والتوصيل عن طريق Bosta
                  </p>
                ) : null}
                <div className="flex items-center justify-between border-t border-[#DDEEE5] pt-4 text-lg font-extrabold">
                  <span>الإجمالي عند الاستلام</span>
                  {shippingReady ? (
                    <span className="text-brand">
                      {formatPrice(grandTotal)}
                    </span>
                  ) : (
                    <span className="text-sm font-bold text-neutral-500">
                      اختاري المحافظة لحساب الإجمالي
                    </span>
                  )}
                </div>
              </div>

              <Button
                type="submit"
                disabled={submitting || !shippingReady}
                className="mt-6 hidden h-14 w-full rounded-full bg-[#2FA37C] text-base font-extrabold text-white shadow-sm hover:bg-[#278A6A] disabled:opacity-60 lg:flex"
              >
                {submitting
                    ? "جاري تأكيد الطلب…"
                    : !ratesLoaded
                    ? "جاري حساب الشحن…"
                    : !shippingReady
                      ? "اختاري المحافظة الأول"
                      : "تأكيد الطلب"}
              </Button>
              <p className="mt-3 text-center text-sm font-semibold text-neutral-500">
                بالضغط على تأكيد الطلب هنتصل بيكي لتأكيد الطلب قبل الشحن،
                وبكده أنتِ موافقة على{" "}
                <Link
                  href="/terms"
                  className="font-extrabold text-[#1F7A5C] underline decoration-[#BFE3D2] decoration-2 underline-offset-4"
                >
                  الشروط والأحكام
                </Link>{" "}
                و
                <Link
                  href="/privacy"
                  className="font-extrabold text-[#1F7A5C] underline decoration-[#BFE3D2] decoration-2 underline-offset-4"
                >
                  سياسة الخصوصية
                </Link>
                .
              </p>
              </div>
            </aside>
            <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#DDEEE5] bg-[#FFFBF2]/95 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 shadow-[0_-6px_18px_rgba(35,64,77,0.10)] backdrop-blur lg:hidden">
              <div className="mx-auto flex max-w-xl items-center gap-3">
                <div className="shrink-0">
                  <p className="text-[11px] font-bold text-neutral-500">الإجمالي عند الاستلام</p>
                  <p className="font-extrabold leading-tight text-[#1F7A5C]">{shippingReady ? formatPrice(grandTotal) : "اختاري المحافظة"}</p>
                </div>
                <Button type="submit" disabled={submitting || !shippingReady} className="h-12 flex-1 rounded-full bg-[#2FA37C] text-sm font-extrabold text-white shadow-sm hover:bg-[#278A6A] disabled:opacity-60">
                  {submitting ? "جاري تأكيد الطلب…" : !ratesLoaded ? "جاري حساب الشحن…" : !shippingReady ? "اختاري المحافظة الأول" : "تأكيد الطلب"}
                </Button>
              </div>
            </div>
          </form>
        )}
      </div>
      <Footer />
    </div>
  );
};

export default CheckoutPage;
