"use client";

import { Check, MessageCircle, PackageX, Undo2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { WHATSAPP_NUMBER } from "@/lib/brand";
import { PAYMENT_METHOD_LABELS } from "@/lib/checkout";
import { formatPrice } from "@/lib/format";
import {
  ORDER_STATUS_BADGE_CLASSES,
  ORDER_STATUS_LABELS,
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
const OrderTrackingView = ({ order }: { order: TrackingPayload }) => {
  const stepIndex = trackingStepIndex(order.status);
  const terminal = isTerminalTrackingStatus(order.status);
  const date = new Intl.DateTimeFormat("ar-EG", {
    dateStyle: "medium",
  }).format(new Date(order.createdAt));

  return (
    <div>
      <section className="border-2 border-ink bg-white p-6 shadow-hard sm:p-8">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div>
            <p className="text-sm font-bold text-neutral-500">رقم الطلب</p>
            <p dir="ltr" className="text-2xl font-black tracking-wide">
              {order.orderNumber}
            </p>
          </div>
          <span
            className={`inline-block rounded-full border px-3 py-1 text-sm font-black ${ORDER_STATUS_BADGE_CLASSES[order.status]}`}
          >
            {ORDER_STATUS_LABELS[order.status]}
          </span>
          <span className="ms-auto text-sm font-semibold text-neutral-500">
            {date}
          </span>
        </div>

        {terminal ? (
          <div className="mt-6 flex items-start gap-3 border-2 border-ink bg-paper p-4">
            {order.status === "cancelled" ? (
              <PackageX className="mt-0.5 h-6 w-6 shrink-0 text-brand" />
            ) : (
              <Undo2 className="mt-0.5 h-6 w-6 shrink-0 text-brand" />
            )}
            <p className="font-bold">
              {order.status === "cancelled"
                ? "الطلب ده اتلغى. لو ده مش بطلبك أو عايز تطلب من جديد، كلمنا واتساب وهنساعدك."
                : "الطلب ده اتسجل كمُرتجع. لو محتاج أي مساعدة بخصوصه، كلمنا واتساب."}
            </p>
          </div>
        ) : (
          <ol className="mt-8 flex items-start">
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
                    className={`relative z-10 flex h-10 w-10 items-center justify-center rounded-full border-2 border-ink font-black ${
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

        {!terminal && order.status === "pending_confirmation" ? (
          <p className="mt-6 text-center font-semibold text-neutral-600">
            هنتصل بيك لتأكيد الطلب قبل الشحن، فخلي موبايلك قريب منك.
          </p>
        ) : null}
      </section>

      <section className="mt-6 border-2 border-ink bg-white p-6 shadow-hard sm:p-8">
        <h2 className="text-xl font-black">ملخص الطلب</h2>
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
              </div>
              <p className="shrink-0 font-black">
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
            <span>طريقة الدفع</span>
            <span>
              {PAYMENT_METHOD_LABELS[order.paymentMethod] ??
                order.paymentMethod}
            </span>
          </div>
          <div className="flex items-center justify-between border-t-2 border-ink pt-4 text-lg font-black">
            <span>الإجمالي عند الاستلام</span>
            <span className="text-brand">{formatPrice(order.total)}</span>
          </div>
        </div>
      </section>

      <div className="mt-6">
        <Button
          asChild
          variant="outline"
          className="h-12 w-full border-2 border-ink px-6 font-black shadow-hard"
        >
          <a
            href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
              `أهلًا زيّ، عايز أستفسر عن طلبي رقم ${order.orderNumber}.`
            )}`}
            target="_blank"
            rel="noreferrer"
          >
            <MessageCircle className="ms-2 h-5 w-5" />
            محتاج مساعدة؟ كلمنا واتساب
          </a>
        </Button>
      </div>
    </div>
  );
};

export default OrderTrackingView;
