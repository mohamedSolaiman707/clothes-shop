"use client";

import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";

import Stars from "@/components/reviews/stars";
import {
  REVIEW_STATUS_LABELS,
  SIZE_FIT_LABELS,
  type ReviewStatus,
  type SizeFit,
} from "@/lib/reviews";

// Reviews phase: moderation queue. Approve / reject / delete ONLY —
// the admin cannot edit stars or text (trust boundary, enforced by
// the API which reads nothing but `action`).
interface ReviewRow {
  id: string;
  rating: number;
  text: string | null;
  sizeFit: SizeFit | null;
  status: ReviewStatus;
  authorName: string;
  helpfulCount: number;
  createdAt: string;
  product: { id: string; title: string } | null;
  order: { orderNumber: string; customerName: string } | null;
  orderItem: { color: string | null; size: string | null } | null;
}

const FILTERS: Array<{ key: string; label: string }> = [
  { key: "pending", label: "بانتظار المراجعة" },
  { key: "approved", label: "منشور" },
  { key: "rejected", label: "مرفوض" },
  { key: "all", label: "الكل" },
];

export default function ReviewsManager() {
  const [filter, setFilter] = useState("pending");
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await axios.get(
        `/api/admin/reviews${filter === "all" ? "" : `?status=${filter}`}`
      );
      setReviews(res.data.reviews ?? []);
      setPendingCount(res.data.pendingCount ?? 0);
    } catch {
      toast.error("حصلت مشكلة واحنا بنحمّل التقييمات.");
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  const moderate = async (id: string, action: "approve" | "reject") => {
    try {
      await axios.patch(`/api/admin/reviews/${id}`, { action });
      toast.success(action === "approve" ? "اتنشر التقييم." : "اترفض التقييم.");
      load();
    } catch {
      toast.error("حصلت مشكلة.");
    }
  };

  const remove = async (id: string) => {
    if (!window.confirm("تحذف التقييم ده نهائيًا؟")) return;
    try {
      await axios.delete(`/api/admin/reviews/${id}`);
      toast.success("اتحذف التقييم.");
      load();
    } catch {
      toast.error("حصلت مشكلة.");
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-black">
        التقييمات
        {pendingCount > 0 ? (
          <span className="ms-2 bg-red-600 px-2 py-0.5 align-middle text-sm font-black text-white">
            {pendingCount} بانتظار المراجعة
          </span>
        ) : null}
      </h1>
      <p className="mt-1 text-sm font-semibold text-neutral-600">
        كل التقييمات من طلبات اتسلّمت فعلًا. تقدر تنشر أو ترفض أو تحذف —
        لكن متقدرش تعدّل نجوم أو كلام العميل.
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFilter(f.key)}
            className={`border-2 border-ink px-3 py-1.5 text-sm font-black ${
              filter === f.key ? "bg-ink text-paper" : "bg-white"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="mt-6 font-bold">جارٍ التحميل…</p>
      ) : reviews.length === 0 ? (
        <p className="mt-6 border-2 border-ink bg-white p-6 text-center font-bold shadow-hard">
          مفيش تقييمات في القائمة دي.
        </p>
      ) : (
        <ul className="mt-5 space-y-4">
          {reviews.map((review) => (
            <li
              key={review.id}
              className="border-2 border-ink bg-white p-5 shadow-hard"
            >
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <Stars value={review.rating} />
                <span className="font-black">{review.authorName}</span>
                <span className="bg-paper px-2 py-0.5 text-xs font-black">
                  {REVIEW_STATUS_LABELS[review.status]}
                </span>
                <span className="text-xs font-semibold text-neutral-500">
                  {new Intl.DateTimeFormat("ar-EG", {
                    dateStyle: "medium",
                  }).format(new Date(review.createdAt))}
                </span>
              </div>
              <p className="mt-2 text-sm font-bold text-neutral-700">
                المنتج: {review.product?.title ?? "—"}
                {review.orderItem?.color || review.orderItem?.size
                  ? ` (${[review.orderItem.color, review.orderItem.size ? `مقاس ${review.orderItem.size}` : null].filter(Boolean).join(" / ")})`
                  : ""}
                {" — "}طلب{" "}
                <span dir="ltr">{review.order?.orderNumber ?? "—"}</span>
                {review.sizeFit
                  ? ` — ${SIZE_FIT_LABELS[review.sizeFit]}`
                  : ""}
                {` — مفيد (${review.helpfulCount})`}
              </p>
              {review.text ? (
                <p className="mt-2 font-semibold leading-relaxed">
                  {review.text}
                </p>
              ) : (
                <p className="mt-2 text-sm font-semibold text-neutral-500">
                  (تقييم بالنجوم بس، من غير كلام)
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                {review.status !== "approved" ? (
                  <button
                    type="button"
                    onClick={() => moderate(review.id, "approve")}
                    className="border-2 border-ink bg-green-600 px-4 py-1.5 text-sm font-black text-white shadow-hard transition hover:bg-green-700"
                  >
                    نشر
                  </button>
                ) : null}
                {review.status !== "rejected" ? (
                  <button
                    type="button"
                    onClick={() => moderate(review.id, "reject")}
                    className="border-2 border-ink bg-white px-4 py-1.5 text-sm font-black transition hover:bg-paper"
                  >
                    رفض
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => remove(review.id)}
                  className="border-2 border-ink bg-red-600 px-4 py-1.5 text-sm font-black text-white shadow-hard transition hover:bg-red-700"
                >
                  حذف
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
