"use client";

import { useState } from "react";
import { http as axios } from "@/lib/http";
import { toast } from "@/lib/toast";
import { Star } from "lucide-react";

import {
  REVIEW_EDIT_WINDOW_DAYS,
  SIZE_FIT_LABELS,
  isWithinReviewEditWindow,
  type SizeFit,
} from "@/lib/reviews";

export interface ExistingReview {
  rating: number;
  text: string | null;
  sizeFit: SizeFit | null;
  status: string;
  createdAt: string;
}

// Reviews phase: «قيّم القطعة» form for ONE delivered order item. Used
// from «طلباتي» (account ownership) and from the tracking-link page
// (trackingToken ownership) — the server re-verifies both, plus the
// delivered status, on every submit.
export default function ReviewForm({
  orderItemId,
  productName,
  trackingToken,
  existing,
}: {
  orderItemId: string;
  productName: string;
  trackingToken?: string;
  existing?: ExistingReview | null;
}) {
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(existing?.rating ?? 0);
  const [hover, setHover] = useState(0);
  const [text, setText] = useState(existing?.text ?? "");
  const [sizeFit, setSizeFit] = useState<SizeFit | "">(existing?.sizeFit ?? "");
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  const editable =
    !existing || isWithinReviewEditWindow(existing.createdAt);

  if (done) {
    return (
      <p className="text-sm font-bold text-green-700">
        شكرًا! تقييمك لـ«{productName}» وصل وهيظهر بعد مراجعته.
      </p>
    );
  }

  if (!open) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        {existing ? (
          <span className="text-sm font-semibold text-neutral-600">
            تقييمك: {existing.rating} من 5
            {existing.status === "pending"
              ? " (بانتظار المراجعة)"
              : existing.status === "approved"
                ? " (منشور)"
                : " (مرفوض)"}
          </span>
        ) : null}
        {editable ? (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="border-2 border-ink bg-brand px-4 py-1.5 text-sm font-extrabold text-white shadow-hard transition hover:bg-ink"
          >
            {existing ? "عدّل تقييمك" : "قيّم القطعة"}
          </button>
        ) : (
          <span className="text-xs font-semibold text-neutral-500">
            عدّى وقت تعديل التقييم ({REVIEW_EDIT_WINDOW_DAYS} يوم).
          </span>
        )}
      </div>
    );
  }

  const submit = async () => {
    if (rating < 1) {
      toast.error("اختار تقييم من نجمة لخمس نجوم.");
      return;
    }
    setSaving(true);
    try {
      const res = await axios.post("/api/reviews", {
        orderItemId,
        rating,
        text: text.trim() || null,
        sizeFit: sizeFit || null,
        trackingToken,
      });
      toast.success(res.data?.message ?? "شكرًا! تقييمك وصل.");
      setDone(true);
    } catch (error: any) {
      toast.error(
        error?.response?.data?.error ?? "حصلت مشكلة واحنا بنحفظ التقييم."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="border-2 border-ink bg-paper p-4">
      <p className="font-extrabold">قيّم «{productName}»</p>
      <div className="mt-2 flex items-center gap-1" dir="ltr">
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            aria-label={`${star} نجوم`}
            onClick={() => setRating(star)}
            onMouseEnter={() => setHover(star)}
            onMouseLeave={() => setHover(0)}
            className="p-0.5"
          >
            <Star
              className={`h-8 w-8 ${
                star <= (hover || rating)
                  ? "fill-amber-400 text-amber-500"
                  : "fill-neutral-200 text-neutral-300"
              }`}
            />
          </button>
        ))}
      </div>

      <label className="mt-3 block text-sm font-bold">
        المقاس كان عامل إيه؟ (اختياري)
      </label>
      <div className="mt-1.5 flex flex-wrap gap-2">
        {(Object.keys(SIZE_FIT_LABELS) as SizeFit[]).map((fit) => (
          <button
            key={fit}
            type="button"
            onClick={() => setSizeFit(sizeFit === fit ? "" : fit)}
            className={`border-2 border-ink px-3 py-1.5 text-sm font-bold transition ${
              sizeFit === fit ? "bg-ink text-paper" : "bg-white hover:bg-paper"
            }`}
          >
            {SIZE_FIT_LABELS[fit]}
          </button>
        ))}
      </div>

      <label className="mt-3 block text-sm font-bold">
        رأيك في القطعة (اختياري)
      </label>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={1000}
        rows={3}
        placeholder="الخامة، القصّة، هل هتطلبها تاني؟"
        className="mt-1.5 w-full border-2 border-ink bg-white p-2.5 text-sm font-semibold outline-none focus:shadow-hard"
      />

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={saving}
          onClick={submit}
          className="border-2 border-ink bg-brand px-5 py-2 font-extrabold text-white shadow-hard transition hover:bg-ink disabled:opacity-60"
        >
          {saving ? "جارٍ الحفظ…" : existing ? "حفظ التعديل" : "ابعت التقييم"}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="border-2 border-ink bg-white px-5 py-2 font-extrabold transition hover:bg-paper"
        >
          إلغاء
        </button>
      </div>
      <p className="mt-2 text-xs font-semibold text-neutral-500">
        التقييم بيظهر بعد مراجعته، وباسمك الأول بس.
      </p>
    </div>
  );
}
