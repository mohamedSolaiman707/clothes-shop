import Link from "next/link";
import { auth } from "@clerk/nextjs/server";
import { PackageOpen, UserRound } from "lucide-react";

import Footer from "@/components/footer";
import { Button } from "@/components/ui/button";
import { PAYMENT_METHOD_LABELS } from "@/lib/checkout";
import { db } from "@/lib/db";
import { formatPrice } from "@/lib/format";
import {
  FULFILLMENT_STATUS_BADGE_CLASSES,
  FULFILLMENT_STATUS_LABELS,
  fulfillmentStatus,
  paymentStateLabel,
} from "@/lib/order-status";
import { createTrackingToken } from "@/lib/tracking-token";
import ReviewForm from "@/components/reviews/review-form";
import ExchangeSizeButton from "@/components/exchange-size-button";
import { getReviewsForOrderItemsServer } from "@/lib/reviews-server";

export const dynamic = "force-dynamic";

// SEO phase: account pages are never indexed.
export const metadata = { title: "طلباتي", robots: { index: false, follow: false } };

// Checkout COD phase: «طلباتي» — signed-in customers see the orders that
// were attached to their Clerk account at checkout (userId), newest
// first. Guests get a friendly Arabic sign-in prompt; guest orders are
// not shown here (they were placed without an account).
const MyOrdersPage = async () => {
  let userId: string | null = null;
  try {
    // Clerk v6: auth() is async (Core 3 server helpers).
    userId = (await auth())?.userId ?? null;
  } catch {
    userId = null;
  }

  const orders = userId
    ? await db.order.findMany({
        where: { userId },
        include: {
          orderItems: true,
          // Fit Engine: exchange-request statuses per order.
          exchangeRequests: { orderBy: { createdAt: "desc" } },
        },
        orderBy: { createdAt: "desc" },
      })
    : [];

  // Reviews phase: existing reviews for delivered items, so each line
  // shows its review state / edit form instead of a blank invite.
  const deliveredItemIds = orders
    .filter((order: any) => order.status === "delivered")
    .flatMap((order: any) =>
      (order.orderItems ?? []).map((item: any) => item.id)
    );
  const reviewsByItem = await getReviewsForOrderItemsServer(
    deliveredItemIds
  ).catch(() => new Map());

  return (
    <div>
      <div className="mx-auto min-h-screen max-w-5xl px-4 py-6 sm:py-8 sm:px-6 lg:px-8">
        <h1 className="text-[24px] font-extrabold lg:text-[32px]">
          طلباتي
          <span className="mt-2 block h-1.5 w-16 bg-brand" />
        </h1>

        {!userId ? (
          <div className="mt-6 flex flex-col items-center gap-3 rounded-[1.5rem] border border-[#BFE3D2] bg-white px-5 py-8 sm:mt-10 sm:gap-4 sm:rounded-[2rem] sm:px-6 sm:py-12 text-center shadow-hard">
            <UserRound className="h-11 w-11 sm:h-14 sm:w-14" />
            <h2 className="text-xl font-extrabold sm:text-2xl">سجّل دخولك عشان تشوف طلباتك</h2>
            <p className="max-w-md font-semibold text-neutral-600">
              طلباتك اللي عملتها وانت مسجل دخول هتظهر هنا بحالتها. ولو طلبت
              كزائر، تقدر تتابع طلبك برقم الطلب ورقم موبايلك من صفحة
              التتبع.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Button
                asChild
                className="h-12 rounded-full bg-brand px-8 font-extrabold text-white shadow-hard-brand hover:bg-brand-dark"
              >
                <Link href="/sign-in">تسجيل الدخول</Link>
              </Button>
              <Button
                asChild
                variant="outline"
                className="h-12 rounded-full border border-[#BFE3D2] bg-white px-8 font-extrabold shadow-hard"
              >
                <Link href="/track">تتبع طلبك</Link>
              </Button>
              <Button
                asChild
                variant="outline"
                className="h-12 rounded-full border border-[#BFE3D2] bg-white px-8 font-extrabold shadow-hard"
              >
                <Link href="/sign-up">إنشاء حساب</Link>
              </Button>
            </div>
          </div>
        ) : orders.length === 0 ? (
          <div className="mt-6 flex flex-col items-center gap-3 rounded-[1.5rem] border border-[#BFE3D2] bg-white px-5 py-8 sm:mt-10 sm:gap-4 sm:rounded-[2rem] sm:px-6 sm:py-12 text-center shadow-hard">
            <PackageOpen className="h-11 w-11 sm:h-14 sm:w-14" />
            <h2 className="text-xl font-extrabold sm:text-2xl">لسه معملتش أي طلب</h2>
            <p className="font-semibold text-neutral-600">
              أول طلب تعمله هيظهر هنا وتقدر تتابع حالته.
            </p>
            <Button
              asChild
              className="h-12 rounded-full bg-brand px-8 font-extrabold text-white shadow-hard-brand hover:bg-brand-dark"
            >
              <Link href="/shop">ابدأ التسوق</Link>
            </Button>
          </div>
        ) : (
          <ul className="mt-6 space-y-3 sm:mt-8 sm:space-y-5">
            {orders.map((order: any) => {
              const status = fulfillmentStatus(order.status);
              const trackingToken = createTrackingToken(order.orderNumber);
              const date = new Intl.DateTimeFormat("ar-EG", {
                dateStyle: "medium",
              }).format(new Date(order.createdAt));
              return (
                <li
                  key={order.id}
                  className="rounded-[1.5rem] border border-[#BFE3D2] bg-white p-4 shadow-hard sm:p-6"
                >
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <p dir="ltr" className="text-lg font-extrabold">
                      {order.orderNumber}
                    </p>
                    <span
                      className={`inline-block rounded-full border px-2.5 py-1 text-xs font-black ${FULFILLMENT_STATUS_BADGE_CLASSES[status]}`}
                    >
                      {FULFILLMENT_STATUS_LABELS[status]}
                    </span>
                    <span className="text-sm font-semibold text-neutral-500">
                      {date}
                    </span>
                    <span className="ms-auto text-lg font-extrabold text-brand">
                      {formatPrice(order.total)}
                    </span>
                  </div>

                  <ul className="mt-4 space-y-2 border-t border-ink/10 pt-4">
                    {(order.orderItems ?? []).map((item: any) => (
                      <li
                        key={item.id}
                        className="flex items-start justify-between gap-4 text-sm"
                      >
                        <span className="font-bold">
                          {item.productName}
                          <span className="font-semibold text-neutral-500">
                            {" "}
                            —{" "}
                            {[
                              item.color,
                              item.size ? `مقاس ${item.size}` : null,
                              `× ${item.quantity ?? 1}`,
                            ]
                              .filter(Boolean)
                              .join(" / ")}
                          </span>
                        </span>
                        <span className="shrink-0 font-extrabold">
                          {formatPrice(
                            Number(item.unitPrice ?? 0) *
                              (item.quantity ?? 1)
                          )}
                        </span>
                      </li>
                    ))}
                    {/* Reviews phase: delivered lines can be reviewed
                        (server re-verifies delivered + ownership). */}
                    {order.status === "delivered"
                      ? (order.orderItems ?? []).map((item: any) => {
                          const existing = reviewsByItem.get(item.id);
                          return (
                            <li key={`review-${item.id}`} className="pt-1">
                              {/* Fit Engine: «بدّل المقاس» (signed-in
                                  ownership re-verified server-side). */}
                              <ExchangeSizeButton
                                orderItemId={item.id}
                                productName={item.productName}
                                currentSize={item.size}
                                existing={(order.exchangeRequests ?? [])
                                  .filter(
                                    (request: any) =>
                                      request.orderItemId === item.id
                                  )
                                  .map((request: any) => ({
                                    id: request.id,
                                    orderItemId: request.orderItemId,
                                    toSize: request.toSize,
                                    status: request.status ?? "pending",
                                    createdAt: new Date(
                                      request.createdAt
                                    ).toISOString(),
                                  }))}
                              />
                              <ReviewForm
                                orderItemId={item.id}
                                productName={item.productName}
                                existing={
                                  existing
                                    ? {
                                        rating: existing.rating,
                                        text: existing.text,
                                        sizeFit: existing.sizeFit,
                                        status: existing.status,
                                        createdAt: new Date(
                                          existing.createdAt
                                        ).toISOString(),
                                      }
                                    : null
                                }
                              />
                            </li>
                          );
                        })
                      : null}
                  </ul>

                  <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-ink/10 pt-3 text-sm font-semibold text-neutral-600">
                    <span>
                      الشحن:{" "}
                      {Number(order.shippingCost ?? 0) === 0
                        ? "مجاني"
                        : formatPrice(order.shippingCost)}
                      {order.governorate ? ` — ${order.governorate}` : ""}
                    </span>
                    {Number(order.discountAmount ?? 0) > 0 ? (
                      <span className="text-green-700">
                        خصم الكوبون
                        {order.couponCode ? ` (${order.couponCode})` : ""}: -
                        {formatPrice(order.discountAmount)}
                      </span>
                    ) : null}
                    <span>
                      الدفع: {paymentStateLabel(order)}
                      {paymentStateLabel(order) === "مدفوع"
                        ? ` (${PAYMENT_METHOD_LABELS[order.paymentMethod] ?? order.paymentMethod})`
                        : ""}
                    </span>
                    {order.statusChangedAt ? (
                      <span>
                        آخر تحديث للحالة:{" "}
                        {new Intl.DateTimeFormat("ar-EG", {
                          dateStyle: "medium",
                        }).format(new Date(order.statusChangedAt))}
                      </span>
                    ) : null}
                    {/* Order-tracking phase: shareable secret link per
                        order (falls back to the form when no secret). */}
                    <Link
                      href={
                        trackingToken
                          ? `/track/${trackingToken}`
                          : `/track?order=${order.orderNumber}`
                      }
                      className="ms-auto font-extrabold text-brand underline decoration-2 underline-offset-4 hover:text-ink"
                    >
                      تتبع الطلب
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <Footer />
    </div>
  );
};

export default MyOrdersPage;
