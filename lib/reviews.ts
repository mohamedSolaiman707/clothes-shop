// Reviews + Q&A phase: pure, client-safe review/question logic —
// validation, rating math and the honesty thresholds. Server queries
// and the delivered-order guard live in lib/reviews-server.ts.
//
// HONESTY CORE: a review exists only for a DELIVERED order item, written
// by that order's owner. Averages/counts/stars/JSON-LD are computed
// from APPROVED reviews only, and every summary below returns null /
// empty for zero reviews so the storefront shows an honest empty state
// instead of a fabricated rating.

export type SizeFit = "small" | "true_to_size" | "large";
export type ReviewStatus = "pending" | "approved" | "rejected";
export type QuestionStatus = "pending" | "answered" | "rejected";

export const SIZE_FIT_LABELS: Record<SizeFit, string> = {
  small: "المقاس صغير",
  true_to_size: "المقاس مظبوط",
  large: "المقاس كبير",
};

export const REVIEW_STATUS_LABELS: Record<ReviewStatus, string> = {
  pending: "بانتظار المراجعة",
  approved: "منشور",
  rejected: "مرفوض",
};

export const QUESTION_STATUS_LABELS: Record<QuestionStatus, string> = {
  pending: "بانتظار الرد",
  answered: "تم الرد والنشر",
  rejected: "مرفوض",
};

/** Author may edit their own review for this long after first writing it. */
export const REVIEW_EDIT_WINDOW_DAYS = 30;

/**
 * Fit summary («أغلب العملاء قالوا المقاس مظبوط») is shown only with at
 * least this many fit answers AND a clear majority — below that the
 * sample is too small to claim anything.
 */
export const FIT_SUMMARY_MIN_ANSWERS = 3;
export const FIT_SUMMARY_MIN_SHARE = 0.6;

/**
 * Top-rated phase: Bayesian-weighted ranking so a single 5★ review
 * never outranks a product with many strong reviews.
 *   score = (sum + m·C) / (count + m)
 * C is a fixed prior mean (a neutral 3.5 — deliberately NOT the store
 * average, so scores stay comparable as the catalog grows and a new
 * store with one happy customer can't mint a "top rated" product),
 * m is the prior weight in "virtual reviews". With m=5: 1×5★ scores
 * 3.75, 3×5★ scores 4.06, 40 reviews averaging 4.8 score 4.66.
 * Tune ONLY here — homepage, sort and filter all read these.
 */
export const TOP_RATED_PRIOR_MEAN = 3.5;
export const TOP_RATED_PRIOR_WEIGHT = 5;
/**
 * Minimum approved reviews to enter «الأعلى تقييمًا» at all.
 * الحد الأدنى لدخول قسم «الأعلى تقييمًا»: مخفَّض إلى 1 حاليًا بقرار مو
 * عشان القسم يظهر في الديمو وهو لسه بيجمع تقييمات. الوضع الصارم
 * (المفضَّل عند تسليم عميل حقيقي): ارفع الرقم ده لـ3 عشان منتج
 * بتقييم واحد ميدخلش القسم. الترتيب نفسه لسه بالدرجة الموزونة،
 * فالتقييم الواحد عمره ما بيتصدر على منتج مجرَّب من ناس كتير.
 */
export const TOP_RATED_MIN_REVIEWS = 1;
/** Homepage section shows only with at least this many eligible products. */
export const TOP_RATED_SECTION_MIN_PRODUCTS = 4;
/**
 * Homepage section cap: at most this many products, however large the
 * catalog grows — the rest live behind «شوف الكل» (/shop?sort=top-rated).
 * سقف قسم الرئيسية: أعلى 10 منتجات بس مهما كبر الكتالوج، والباقي
 * ورا «شوف الكل». متعرضش الكل أبدًا في القسم.
 */
export const TOP_RATED_SECTION_MAX_PRODUCTS = 10;
/** «4 نجوم فأعلى» filter threshold (average, ≥1 approved review). */
export const RATING_FILTER_MIN_AVERAGE = 4;

export interface RatingSummary {
  /** Mean of approved ratings, 1 decimal. */
  average: number;
  count: number;
  /** Exact sum of approved ratings (for the weighted score). */
  sum: number;
  /** Approved-review count per star value, index 0 = 1 star … 4 = 5 stars. */
  distribution: [number, number, number, number, number];
}

export interface PublicReview {
  id: string;
  rating: number;
  text: string | null;
  sizeFit: SizeFit | null;
  /** First name only — privacy. */
  authorName: string;
  helpfulCount: number;
  createdAt: string;
  /** Bought variant snapshot, e.g. «أسود / مقاس L» (may be empty). */
  variantLabel: string;
}

export interface PublicQuestion {
  id: string;
  askerName: string;
  question: string;
  answer: string;
  createdAt: string;
  answeredAt: string | null;
}

/** First name only, for public display. Falls back to «عميلة ZOMA». */
export function firstNameOnly(fullName: unknown): string {
  if (typeof fullName !== "string") return "عميلة ZOMA";
  const first = fullName.trim().split(/\s+/)[0];
  return first ? first.slice(0, 30) : "عميلة ZOMA";
}

/**
 * The delivered-order guard, as a pure predicate so it is unit-testable:
 * ONLY a stored status of exactly "delivered" may be reviewed. Legacy
 * payment states (paid/pending_payment) and every other fulfillment
 * state are refused — display mapping never grants review rights.
 */
export function canReviewOrderStatus(status: unknown): boolean {
  return status === "delivered";
}

export function isWithinReviewEditWindow(
  createdAt: Date | string,
  now: Date = new Date()
): boolean {
  const created = new Date(createdAt).getTime();
  if (Number.isNaN(created)) return false;
  return now.getTime() - created <= REVIEW_EDIT_WINDOW_DAYS * 24 * 60 * 60 * 1000;
}

export interface ReviewInput {
  rating: number;
  text: string | null;
  sizeFit: SizeFit | null;
}

export type ValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors: Record<string, string> };

const SIZE_FITS: readonly string[] = ["small", "true_to_size", "large"];

/** Validate a review submission (Arabic field errors). */
export function validateReviewInput(body: any): ValidationResult<ReviewInput> {
  const fieldErrors: Record<string, string> = {};

  const rating = Number(body?.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    fieldErrors.rating = "اختار تقييم من نجمة لخمس نجوم.";
  }

  let text: string | null = null;
  if (body?.text != null && String(body.text).trim() !== "") {
    text = String(body.text).trim();
    if (text.length > 1000) {
      fieldErrors.text = "التقييم طويل أوي — 1000 حرف بالكتير.";
    }
  }

  let sizeFit: SizeFit | null = null;
  if (body?.sizeFit != null && body.sizeFit !== "") {
    if (SIZE_FITS.includes(body.sizeFit)) sizeFit = body.sizeFit as SizeFit;
    else fieldErrors.sizeFit = "اختيار المقاس مش صالح.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, error: "راجع بيانات التقييم.", fieldErrors };
  }
  return { ok: true, data: { rating, text, sizeFit } };
}

export interface QuestionInput {
  askerName: string;
  question: string;
  phone: string | null;
}

/** Validate a product question (Arabic field errors). */
export function validateQuestionInput(
  body: any
): ValidationResult<QuestionInput> {
  const fieldErrors: Record<string, string> = {};

  const askerName = typeof body?.askerName === "string" ? body.askerName.trim() : "";
  if (askerName.length < 2) fieldErrors.askerName = "اكتب اسمك.";
  else if (askerName.length > 60) fieldErrors.askerName = "الاسم طويل أوي.";

  const question = typeof body?.question === "string" ? body.question.trim() : "";
  if (question.length < 5) fieldErrors.question = "اكتب سؤالك بوضوح (5 حروف على الأقل).";
  else if (question.length > 500) fieldErrors.question = "السؤال طويل أوي — 500 حرف بالكتير.";

  let phone: string | null = null;
  if (body?.phone != null && String(body.phone).trim() !== "") {
    const digits = String(body.phone).replace(/\D/g, "");
    const local = digits.startsWith("20") && digits.length === 12
      ? `0${digits.slice(2)}`
      : digits;
    if (!/^01\d{9}$/.test(local)) {
      fieldErrors.phone = "رقم الموبايل لازم يكون 11 رقم ويبدأ بـ01.";
    } else {
      phone = local;
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, error: "راجع بيانات السؤال.", fieldErrors };
  }
  return { ok: true, data: { askerName: askerName.slice(0, 60), question, phone } };
}

/**
 * Rating summary from APPROVED ratings only. Returns null for zero
 * reviews — callers must render the honest empty state, never 0 stars.
 */
export function summarizeRatings(ratings: number[]): RatingSummary | null {
  const clean = ratings.filter(
    (r) => Number.isInteger(r) && r >= 1 && r <= 5
  );
  if (clean.length === 0) return null;
  const distribution: RatingSummary["distribution"] = [0, 0, 0, 0, 0];
  let sum = 0;
  for (const rating of clean) {
    distribution[rating - 1] += 1;
    sum += rating;
  }
  return {
    average: Math.round((sum / clean.length) * 10) / 10,
    count: clean.length,
    sum,
    distribution,
  };
}

/** Bayesian-weighted rating score (see constants above). */
export function weightedRatingScore(sum: number, count: number): number {
  if (!Number.isFinite(sum) || !Number.isFinite(count) || count <= 0) {
    return 0;
  }
  return (
    (sum + TOP_RATED_PRIOR_WEIGHT * TOP_RATED_PRIOR_MEAN) /
    (count + TOP_RATED_PRIOR_WEIGHT)
  );
}

export interface RatingLike {
  average: number;
  count: number;
  /** Exact approved-rating sum when available; else derived. */
  sum?: number;
  /** Precomputed weighted score when attached server-side. */
  score?: number;
}

/** Weighted score for a summary-like object; 0 when unrated. */
export function ratingScoreOf(
  summary: RatingLike | null | undefined
): number {
  if (!summary || summary.count <= 0) return 0;
  if (typeof summary.score === "number" && summary.score > 0) {
    return summary.score;
  }
  const sum =
    typeof summary.sum === "number"
      ? summary.sum
      : summary.average * summary.count;
  return weightedRatingScore(sum, summary.count);
}

/** Eligible for «الأعلى تقييمًا» (homepage section + ranking pool). */
export function isTopRatedEligible(
  summary: RatingLike | null | undefined
): boolean {
  return !!summary && summary.count >= TOP_RATED_MIN_REVIEWS;
}

/**
 * «4 نجوم فأعلى» filter: real average ≥ threshold with at least one
 * approved review. Unrated products never pass.
 */
export function passesRatingFilter(
  summary: RatingLike | null | undefined,
  minAverage: number = RATING_FILTER_MIN_AVERAGE
): boolean {
  return !!summary && summary.count >= 1 && summary.average >= minAverage;
}

/**
 * Top-rated ordering: weighted score desc, then more reviews, then
 * higher average. Unrated products (score 0) always sort last.
 */
export function compareByRating(
  a: RatingLike | null | undefined,
  b: RatingLike | null | undefined
): number {
  const scoreDiff = ratingScoreOf(b) - ratingScoreOf(a);
  if (scoreDiff !== 0) return scoreDiff;
  const countDiff = (b?.count ?? 0) - (a?.count ?? 0);
  if (countDiff !== 0) return countDiff;
  return (b?.average ?? 0) - (a?.average ?? 0);
}

/**
 * Fit summary sentence, or null when the sample is too small / split.
 * Needs ≥ FIT_SUMMARY_MIN_ANSWERS answers and ≥60% in one bucket.
 */
export interface FitCounts {
  small: number;
  trueToSize: number;
  large: number;
  total: number;
}

/**
 * Fit Engine phase: exact مظبوط/واسع/ضيق counts from APPROVED reviews
 * that answered the fit question. Null when nobody answered — the
 * product page hides the counts entirely instead of showing zeros
 * that look like data.
 */
export function fitCounts(
  fits: Array<SizeFit | null | undefined>
): FitCounts | null {
  const counts: FitCounts = { small: 0, trueToSize: 0, large: 0, total: 0 };
  for (const fit of fits) {
    if (fit === "small") counts.small += 1;
    else if (fit === "true_to_size") counts.trueToSize += 1;
    else if (fit === "large") counts.large += 1;
    else continue;
    counts.total += 1;
  }
  return counts.total > 0 ? counts : null;
}

export function fitSummaryLabel(
  fits: Array<SizeFit | null | undefined>
): string | null {
  const clean = fits.filter((f): f is SizeFit =>
    f === "small" || f === "true_to_size" || f === "large"
  );
  if (clean.length < FIT_SUMMARY_MIN_ANSWERS) return null;
  const counts: Record<SizeFit, number> = {
    small: 0,
    true_to_size: 0,
    large: 0,
  };
  for (const fit of clean) counts[fit] += 1;
  const top = (Object.entries(counts) as Array<[SizeFit, number]>).sort(
    (a, b) => b[1] - a[1]
  )[0];
  if (top[1] / clean.length < FIT_SUMMARY_MIN_SHARE) return null;
  return `أغلب العملاء قالوا ${SIZE_FIT_LABELS[top[0]]} (${top[1]} من ${clean.length})`;
}

/** Arabic review-count label with correct pluralization. */
export function reviewCountLabel(count: number): string {
  if (count === 1) return "تقييم واحد";
  if (count === 2) return "تقييمان";
  if (count >= 3 && count <= 10) return `${count} تقييمات`;
  return `${count} تقييم`;
}
