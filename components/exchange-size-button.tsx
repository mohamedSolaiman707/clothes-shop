"use client";

import { useState } from "react";
import { http as axios } from "@/lib/http";
import { RefreshCcw } from "lucide-react";
import { toast } from "@/lib/toast";

import {
  EXCHANGE_STATUS_BADGE_CLASSES,
  EXCHANGE_STATUS_LABELS,
  type PublicExchangeRequest,
} from "@/lib/exchange";

// Fit Engine phase: «بدّل المقاس» for one delivered order line — used
// on the tracking page (guest token or order-number+phone) and in
// «طلباتي» (signed-in, no extra credentials). Opens a size picker fed
// by GET /api/exchange-requests (ownership re-verified server-side),
// files a pending request, and shows the request's status afterwards.
// Filing never touches stock — the admin decides from the orders
// screen and handles the physical swap.

export interface ExchangeSizeButtonProps {
  orderItemId: string;
  productName: string;
  currentSize?: string | null;
  /** Existing requests for this line (from the tracking payload). */
  existing?: PublicExchangeRequest[];
  trackingToken?: string;
  orderNumber?: string;
  phone?: string;
}

export default function ExchangeSizeButton({
  orderItemId,
  productName,
  currentSize,
  existing = [],
  trackingToken,
  orderNumber,
  phone,
}: ExchangeSizeButtonProps) {
  const [open, setOpen] = useState(false);
  const [sizes, setSizes] = useState<string[]>([]);
  const [toSize, setToSize] = useState("");
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [filed, setFiled] = useState<PublicExchangeRequest | null>(null);

  const credentials = {
    ...(trackingToken ? { trackingToken } : {}),
    ...(orderNumber ? { orderNumber } : {}),
    ...(phone ? { phone } : {}),
  };

  const latest = filed ?? existing[0] ?? null;
  const hasPending = latest?.status === "pending";

  const openPicker = async () => {
    setOpen(true);
    if (sizes.length > 0 || loading) return;
    setLoading(true);
    try {
      const { data } = await axios.get("/api/exchange-requests", {
        params: { orderItemId },
        // Credentials in headers so phone/token never land in URL logs.
        headers: {
          ...(trackingToken ? { "x-tracking-token": trackingToken } : {}),
          ...(orderNumber ? { "x-order-number": orderNumber } : {}),
          ...(phone ? { "x-order-phone": phone } : {}),
        },
      });
      setSizes(Array.isArray(data?.sizes) ? data.sizes : []);
    } catch (error: any) {
      toast.error(
        error?.response?.data?.error ??
          "حصلت مشكلة واحنا بنجيب المقاسات. حاول مرة أخرى."
      );
      setOpen(false);
    } finally {
      setLoading(false);
    }
  };

  const submit = async () => {
    if (!toSize || submitting) return;
    setSubmitting(true);
    try {
      const { data } = await axios.post("/api/exchange-requests", {
        orderItemId,
        toSize,
        note: note.trim() || undefined,
        ...credentials,
      });
      setFiled(data.request as PublicExchangeRequest);
      setOpen(false);
      toast.success("اتسجل طلب تبديل المقاس — هنراجعه ونرد عليك قريب");
    } catch (error: any) {
      toast.error(
        error?.response?.data?.error ??
          "حصلت مشكلة واحنا بنسجل طلب التبديل. حاول مرة أخرى."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mt-2">
      {latest ? (
        <p className="flex flex-wrap items-center gap-2 text-sm font-bold">
          <span
            className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-black ${EXCHANGE_STATUS_BADGE_CLASSES[latest.status]}`}
          >
            طلب تبديل لمقاس {latest.toSize}:{" "}
            {EXCHANGE_STATUS_LABELS[latest.status]}
          </span>
        </p>
      ) : null}

      {!hasPending && !open ? (
        <button
          type="button"
          onClick={openPicker}
          className="mt-1 inline-flex items-center gap-1.5 border-2 border-ink bg-white px-3 py-1.5 text-sm font-extrabold shadow-hard transition hover:bg-paper"
        >
          <RefreshCcw size={15} strokeWidth={2.6} aria-hidden />
          بدّل المقاس
        </button>
      ) : null}

      {open ? (
        <div className="mt-2 border-2 border-ink bg-paper p-3">
          <p className="text-sm font-extrabold">
            تبديل مقاس «{productName}»
            {currentSize ? ` — الحالي ${currentSize}` : ""} لمقاس:
          </p>
          {loading ? (
            <p className="mt-2 text-sm font-bold text-neutral-600">
              بنجيب المقاسات المتاحة…
            </p>
          ) : sizes.length === 0 ? (
            <p className="mt-2 text-sm font-bold text-neutral-600">
              مش لاقيين مقاسات تانية للقطعة دي — كلمنا واتساب وهنساعدك.
            </p>
          ) : (
            <div className="mt-2 flex flex-wrap gap-2">
              {sizes.map((size) => (
                <button
                  key={size}
                  type="button"
                  disabled={size === currentSize}
                  onClick={() => setToSize(size)}
                  className={`min-w-[48px] border-2 border-ink px-3 py-2 text-sm font-extrabold transition disabled:cursor-not-allowed disabled:bg-neutral-100 disabled:text-neutral-400 disabled:line-through ${
                    toSize === size
                      ? "bg-ink text-paper shadow-hard"
                      : "bg-white hover:bg-paper"
                  }`}
                >
                  {size}
                </button>
              ))}
            </div>
          )}
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            maxLength={500}
            placeholder="ملاحظة اختيارية (مثلًا: المقاس ضيق من الكتف)"
            className="mt-3 w-full border-2 border-ink bg-white px-3 py-2 text-sm font-semibold outline-none focus:shadow-hard"
          />
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!toSize || submitting}
              onClick={submit}
              className="h-11 border-2 border-ink bg-brand px-5 font-extrabold text-white shadow-hard transition hover:bg-ink hover:text-paper disabled:opacity-50"
            >
              {submitting ? "بنبعت الطلب…" : "ابعت طلب التبديل"}
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="h-11 border-2 border-ink bg-white px-5 font-extrabold shadow-hard transition hover:bg-paper"
            >
              إلغاء
            </button>
          </div>
          <p className="mt-2 text-xs font-semibold text-neutral-500">
            الطلب بيتراجع من صاحب المتجر الأول، وهنكلمك لتأكيد التبديل
            وترتيب الاستلام — خلي القطعة بحالتها الأصلية.
          </p>
        </div>
      ) : null}
    </div>
  );
}
