import Link from "next/link";
import { PackageSearch } from "lucide-react";

import Footer from "@/components/footer";
import OrderTrackingView from "@/components/order-tracking-view";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { toTrackingPayload } from "@/lib/tracking";
import { verifyTrackingToken } from "@/lib/tracking-token";
import ReviewForm from "@/components/reviews/review-form";
import { getReviewsForOrderItemsServer } from "@/lib/reviews-server";
import { getBostaEnabledServer } from "@/lib/store-settings-server";

export const dynamic = "force-dynamic";

// Order-tracking phase: secret tracking link (/track/<token>). The token
// is an HMAC signature over the order number (lib/tracking-token.ts) —
// unguessable, nothing stored. Invalid/tampered links get a friendly
// Arabic error pointing at the fallback form, revealing nothing.
const TrackTokenPage = async ({
  params,
}: {
  params: Promise<{ token: string }>;
}) => {
  const { token } = await params;
  const orderNumber = verifyTrackingToken(decodeURIComponent(token));

  const order = orderNumber
    ? await db.order.findUnique({
        where: { orderNumber },
        include: {
          orderItems: true,
          // Fit Engine: exchange-request statuses on the tracking view.
          exchangeRequests: { orderBy: { createdAt: "desc" } },
        },
      })
    : null;

  // Reviews phase: guests review through this same signed link once
  // the order is delivered (server re-verifies token + delivered).
  const reviewsByItem =
    order && order.status === "delivered"
      ? await getReviewsForOrderItemsServer(
          (order.orderItems ?? []).map((item: any) => item.id)
        ).catch(() => new Map())
      : new Map();

  return (
    <div>
      <div className="mx-auto min-h-screen max-w-3xl px-4 py-6 sm:py-10 sm:px-6 lg:px-8">
        <h1 className="text-[24px] font-extrabold lg:text-[32px]">
          تتبع طلبك
          <span className="mt-2 block h-1.5 w-16 bg-brand" />
        </h1>

        {order ? (
          <div className="mt-6 sm:mt-8">
            <OrderTrackingView
              order={toTrackingPayload(order, {
                bostaEnabled: await getBostaEnabledServer(),
              })}
              trackingToken={decodeURIComponent(token)}
            />
            {order.status === "delivered" ? (
              <div className="mt-6 space-y-4 rounded-[1.5rem] border border-[#BFE3D2] bg-white p-4 shadow-hard sm:p-6">
                <h2 className="text-xl font-extrabold">
                  وصلتك القطع؟ قيّمها ⭐
                </h2>
                <p className="text-sm font-semibold text-neutral-600">
                  تقييمك بيساعد عملاء تانيين يختاروا المقاس الصح، وبيظهر
                  باسمك الأول بس بعد مراجعته.
                </p>
                {(order.orderItems ?? []).map((item: any) => {
                  const existing = reviewsByItem.get(item.id);
                  return (
                    <div
                      key={item.id}
                      className="border-t border-ink/10 pt-4"
                    >
                      <p className="mb-2 font-bold">{item.productName}</p>
                      <ReviewForm
                        orderItemId={item.id}
                        productName={item.productName}
                        trackingToken={decodeURIComponent(token)}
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
                    </div>
                  );
                })}
              </div>
            ) : null}
          </div>
        ) : (
          <div className="mt-6 flex flex-col items-center gap-3 rounded-[1.5rem] border border-[#BFE3D2] bg-white px-5 py-8 sm:mt-10 sm:gap-4 sm:rounded-[2rem] sm:px-6 sm:py-12 text-center shadow-hard">
            <PackageSearch className="h-11 w-11 sm:h-14 sm:w-14" />
            <h2 className="text-xl font-extrabold sm:text-2xl">رابط التتبع ده مش صالح</h2>
            <p className="max-w-md font-semibold text-neutral-600">
              يمكن الرابط اتنسخ ناقص أو اتغيّر. متقلقش — تقدر تتابع طلبك
              برقم الطلب ورقم موبايلك من صفحة التتبع.
            </p>
            <Button
              asChild
              className="h-12 rounded-full bg-brand px-8 font-extrabold text-white shadow-hard-brand hover:bg-brand-dark"
            >
              <Link href="/track">تتبع برقم الطلب والموبايل</Link>
            </Button>
          </div>
        )}
      </div>
      <Footer />
    </div>
  );
};

export default TrackTokenPage;
