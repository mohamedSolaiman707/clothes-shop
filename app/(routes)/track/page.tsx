"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { http as axios } from "@/lib/http";
import { PackageSearch, Trash2 } from "lucide-react";
import Link from "next/link";

import Footer from "@/components/footer";
import OrderTrackingView from "@/components/order-tracking-view";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { TrackingPayload } from "@/lib/tracking";
import { clearRecentOrders, loadRecentOrders, type RecentOrder } from "@/lib/recent-orders";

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
  const [recent, setRecent] = useState<RecentOrder[]>([]);
  useEffect(() => { setRecent(loadRecentOrders()); }, []);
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
          تتبعي طلبك
          <span className="mt-2 block h-1.5 w-16 bg-brand" />
        </h1>
        <p className="mt-3 font-semibold text-neutral-600">
          طلباتك من الجهاز ده بتظهر هنا لوحدها، من غير ما تحتاجي تفتكري
          رقم الطلب.
        </p>

        {recent.length ? (
          <section className="mt-6 rounded-[1.5rem] border border-[#BFE3D2] bg-[#E3F2E9] p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-extrabold">طلباتك على الجهاز ده</h2>
              <button type="button" onClick={() => { clearRecentOrders(); setRecent([]); }} className="flex items-center gap-1 text-sm font-bold text-neutral-500">
                <Trash2 className="h-4 w-4" /> مسح
              </button>
            </div>
            <div className="mt-4 grid gap-3">
              {recent.map((r) => (
                <Link key={r.orderNumber} href={r.trackingToken ? `/track/${r.trackingToken}` : `/track?order=${r.orderNumber}`}
                  className="flex min-h-12 items-center justify-between rounded-2xl bg-white px-4 py-3 font-extrabold ring-1 ring-[#BFE3D2]">
                  <span dir="ltr">{r.orderNumber}</span>
                  <span className="text-sm text-[#1F7A5C]">شوفي الحالة ←</span>
                </Link>
              ))}
            </div>
          </section>
        ) : null}


        {!recent.length ? (
          <section className="mt-6 rounded-[1.5rem] border border-[#BFE3D2] bg-[#E3F2E9] p-5 text-center sm:p-6">
            <h2 className="font-extrabold">لسه مفيش طلبات على الجهاز ده</h2>
            <p className="mt-2 font-semibold text-neutral-600">
              أول ما تطلبي من الجهاز ده، طلبك هيظهر هنا لوحده وتقدري تتابعي حالته.
            </p>
            <Button asChild className="mt-4 h-11 rounded-full bg-brand px-6 font-extrabold text-white hover:bg-brand-dark">
              <Link href="/shop">ابدئي التسوق</Link>
            </Button>
          </section>
        ) : null}

        <details className="mt-6 rounded-[1.5rem] border border-[#BFE3D2] bg-white p-5 sm:p-6">
          <summary className="cursor-pointer font-extrabold">معايا رقم الطلب وعايزة التفاصيل الكاملة</summary>
        <form onSubmit={onSubmit} className="mt-5">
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


          <Button
            type="submit"
            disabled={submitting || !orderNumber.trim() || !phone.trim()}
            className="mt-6 h-12 w-full rounded-full bg-brand px-6 font-extrabold text-white shadow-hard-brand hover:bg-brand-dark disabled:opacity-60"
          >
            <PackageSearch className="ms-2 h-5 w-5" />
            {submitting ? "بندور على طلبك…" : "شوفي التفاصيل"}
          </Button>
          {error ? (
            <p role="alert" className="mt-5 rounded-2xl bg-brand/10 p-3 font-bold text-brand">
              {error}
            </p>
          ) : null}
        </form>
        </details>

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
