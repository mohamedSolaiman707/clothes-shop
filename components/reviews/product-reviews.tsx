"use client";

import { useMemo, useState } from "react";
import { http as axios } from "@/lib/http";
import { BadgeCheck, ThumbsUp } from "lucide-react";

import Stars from "./stars";
import {
  SIZE_FIT_LABELS,
  reviewCountLabel,
  type FitCounts,
  type PublicReview,
  type RatingSummary,
} from "@/lib/reviews";
import { useThemeCopy } from "@/components/store-theme-context";

// Reviews phase: storefront reviews section. Data arrives server-side
// (approved only); this component only sorts and votes. Zero approved
// reviews = honest empty state, no stars anywhere.
export default function ProductReviews({
  summary,
  fitLabel,
  fitCounts,
  reviews,
}: {
  summary: RatingSummary | null;
  fitLabel: string | null;
  /** Fit Engine: exact approved fit counts; hidden when null. */
  fitCounts?: FitCounts | null;
  reviews: PublicReview[];
}) {
  const copy = useThemeCopy();
  const [sort, setSort] = useState<"newest" | "helpful">("newest");
  const [helpful, setHelpful] = useState<Record<string, number>>({});
  const [voted, setVoted] = useState<Record<string, boolean>>(() => {
    if (typeof window === "undefined") return {};
    try {
      return JSON.parse(
        window.localStorage.getItem("zayy-helpful-votes") ?? "{}"
      );
    } catch {
      return {};
    }
  });

  const sorted = useMemo(() => {
    const list = [...reviews];
    if (sort === "helpful") {
      list.sort(
        (a, b) =>
          (helpful[b.id] ?? b.helpfulCount) -
          (helpful[a.id] ?? a.helpfulCount)
      );
    } else {
      list.sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    }
    return list;
  }, [reviews, sort, helpful]);

  const vote = async (reviewId: string) => {
    if (voted[reviewId]) return;
    try {
      const res = await axios.post(`/api/reviews/${reviewId}/helpful`);
      setHelpful((prev) => ({ ...prev, [reviewId]: res.data.helpfulCount }));
      const next = { ...voted, [reviewId]: true };
      setVoted(next);
      window.localStorage.setItem("zayy-helpful-votes", JSON.stringify(next));
    } catch {
      // Silent: a failed vote changes nothing the shopper sees.
    }
  };

  return (
    <section className="mt-7 lg:mt-16" aria-label="تقييمات العملاء">
      <h3 className="text-xl font-extrabold lg:text-3xl">
        تقييمات العملاء
        <span className="mt-1.5 block h-1.5 w-12 bg-brand lg:mt-2 lg:w-16" />
      </h3>

      {!summary ? (
        <div className="mt-5 rounded-[1.5rem] border border-[#BFE3D2] bg-white p-5 text-center shadow-hard sm:p-6">
          <p className="font-extrabold">لسه مفيش تقييمات للقطعة دي</p>
          <p className="mt-1 text-sm font-semibold text-neutral-600">
            {copy.firstReview} بعد الاستلام — التقييمات عندنا من عملاء استلموا
            فعلًا بس.
          </p>
        </div>
      ) : (
        <>
          <div className="mt-5 flex flex-wrap items-start gap-6 border-2 border-ink bg-white p-5 shadow-hard sm:p-6">
            <div className="text-center">
              <p className="text-[28px] font-extrabold leading-none sm:text-4xl">{summary.average}</p>
              <Stars value={summary.average} size={20} />
              <p className="mt-1 text-sm font-bold text-neutral-600">
                {reviewCountLabel(summary.count)}
              </p>
              {fitLabel ? (
                <p className="mt-2 max-w-[220px] text-sm font-bold text-green-700">
                  {fitLabel}
                </p>
              ) : null}
              {fitCounts && fitCounts.total > 0 ? (
                <p className="mt-2 max-w-[240px] text-sm font-bold text-neutral-700">
                  المقاس كان: مظبوط {fitCounts.trueToSize} • واسع{" "}
                  {fitCounts.large} • ضيق {fitCounts.small}
                  <span className="block text-xs font-semibold text-neutral-500">
                    من {fitCounts.total} تقييم موثّق جاوب على سؤال المقاس
                  </span>
                </p>
              ) : null}
            </div>
            <div className="min-w-[220px] flex-1 space-y-1.5">
              {[5, 4, 3, 2, 1].map((star) => {
                const count = summary.distribution[star - 1];
                const pct =
                  summary.count > 0
                    ? Math.round((count / summary.count) * 100)
                    : 0;
                return (
                  <div key={star} className="flex items-center gap-2 text-sm font-bold">
                    <span className="w-10 shrink-0">{star} نجوم</span>
                    <div className="h-3 flex-1 border border-ink bg-paper">
                      <div
                        className="h-full bg-amber-400"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-8 shrink-0 text-neutral-600">{count}</span>
                  </div>
                );
              })}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSort("newest")}
                className={`border-2 border-ink px-3 py-1.5 text-sm font-extrabold ${
                  sort === "newest" ? "bg-ink text-paper" : "bg-white"
                }`}
              >
                الأحدث
              </button>
              <button
                type="button"
                onClick={() => setSort("helpful")}
                className={`border-2 border-ink px-3 py-1.5 text-sm font-extrabold ${
                  sort === "helpful" ? "bg-ink text-paper" : "bg-white"
                }`}
              >
                الأكثر فائدة
              </button>
            </div>
          </div>

          <ul className="mt-5 space-y-4">
            {sorted.map((review) => (
              <li
                key={review.id}
                className="border-2 border-ink bg-white p-5 shadow-hard"
              >
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <Stars value={review.rating} />
                  <span className="font-extrabold">{review.authorName}</span>
                  <span className="inline-flex items-center gap-1 bg-green-100 px-2 py-0.5 text-xs font-black text-green-800">
                    <BadgeCheck className="h-3.5 w-3.5" />
                    عملية شراء موثقة
                  </span>
                  <span className="text-xs font-semibold text-neutral-500">
                    {new Intl.DateTimeFormat("ar-EG", {
                      dateStyle: "medium",
                    }).format(new Date(review.createdAt))}
                  </span>
                </div>
                {review.variantLabel || review.sizeFit ? (
                  <p className="mt-1.5 text-xs font-bold text-neutral-600">
                    {[
                      review.variantLabel || null,
                      review.sizeFit ? SIZE_FIT_LABELS[review.sizeFit] : null,
                    ]
                      .filter(Boolean)
                      .join(" — ")}
                  </p>
                ) : null}
                {review.text ? (
                  <p className="mt-2 font-semibold leading-relaxed">
                    {review.text}
                  </p>
                ) : null}
                <button
                  type="button"
                  disabled={!!voted[review.id]}
                  onClick={() => vote(review.id)}
                  className={`mt-3 inline-flex items-center gap-1.5 border-2 border-ink px-3 py-1 text-sm font-extrabold transition ${
                    voted[review.id]
                      ? "bg-ink text-paper"
                      : "bg-white hover:bg-paper"
                  }`}
                >
                  <ThumbsUp className="h-4 w-4" />
                  مفيد ({helpful[review.id] ?? review.helpfulCount})
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
