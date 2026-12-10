"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, MessageCircle, ShoppingBag } from "lucide-react";

import Footer from "@/components/footer";
import { Button } from "@/components/ui/button";
import { WHATSAPP_NUMBER } from "@/lib/brand";
import {
  LAST_ORDER_STORAGE_KEY,
  PAYMENT_METHOD_LABELS,
  type PlacedOrderSummary,
} from "@/lib/checkout";
import { formatPrice } from "@/lib/format";

// Checkout COD phase: shown right after a successful order. The summary
// comes from the server response stashed in sessionStorage by /checkout —
// a direct visit without a just-placed order gets a neutral state, never
// fake order data.
const ConfirmationPage = () => {
  const [order, setOrder] = useState<PlacedOrderSummary | null>(null);
  const [checked, setChecked] = useState(false);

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
        }
      }
    } catch {
      setOrder(null);
    }
    setChecked(true);
  }, []);

  return (
    <div>
      <div className="mx-auto min-h-screen max-w-3xl px-4 py-10 sm:px-6 lg:px-8">
        {!checked ? null : !order ? (
          <div className="flex flex-col items-center gap-4 py-24 text-center">
            <ShoppingBag className="h-16 w-16" />
            <h1 className="text-2xl font-black">مفيش طلب لسه اتأكد هنا</h1>
            <p className="font-semibold text-neutral-600">
              لو لسه عامل طلب، هتلاقيه في «طلباتي» لو كنت مسجل دخول، أو
              كلمنا واتساب وهنساعدك.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Button
                asChild
                className="h-12 border-2 border-ink bg-ink px-8 font-black text-paper shadow-hard hover:bg-brand hover:text-white"
              >
                <Link href="/shop">كمّل تسوق</Link>
              </Button>
              <Button
                asChild
                variant="outline"
                className="h-12 border-2 border-ink px-8 font-black shadow-hard"
              >
                <Link href="/my-orders">طلباتي</Link>
              </Button>
            </div>
          </div>
        ) : (
          <>
            <div className="border-2 border-ink bg-white p-6 text-center shadow-hard sm:p-8">
              <CheckCircle2 className="mx-auto h-16 w-16 text-green-600" />
              <h1 className="mt-4 text-3xl font-black">تم استلام طلبك 🎉</h1>
              <p className="mt-2 font-semibold text-neutral-600">
                هنتصل بيك لتأكيد الطلب قبل الشحن، فخلي موبايلك قريب منك.
              </p>
              <p className="mt-5 text-sm font-bold text-neutral-500">
                رقم الطلب
              </p>
              <p
                dir="ltr"
                className="mt-1 inline-block border-2 border-ink bg-paper px-5 py-2 text-2xl font-black tracking-wide shadow-hard"
              >
                {order.orderNumber}
              </p>
            </div>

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
                  <span>الشحن{order.governorate ? ` — ${order.governorate}` : ""}</span>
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

            <div className="mt-6 flex flex-wrap gap-3">
              <Button
                asChild
                className="h-12 flex-1 border-2 border-ink bg-ink px-6 font-black text-paper shadow-hard hover:bg-brand hover:text-white"
              >
                <Link href="/shop">كمّل تسوق</Link>
              </Button>
              <Button
                asChild
                variant="outline"
                className="h-12 flex-1 border-2 border-ink px-6 font-black shadow-hard"
              >
                <a
                  href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
                    `أهلًا زيّ، أنا لسه عامل طلب رقم ${order.orderNumber} وعايز أستفسر عنه.`
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <MessageCircle className="ms-2 h-5 w-5" />
                  كلمنا واتساب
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
