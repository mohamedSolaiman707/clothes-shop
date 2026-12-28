"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Check,
  CheckCircle2,
  Copy,
  MessageCircle,
  PackageSearch,
  ShoppingBag,
} from "lucide-react";

import Footer from "@/components/footer";
import { Button } from "@/components/ui/button";
import { WHATSAPP_NUMBER } from "@/lib/brand";
import {
  LAST_ORDER_STORAGE_KEY,
  PAYMENT_METHOD_LABELS,
  type PlacedOrderSummary,
} from "@/lib/checkout";
import { formatPrice } from "@/lib/format";
import { saveRecentOrder } from "@/lib/recent-orders";

// Checkout COD phase: shown right after a successful order. The summary
// comes from the server response stashed in sessionStorage by /checkout —
// a direct visit without a just-placed order gets a neutral state, never
// fake order data.
const ConfirmationPage = () => {
  const [order, setOrder] = useState<PlacedOrderSummary | null>(null);
  const [checked, setChecked] = useState(false);
  const [copied, setCopied] = useState(false);
  // Bosta customer phase: COD-prepare line only when the admin
  // Bosta toggle is on (same gate as the trust line).
  const [bostaEnabled, setBostaEnabled] = useState(false);
  useEffect(() => {
    fetch("/api/shipping")
      .then((res) => res.json())
      .then((data) => setBostaEnabled(data?.bostaEnabled === true))
      .catch(() => setBostaEnabled(false));
  }, []);

  // Order-tracking phase: the secret tracking link rides along in the
  // sessionStorage summary, so it survives a refresh in this tab. If it
  // is ever lost, /track (order number + mobile) is the way back.
  const trackingPath = order?.trackingToken
    ? `/track/${order.trackingToken}`
    : null;
  const trackingUrl =
    trackingPath && typeof window !== "undefined"
      ? `${window.location.origin}${trackingPath}`
      : trackingPath;

  const copyTrackingLink = async () => {
    if (!trackingUrl) return;
    try {
      await navigator.clipboard.writeText(trackingUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(LAST_ORDER_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (
          parsed &&
          typeof parsed.orderNumber === "string" &&
          Array.isArray(parsed.items)
        ) {
          setOrder(parsed as PlacedOrderSummary);
          saveRecentOrder({ orderNumber: parsed.orderNumber, trackingToken: parsed.trackingToken });
        }
      }
    } catch {
      setOrder(null);
    }
    setChecked(true);
  }, []);

  return (
    <div>
      <div className="mx-auto min-h-screen max-w-3xl px-4 py-6 sm:py-10 sm:px-6 lg:px-8">
        {!checked ? null : !order ? (
          <div className="flex flex-col items-center gap-4 py-12 text-center sm:py-24">
            <ShoppingBag className="h-11 w-11 sm:h-16 sm:w-16" />
            <h1 className="text-xl font-extrabold sm:text-2xl">مفيش طلب لسه اتأكد هنا</h1>
            <p className="font-semibold text-neutral-600">
              لو لسه عاملة طلب، تقدري تتابعي حالته برقم الطلب ورقم موبايلك، أو هتلاقيه في «طلباتي» لو كنتِ مسجلة دخول.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Button
                asChild
                className="h-12 rounded-full bg-[#2FA37C] px-8 font-extrabold text-white shadow-sm hover:bg-[#278A6A]"
              >
                <Link href="/track">تابعي طلبك</Link>
              </Button>
              <Button
                asChild
                variant="outline"
                className="h-12 rounded-full bg-white px-8 font-extrabold text-[#1F7A5C] ring-1 ring-[#2FA37C] hover:bg-[#E3F2E9]"
              >
                <Link href="/my-orders">طلباتي</Link>
              </Button>
            </div>
          </div>
        ) : (
          <>
            <div className="rounded-[28px] bg-white p-5 text-center sm:p-8 ring-1 ring-[#DDEEE5] sm:p-8">
              <CheckCircle2 className="mx-auto h-12 w-12 sm:h-16 sm:w-16 text-[#2FA37C]" />
              <h1 className="mt-4 text-2xl font-extrabold sm:text-3xl">تم استلام طلبك 🎉</h1>
              <p className="mt-2 font-semibold text-neutral-600">
                هنتصل بيكي من ZOMA لتأكيد الطلب قبل الشحن، فخلي موبايلك قريب منك.
              </p>
              <p className="mt-5 text-sm font-bold text-neutral-500">
                رقم الطلب
              </p>
              <p
                dir="ltr"
                className="mt-1 inline-block rounded-full bg-[#FFFBF2] px-5 py-2 ring-1 ring-[#BFE3D2] text-xl font-extrabold sm:text-2xl tracking-wide"
              >
                {order.orderNumber}
              </p>
            </div>

            {/* Order-tracking phase: secret link (one tap) + save-it
                actions; the /track form is the fallback if it is lost. */}
            <section className="mt-6 rounded-[28px] bg-[#E3F2E9] p-5 ring-1 ring-[#BFE3D2] sm:p-8">
              <h2 className="flex items-center gap-2 text-xl font-extrabold">
                <PackageSearch className="h-6 w-6 text-[#2FA37C]" />
                تابعي حالة طلبك
              </h2>
              <p className="mt-2 font-semibold text-neutral-600">
                {trackingPath
                  ? "ده رابط التتبع الخاص بطلبك — احتفظي بيه أو ابعتيه لنفسك على واتساب، وافتحيه في أي وقت عشان تشوفي طلبك وصل لفين."
                  : "تقدري تتابعي حالة طلبك في أي وقت برقم الطلب ورقم موبايلك من صفحة التتبع."}
              </p>
              {trackingPath && trackingUrl ? (
                <>
                  <p
                    dir="ltr"
                    className="mt-4 break-all rounded-2xl bg-white px-4 py-3 ring-1 ring-[#BFE3D2] text-left text-sm font-bold"
                  >
                    {trackingUrl}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-3">
                    <Button
                      asChild
                      className="h-12 flex-1 rounded-full bg-[#2FA37C] px-4 font-extrabold text-white shadow-sm hover:bg-[#278A6A]"
                    >
                      <Link href={trackingPath}>افتحي رابط التتبع</Link>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={copyTrackingLink}
                      className="h-12 flex-1 rounded-full bg-white px-4 font-extrabold text-[#1F7A5C] ring-1 ring-[#BFE3D2] hover:bg-[#FFFBF2]"
                    >
                      {copied ? (
                        <Check className="ms-2 h-5 w-5 text-[#2FA37C]" />
                      ) : (
                        <Copy className="ms-2 h-5 w-5" />
                      )}
                      {copied ? "اتنسخ!" : "انسخي رابط التتبع"}
                    </Button>
                    <Button
                      asChild
                      variant="outline"
                      className="h-12 flex-1 rounded-full bg-white px-4 font-extrabold text-[#1F7A5C] ring-1 ring-[#BFE3D2] hover:bg-[#FFFBF2]"
                    >
                      <a
                        href={`https://wa.me/?text=${encodeURIComponent(
                          `رابط تتبع طلبي من ZOMA (${order.orderNumber}): ${trackingUrl}`
                        )}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <MessageCircle className="ms-2 h-5 w-5" />
                        ابعتيه لنفسك على واتساب
                      </a>
                    </Button>
                  </div>
                </>
              ) : (
                <Button
                  asChild
                  className="mt-4 h-12 rounded-full bg-[#2FA37C] px-6 font-extrabold text-white shadow-sm hover:bg-[#278A6A]"
                >
                  <Link href={`/track?order=${order.orderNumber}`}>
                    تابعي طلبك
                  </Link>
                </Button>
              )}
              <p className="mt-4 text-sm font-semibold text-neutral-500">
                مش لازم تحفظي رقم الطلب: طلبك اتحفظ على الجهاز ده وهيظهر
                في صفحة «تابعي طلبك»، أو اكتبي رقم موبايلك بس هناك.
              </p>
            </section>

            <section className="mt-6 rounded-[28px] bg-white p-5 ring-1 ring-[#DDEEE5] sm:p-8">
              <h2 className="text-xl font-extrabold">ملخص الطلب</h2>
              <ul className="mt-5 space-y-4">
                {order.items.map((item, index) => (
                  <li
                    key={index}
                    className="flex items-start justify-between gap-4 border-b border-[#E3F2E9] pb-3"
                  >
                    <div>
                      <p className="font-extrabold">{item.productName}</p>
                      <p className="mt-1 text-sm font-semibold text-neutral-500">
                        {[
                          item.color,
                          item.size ? `مقاس ${item.size}` : null,
                          `الكمية ${item.quantity}`,
                        ]
                          .filter(Boolean)
                          .join(" / ")}
                      </p>
                    </div>
                    <p className="shrink-0 font-extrabold">
                      {formatPrice(item.lineTotal)}
                    </p>
                  </li>
                ))}
              </ul>
              <div className="mt-5 space-y-3 font-bold">
                <div className="flex items-center justify-between">
                  <span>المجموع الفرعي</span>
                  <span>{formatPrice(order.subtotal)}</span>
                </div>
                {order.discountAmount > 0 ? (
                  <div className="flex items-center justify-between text-green-700">
                    <span>خصم الكوبون{order.couponCode ? ` (${order.couponCode})` : ""}</span>
                    <span>-{formatPrice(order.discountAmount)}</span>
                  </div>
                ) : null}
                <div className="flex items-center justify-between">
                  <span>الشحن{order.governorate ? ` — ${order.governorate}` : ""}</span>
                  <span>
                    {order.shippingCost === 0
                      ? "شحن مجاني"
                      : formatPrice(order.shippingCost)}
                  </span>
                </div>
                {order.giftWrap ? (
                  <div className="flex items-center justify-between">
                    <span>تغليف هدية وكارت</span>
                    <span>
                      {order.giftWrapFee > 0
                        ? formatPrice(order.giftWrapFee)
                        : "مجاني"}
                    </span>
                  </div>
                ) : null}
                <div className="flex items-center justify-between">
                  <span>طريقة الدفع</span>
                  <span>
                    {PAYMENT_METHOD_LABELS[order.paymentMethod] ??
                      order.paymentMethod}
                  </span>
                </div>
                <div className="flex items-center justify-between border-t border-[#DDEEE5] pt-4 text-lg font-extrabold">
                  <span>الإجمالي عند الاستلام</span>
                  <span className="text-[#2FA37C]">{formatPrice(order.total)}</span>
                </div>
                {bostaEnabled &&
                order.paymentMethod === "cod" &&
                order.total > 0 ? (
                  <p className="rounded-2xl bg-[#FFFBF2] px-4 py-3 text-center text-base font-extrabold text-[#1F7A5C] ring-1 ring-[#BFE3D2]">
                    جهزي {formatPrice(order.total)} كاش عند الاستلام
                  </p>
                ) : null}
              </div>
            </section>

            <div className="mt-6 flex flex-wrap gap-3">
              <Button
                asChild
                className="h-12 flex-1 rounded-full bg-[#2FA37C] px-6 font-extrabold text-white shadow-sm hover:bg-[#278A6A]"
              >
                <Link href="/shop">كمّلي تسوق</Link>
              </Button>
              <Button
                asChild
                variant="outline"
                className="h-12 flex-1 rounded-full bg-white px-6 font-extrabold text-[#1F7A5C] ring-1 ring-[#2FA37C] hover:bg-[#E3F2E9]"
              >
                <a
                  href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
                    `أهلًا ZOMA، أنا لسه عاملة طلب رقم ${order.orderNumber} وعايزة أستفسر عنه.`
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <MessageCircle className="ms-2 h-5 w-5" />
                  كلمي ZOMA واتساب
                </a>
              </Button>
            </div>
          </>
        )}
      </div>
      <Footer />
    </div>
  );
};

export default ConfirmationPage;
