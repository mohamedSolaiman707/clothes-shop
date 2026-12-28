"use client";

import { useEffect } from "react";
import Link from "next/link";
import {
  Check,
  CheckCircle2,
  MessageCircle,
  PackageX,
  Undo2,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import ExchangeSizeButton from "@/components/exchange-size-button";
import { WHATSAPP_NUMBER } from "@/lib/brand";
import { saveRecentOrder } from "@/lib/recent-orders";
import { PAYMENT_METHOD_LABELS } from "@/lib/checkout";
import { formatPrice } from "@/lib/format";
import {
  FULFILLMENT_STATUS_BADGE_CLASSES,
  FULFILLMENT_STATUS_LABELS,
  paymentStateLabel,
} from "@/lib/order-status";
import {
  TRACKING_STEPS,
  isTerminalTrackingStatus,
  trackingStepIndex,
  type TrackingPayload,
} from "@/lib/tracking";

// Order-tracking phase: the shared status view behind BOTH the secret
// tracking link (/track/<token>) and the fallback form (/track).
// Shows status timeline + items + totals only — never name/phone/address.
const OrderTrackingView = ({
  order,
  trackingToken,
  orderNumber,
  phone,
}: {
  order: TrackingPayload;
  /** Fit Engine: credentials for «بدّل المقاس» (guest token, or the
   *  tracking form's order-number + mobile). Signed-in owners are
   *  verified by session server-side and need neither. */
  trackingToken?: string;
  orderNumber?: string;
  phone?: string;
}) => {
  useEffect(() => {
    if (trackingToken) saveRecentOrder({ orderNumber: order.orderNumber, trackingToken });
  }, [order.orderNumber, trackingToken]);
  const stepIndex = trackingStepIndex(order.status);
  const terminal = isTerminalTrackingStatus(order.status);
  const fmtDate = (iso: string) =>
    new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium" }).format(
      new Date(iso)
    );
  const date = fmtDate(order.createdAt);
  const statusDate = order.statusChangedAt
    ? fmtDate(order.statusChangedAt)
    : null;
  const delivered = order.status === "delivered";

  return (
    <div>
      <section className="rounded-[1.5rem] border border-[#BFE3D2] bg-white p-5 shadow-hard sm:p-8">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div>
            <p className="text-sm font-bold text-neutral-500">رقم الطلب</p>
            <p dir="ltr" className="text-xl font-extrabold tracking-wide sm:text-2xl">
              {order.orderNumber}
            </p>
          </div>
          <span
            className={`inline-block rounded-full border px-3 py-1 text-sm font-extrabold ${FULFILLMENT_STATUS_BADGE_CLASSES[order.status]}`}
          >
            {FULFILLMENT_STATUS_LABELS[order.status]}
          </span>
          <span className="ms-auto text-sm font-semibold text-neutral-500">
            {date}
          </span>
        </div>

        {delivered ? (
          <div className="mt-6 border-2 border-ink bg-emerald-50 p-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-7 w-7 shrink-0 text-emerald-600" />
              <div>
                <p className="text-lg font-extrabold">تم التسليم بنجاح 🎉</p>
                <p className="mt-1 font-semibold text-neutral-700">
                  {statusDate
                    ? `استلمت طلبك يوم ${statusDate}. `
                    : ""}
                  نتمنى القطعة تعجبك! ولو محتاج استبدال مقاس أو أي
                  مساعدة، شوف{" "}
                  <Link
                    href="/returns"
                    className="font-extrabold text-brand-dark underline decoration-2 underline-offset-4"
                  >
                    سياسة الاسترجاع والاستبدال
                  </Link>{" "}
                  أو كلمنا واتساب.
                </p>
              </div>
            </div>
          </div>
        ) : null}

        {terminal ? (
          <div className="mt-6 border-2 border-ink bg-paper p-4">
            <div className="flex items-start gap-3">
              {order.status === "cancelled" ? (
                <PackageX className="mt-0.5 h-7 w-7 shrink-0 text-brand" />
              ) : (
                <Undo2 className="mt-0.5 h-7 w-7 shrink-0 text-brand" />
              )}
              <div>
                <p className="text-lg font-extrabold">
                  {order.status === "cancelled"
                    ? "تم إلغاء الطلب"
                    : "تم إرجاع الطلب"}
                </p>
                <p className="mt-1 font-semibold text-neutral-700">
                  {order.status === "cancelled"
                    ? "الطلب ده اتلغى ومش هيتشحن. لو ده مش بطلبك أو عايز تطلب من جديد، كلمنا واتساب وهنساعدك."
                    : "الطلب ده اتسجل كمُرتجع. لو محتاج أي مساعدة بخصوصه أو بخصوص الاستبدال، كلمنا واتساب."}
                  {statusDate ? ` (آخر تحديث: ${statusDate})` : ""}
                </p>
              </div>
            </div>
          </div>
        ) : (
          <ol className="mt-6 flex items-start sm:mt-8">
            {TRACKING_STEPS.map((step, index) => {
              const done = index < stepIndex;
              const current = index === stepIndex;
              return (
                <li
                  key={step.key}
                  className="relative flex flex-1 flex-col items-center text-center"
                >
                  {index > 0 ? (
                    // Connector from this step's centre back to the
                    // previous step's centre (inline-start side in RTL).
                    <span
                      aria-hidden
                      className={`absolute top-5 h-1 w-full ${
                        index <= stepIndex ? "bg-brand" : "bg-ink/15"
                      }`}
                      style={{ insetInlineEnd: "50%" }}
                    />
                  ) : null}
                  <span
                    className={`relative z-10 flex h-10 w-10 items-center justify-center rounded-full border-2 border-ink font-extrabold ${
                      done || current
                        ? "bg-brand text-white"
                        : "bg-white text-neutral-400"
                    } ${current ? "shadow-hard" : ""}`}
                  >
                    {done ? <Check className="h-5 w-5" /> : index + 1}
                  </span>
                  <span
                    className={`mt-2 px-1 text-xs font-black sm:text-sm ${
                      current
                        ? "text-brand"
                        : done
                          ? "text-ink"
                          : "text-neutral-400"
                    }`}
                  >
                    {step.label}
                  </span>
                </li>
              );
            })}
          </ol>
        )}

        {/* Bosta customer phase: human shipment status + tracking
            link + courier note. Payload fields are null unless the
            admin Bosta toggle is on, so nothing renders when off. */}
        {order.bostaTrackingNumber && order.bostaCustomerStatus ? (
          <div
            className={`mt-5 rounded-2xl border p-4 text-center ${
              order.bostaCustomerStatus.tone === "problem"
                ? "border-amber-300 bg-amber-50"
                : order.bostaCustomerStatus.tone === "done"
                  ? "border-[#BFE3D2] bg-emerald-50"
                  : "border-[#BFE3D2] bg-[#F4FBF7]"
            }`}
          >
            <p className="text-base font-extrabold">
              {order.bostaCustomerStatus.text}
            </p>
            {order.bostaCustomerStatus.courierNote &&
            order.status === "shipped" ? (
              <p className="mt-1 text-sm font-semibold text-neutral-600">
                المندوب هيكلمك قبل ما يوصل، خلي موبايلك قريب منك.
              </p>
            ) : null}
            <p className="mt-2 text-sm font-bold text-neutral-700">
              رقم تتبع الشحنة عند Bosta:{" "}
              <span dir="ltr" className="font-extrabold">
                {order.bostaTrackingNumber}
              </span>
              {order.bostaTrackingUrl ? (
                <>
                  {" — "}
                  <a
                    href={order.bostaTrackingUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="font-extrabold text-brand-dark underline decoration-2 underline-offset-4"
                  >
                    تابعي الشحنة عند Bosta
                  </a>
                </>
              ) : null}
            </p>
          </div>
        ) : null}

        {order.codAmountToPrepare ? (
          <p className="mt-4 rounded-2xl bg-[#FFFBF2] px-4 py-3 text-center text-base font-extrabold text-[#1F7A5C] ring-1 ring-[#BFE3D2]">
            جهزي {formatPrice(order.codAmountToPrepare)} كاش عند الاستلام
          </p>
        ) : null}

        {!terminal && !delivered && statusDate ? (
          <p className="mt-4 text-center text-sm font-semibold text-neutral-500">
            آخر تحديث للحالة: {statusDate}
          </p>
        ) : null}

        {!terminal && order.status === "pending_confirmation" ? (
          <p className="mt-6 text-center font-semibold text-neutral-600">
            هنتصل بيك لتأكيد الطلب قبل الشحن، فخلي موبايلك قريب منك.
          </p>
        ) : null}
      </section>

      <section className="mt-6 rounded-[1.5rem] border border-[#BFE3D2] bg-white p-5 shadow-hard sm:p-8">
        <h2 className="text-xl font-extrabold">ملخص الطلب</h2>
        <ul className="mt-5 space-y-4">
          {order.items.map((item, index) => (
            <li
              key={index}
              className="flex items-start justify-between gap-4 border-b border-ink/10 pb-3"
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
                {delivered ? (
                  <ExchangeSizeButton
                    orderItemId={item.id}
                    productName={item.productName}
                    currentSize={item.size}
                    existing={(order.exchangeRequests ?? []).filter(
                      (request) => request.orderItemId === item.id
                    )}
                    trackingToken={trackingToken}
                    orderNumber={orderNumber}
                    phone={phone}
                  />
                ) : null}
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
              <span>
                خصم الكوبون{order.couponCode ? ` (${order.couponCode})` : ""}
              </span>
              <span>-{formatPrice(order.discountAmount)}</span>
            </div>
          ) : null}
          <div className="flex items-center justify-between">
            <span>
              الشحن{order.governorate ? ` — ${order.governorate}` : ""}
            </span>
            <span>
              {order.shippingCost === 0
                ? "شحن مجاني"
                : formatPrice(order.shippingCost)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span>الدفع</span>
            <span>
              {paymentStateLabel(order)}
              {order.isPaid
                ? ` (${PAYMENT_METHOD_LABELS[order.paymentMethod] ?? order.paymentMethod})`
                : ""}
            </span>
          </div>
          <div className="flex items-center justify-between border-t-2 border-ink pt-4 text-lg font-extrabold">
            <span>{order.isPaid ? "الإجمالي" : "الإجمالي عند الاستلام"}</span>
            <span className="text-brand">{formatPrice(order.total)}</span>
          </div>
        </div>
      </section>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <Button
          asChild
          variant="outline"
          className="h-12 flex-1 border-2 border-ink px-6 font-extrabold shadow-hard"
        >
          <a
            href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
              `أهلًا ZOMA، عايزة أستفسر عن طلبي رقم ${order.orderNumber}.`
            )}`}
            target="_blank"
            rel="noreferrer"
          >
            <MessageCircle className="ms-2 h-5 w-5" />
            محتاج مساعدة؟ كلمنا واتساب
          </a>
        </Button>
        <Button
          asChild
          className="h-12 flex-1 rounded-full bg-brand px-6 font-extrabold text-white shadow-hard-brand hover:bg-brand-dark"
        >
          <Link href="/shop">كمّل تسوق</Link>
        </Button>
      </div>
    </div>
  );
};

export default OrderTrackingView;
