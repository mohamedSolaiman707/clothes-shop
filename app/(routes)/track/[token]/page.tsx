import Link from "next/link";
import { PackageSearch } from "lucide-react";

import Footer from "@/components/footer";
import OrderTrackingView from "@/components/order-tracking-view";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { toTrackingPayload } from "@/lib/tracking";
import { verifyTrackingToken } from "@/lib/tracking-token";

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
        include: { orderItems: true },
      })
    : null;

  return (
    <div>
      <div className="mx-auto min-h-screen max-w-3xl px-4 py-10 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-black lg:text-4xl">
          تتبع طلبك
          <span className="mt-2 block h-1.5 w-16 bg-brand" />
        </h1>

        {order ? (
          <div className="mt-8">
            <OrderTrackingView order={toTrackingPayload(order)} />
          </div>
        ) : (
          <div className="mt-10 flex flex-col items-center gap-4 border-2 border-ink bg-white px-6 py-16 text-center shadow-hard">
            <PackageSearch className="h-14 w-14" />
            <h2 className="text-2xl font-black">رابط التتبع ده مش صالح</h2>
            <p className="max-w-md font-semibold text-neutral-600">
              يمكن الرابط اتنسخ ناقص أو اتغيّر. متقلقش — تقدر تتابع طلبك
              برقم الطلب ورقم موبايلك من صفحة التتبع.
            </p>
            <Button
              asChild
              className="h-12 border-2 border-ink bg-ink px-8 font-black text-paper shadow-hard hover:bg-brand hover:text-white"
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
