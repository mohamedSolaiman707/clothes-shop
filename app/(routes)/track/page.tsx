"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { http as axios } from "@/lib/http";
import { PackageSearch } from "lucide-react";

import Footer from "@/components/footer";
import OrderTrackingView from "@/components/order-tracking-view";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { TrackingPayload } from "@/lib/tracking";

// Order-tracking phase: fallback form — order number + the mobile used
// at checkout. The server answers with ONE generic error for any
// mismatch (no order enumeration). The secret-link view lives at
// /track/<token>; this page is the way back when the link is lost.
const TrackForm = () => {
  const searchParams = useSearchParams();
  const [orderNumber, setOrderNumber] = useState(
    searchParams.get("order") ?? ""
  );
  const [phone, setPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [order, setOrder] = useState<TrackingPayload | null>(null);
  // Fit Engine: keep the verified pair so «بدّل المقاس» can re-verify
  // ownership server-side without asking again.
  const [credentials, setCredentials] = useState<{
    orderNumber: string;
    phone: string;
  } | null>(null);

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const { data } = await axios.post("/api/track", {
        orderNumber,
        phone,
      });
      setOrder(data.order as TrackingPayload);
      setCredentials({ orderNumber, phone });
    } catch (err: any) {
      setOrder(null);
      setError(
        err?.response?.data?.error ??
          "مش لاقيين طلب بالبيانات دي. اتأكد من رقم الطلب ورقم الموبايل اللي طلبت بيه وحاول مرة أخرى."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <div className="mx-auto min-h-screen max-w-3xl px-4 py-6 sm:py-10 sm:px-6 lg:px-8">
        <h1 className="text-[24px] font-extrabold lg:text-[32px]">
          تتبع طلبك
          <span className="mt-2 block h-1.5 w-16 bg-brand" />
        </h1>
        <p className="mt-3 font-semibold text-neutral-600">
          اكتب رقم الطلب ورقم الموبايل اللي طلبت بيه، وهنوريك حالة طلبك على
          طول — من غير ما تحتاج حساب.
        </p>

        <form
          onSubmit={onSubmit}
          className="mt-6 rounded-[1.5rem] border border-[#BFE3D2] bg-white p-5 shadow-hard sm:mt-8 sm:p-8"
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="flex flex-col gap-2">
              <span className="font-extrabold">رقم الطلب</span>
              <Input
                dir="ltr"
                value={orderNumber}
                onChange={(event) => setOrderNumber(event.target.value)}
                placeholder="ZOMA-XXXXXX"
                autoComplete="off"
                className="h-12 border-2 border-ink text-left font-bold shadow-hard"
              />
            </label>
            <label className="flex flex-col gap-2">
              <span className="font-extrabold">رقم الموبايل</span>
              <Input
                dir="ltr"
                inputMode="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder="01xxxxxxxxx"
                autoComplete="tel"
                className="h-12 border-2 border-ink text-left font-bold shadow-hard"
              />
            </label>
          </div>

          {error ? (
            <p
              role="alert"
              className="mt-5 border-2 border-brand bg-brand/10 p-3 font-bold text-brand"
            >
              {error}
            </p>
          ) : null}

          <Button
            type="submit"
            disabled={submitting || !orderNumber.trim() || !phone.trim()}
            className="mt-6 h-12 w-full rounded-full bg-brand px-6 font-extrabold text-white shadow-hard-brand hover:bg-brand-dark disabled:opacity-60"
          >
            <PackageSearch className="ms-2 h-5 w-5" />
            {submitting ? "بندور على طلبك…" : "تتبع الطلب"}
          </Button>
        </form>

        {order ? (
          <div className="mt-6 sm:mt-8">
            <OrderTrackingView
              order={order}
              orderNumber={credentials?.orderNumber}
              phone={credentials?.phone}
            />
          </div>
        ) : null}
      </div>
      <Footer />
    </div>
  );
};

// useSearchParams must sit inside a Suspense boundary (Next 15 prerender
// rule — the same fix as the suspense-fix phase).
const TrackPage = () => (
  <Suspense fallback={null}>
    <TrackForm />
  </Suspense>
);

export default TrackPage;
