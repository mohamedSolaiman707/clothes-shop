// Reviews + Q&A phase: SERVER-ONLY review/question data layer.
// Never import from a client component (pulls Prisma + secrets).
//
// TRUST BOUNDARY: the only way a Review row is created is
// submitReview() below, which re-checks on the server that
//   1. the order item exists,
//   2. its order's stored status is exactly "delivered", and
//   3. the caller owns that order — signed-in Clerk userId matches
//      order.userId, OR the caller presents the signed tracking-link
//      token for that exact order number (guest path).
// The browser never supplies productId/author/rating aggregates; the
// product and author first name are derived from the order itself.
// New/edited reviews always land as "pending" — only an admin approval
// (approve/reject/delete, never edit) makes one public.

import { createHash, randomUUID } from "crypto";

import { db } from "@/lib/db";
import {
  canReviewOrderStatus,
  firstNameOnly,
  fitCounts,
  fitSummaryLabel,
  isWithinReviewEditWindow,
  summarizeRatings,
  validateQuestionInput,
  validateReviewInput,
  type FitCounts,
  type PublicQuestion,
  type PublicReview,
  type RatingSummary,
} from "@/lib/reviews";
import { verifyTrackingToken } from "@/lib/tracking-token";
import { adjustRatingCounters } from "@/lib/catalog-counters-server";

export interface ProductReviewsData {
  summary: RatingSummary | null;
  fitLabel: string | null;
  /** Fit Engine: exact approved fit counts, null when none answered. */
  fitCounts: FitCounts | null;
  reviews: PublicReview[];
}

function variantLabel(item: any): string {
  return [item?.color, item?.size ? `مقاس ${item.size}` : null]
    .filter(Boolean)
    .join(" / ");
}

function toPublicReview(row: any): PublicReview {
  return {
    id: row.id,
    rating: row.rating,
    text: row.text ?? null,
    sizeFit: row.sizeFit ?? null,
    authorName: row.authorName,
    helpfulCount: row.helpfulCount ?? 0,
    createdAt: new Date(row.createdAt).toISOString(),
    variantLabel: variantLabel(row.orderItem),
  };
}

/** Approved reviews + summary for one product (storefront). */
export async function getProductReviewsServer(
  productId: string
): Promise<ProductReviewsData> {
  const rows = await db.review.findMany({
    where: { productId, status: "approved" },
    include: { orderItem: { select: { color: true, size: true } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return {
    summary: summarizeRatings(rows.map((r: any) => r.rating)),
    fitLabel: fitSummaryLabel(rows.map((r: any) => r.sizeFit)),
    fitCounts: fitCounts(rows.map((r: any) => r.sizeFit)),
    reviews: rows.map(toPublicReview),
  };
}

/**
 * Fast-nav + scale: rating summary from the maintained product
 * counters (no review scan) + fit counts grouped in the DB (one row
 * per sizeFit value). The full review list streams in below the
 * fold via getProductReviewsServer (bounded at 100).
 */
export async function getProductRatingFitSummaryServer(
  productId: string
): Promise<{ summary: RatingSummary | null; fitCounts: FitCounts | null }> {
  const [product, grouped, ratingGroups] = await Promise.all([
    db.product.findUnique({
      where: { id: productId },
      select: { ratingSum: true, ratingCount: true, ratingAvg: true } as never,
    }) as Promise<{
      ratingSum: number | null;
      ratingCount: number | null;
      ratingAvg: number | null;
    } | null>,
    (
      db.review.groupBy as unknown as (args: unknown) => Promise<
        { sizeFit: string | null; _count: { _all: number } }[]
      >
    )({
      by: ["sizeFit"],
      where: { productId, status: "approved" },
      _count: { _all: true },
    }).catch(() => [] as { sizeFit: string | null; _count: { _all: number } }[]),
    (
      db.review.groupBy as unknown as (args: unknown) => Promise<
        { rating: number; _count: { _all: number } }[]
      >
    )({
      by: ["rating"],
      where: { productId, status: "approved" },
      _count: { _all: true },
    }).catch(() => [] as { rating: number; _count: { _all: number } }[]),
  ]);
  const distribution: [number, number, number, number, number] = [0, 0, 0, 0, 0];
  for (const row of ratingGroups) {
    if (row.rating >= 1 && row.rating <= 5) {
      distribution[row.rating - 1] = row._count?._all ?? 0;
    }
  }
  const count = product?.ratingCount ?? 0;
  const counts: FitCounts = { small: 0, trueToSize: 0, large: 0, total: 0 };
  for (const row of grouped) {
    const n = row._count?._all ?? 0;
    if (row.sizeFit === "small") counts.small += n;
    else if (row.sizeFit === "true_to_size") counts.trueToSize += n;
    else if (row.sizeFit === "large") counts.large += n;
    else continue;
    counts.total += n;
  }
  return {
    summary:
      count > 0
        ? {
            average: product?.ratingAvg ?? 0,
            count,
            sum: product?.ratingSum ?? 0,
            distribution,
          }
        : null,
    fitCounts: counts.total > 0 ? counts : null,
  };
}

/** Answered+approved Q&As for one product (storefront + FAQ JSON-LD). */
export async function getAnsweredQuestionsServer(
  productId: string
): Promise<PublicQuestion[]> {
  const rows = await db.question.findMany({
    where: { productId, status: "answered", answer: { not: null } },
    orderBy: { answeredAt: "desc" },
    take: 50,
  });
  return rows
    .filter((row: any) => typeof row.answer === "string" && row.answer.trim())
    .map((row: any) => ({
      id: row.id,
      askerName: firstNameOnly(row.askerName),
      question: row.question,
      answer: row.answer,
      createdAt: new Date(row.createdAt).toISOString(),
      answeredAt: row.answeredAt
        ? new Date(row.answeredAt).toISOString()
        : null,
    }));
}

export type SubmitReviewResult =
  | { ok: true; status: 200 | 201; review: { id: string; status: string } }
  | { ok: false; status: number; error: string; fieldErrors?: Record<string, string> };

/**
 * Create or edit the caller's verified review for one order item.
 * Ownership: signed-in userId match OR valid tracking token for the
 * item's order. One row per order item (unique); editing is allowed
 * for REVIEW_EDIT_WINDOW_DAYS and sends the review back to pending
 * for re-moderation.
 */
export async function submitReview(input: {
  orderItemId: unknown;
  rating: unknown;
  text: unknown;
  sizeFit: unknown;
  userId: string | null;
  trackingToken: unknown;
}): Promise<SubmitReviewResult> {
  if (typeof input.orderItemId !== "string" || !input.orderItemId) {
    return { ok: false, status: 400, error: "طلب غير صالح." };
  }
  const validated = validateReviewInput(input);
  if (!validated.ok) {
    return {
      ok: false,
      status: 400,
      error: validated.error,
      fieldErrors: validated.fieldErrors,
    };
  }

  const item = await db.orderItem.findUnique({
    where: { id: input.orderItemId },
    include: { order: true },
  });
  // Same generic refusal for missing item / wrong owner / not delivered
  // so the endpoint never leaks which orders exist.
  const refuse: SubmitReviewResult = {
    ok: false,
    status: 403,
    error: "التقييم متاح بس بعد استلام الطلب، ومن صاحب الطلب نفسه.",
  };
  if (!item?.order) return refuse;
  if (!canReviewOrderStatus(item.order.status)) return refuse;

  const tokenOrderNumber =
    typeof input.trackingToken === "string" && input.trackingToken
      ? verifyTrackingToken(input.trackingToken)
      : null;
  const ownsByAccount =
    !!input.userId && item.order.userId === input.userId;
  const ownsByToken =
    !!tokenOrderNumber && tokenOrderNumber === item.order.orderNumber;
  if (!ownsByAccount && !ownsByToken) return refuse;

  const existing = await db.review.findUnique({
    where: { orderItemId: item.id },
  });

  if (existing) {
    if (!isWithinReviewEditWindow(existing.createdAt)) {
      return {
        ok: false,
        status: 409,
        error: "عدّى وقت تعديل التقييم (30 يوم من كتابته).",
      };
    }
    const updated = await db.review.update({
      where: { id: existing.id },
      data: {
        rating: validated.data.rating,
        text: validated.data.text,
        sizeFit: validated.data.sizeFit,
        // Edited content is re-moderated before it shows again.
        status: "pending",
        moderatedAt: null,
      },
      select: { id: true, status: true },
    });
    // ZOMA scale: an edited approved review leaves the approved set
    // until re-moderation, so its rating leaves the counters too.
    if (existing.status === "approved") {
      await adjustRatingCounters(existing.productId, -existing.rating, -1);
    }
    return { ok: true, status: 200, review: updated };
  }

  try {
    const created = await db.review.create({
      data: {
        orderItemId: item.id,
        orderId: item.order.id,
        productId: item.productId,
        userId: input.userId,
        authorName: firstNameOnly(item.order.customerName),
        rating: validated.data.rating,
        text: validated.data.text,
        sizeFit: validated.data.sizeFit,
        status: "pending",
      },
      select: { id: true, status: true },
    });
    return { ok: true, status: 201, review: created };
  } catch (error: any) {
    // Unique orderItemId race: a parallel submit won — treat as the
    // duplicate it is instead of a 500.
    if (error?.code === "P2002") {
      return {
        ok: false,
        status: 409,
        error: "القطعة دي اتقيّمت قبل كده من نفس الطلب.",
      };
    }
    throw error;
  }
}

/** Existing reviews for a set of order items (my-orders / tracking UI). */
export async function getReviewsForOrderItemsServer(orderItemIds: string[]) {
  if (orderItemIds.length === 0) return new Map<string, any>();
  const rows = await db.review.findMany({
    where: { orderItemId: { in: orderItemIds } },
    select: {
      id: true,
      orderItemId: true,
      rating: true,
      text: true,
      sizeFit: true,
      status: true,
      createdAt: true,
    },
  });
  return new Map(rows.map((row: any) => [row.orderItemId, row]));
}

function hashKey(value: string): string {
  return createHash("sha256").update(`zayy-reviews-v1:${value}`).digest("hex");
}

/**
 * «مفيد» vote: one per visitor per review. The visitor key is a random
 * id in an httpOnly cookie (set by the route when absent), hashed
 * before storage; the unique (reviewId, voterKey) constraint is the
 * server guard, localStorage on the client is only a UI hint.
 */
export async function voteReviewHelpful(
  reviewId: string,
  voterCookieValue: string | null
): Promise<
  | { ok: true; helpfulCount: number; alreadyVoted: boolean; setCookieValue: string | null }
  | { ok: false; status: number; error: string }
> {
  const review = await db.review.findUnique({
    where: { id: reviewId },
    select: { id: true, status: true, helpfulCount: true },
  });
  if (!review || review.status !== "approved") {
    return { ok: false, status: 404, error: "التقييم غير موجود." };
  }
  const cookieValue =
    voterCookieValue && voterCookieValue.length >= 16
      ? voterCookieValue
      : randomUUID();
  const voterKey = hashKey(cookieValue);
  try {
    await db.reviewHelpfulVote.create({ data: { reviewId, voterKey } });
  } catch (error: any) {
    if (error?.code === "P2002") {
      return {
        ok: true,
        helpfulCount: review.helpfulCount,
        alreadyVoted: true,
        setCookieValue: voterCookieValue ? null : cookieValue,
      };
    }
    throw error;
  }
  const updated = await db.review.update({
    where: { id: reviewId },
    data: { helpfulCount: { increment: 1 } },
    select: { helpfulCount: true },
  });
  return {
    ok: true,
    helpfulCount: updated.helpfulCount,
    alreadyVoted: false,
    setCookieValue: voterCookieValue ? null : cookieValue,
  };
}

export type SubmitQuestionResult =
  | { ok: true; status: 201 }
  | { ok: false; status: number; error: string; fieldErrors?: Record<string, string> };

/**
 * Ask a product question. Spam guard basics: honeypot field (filled =
 * bot, silently accepted-and-dropped), length validation, and a DB
 * rate limit of 3 questions per hashed IP per 10 minutes. Questions
 * land as pending and only show after the admin answers.
 */
export async function submitQuestion(input: {
  productId: unknown;
  askerName: unknown;
  question: unknown;
  phone: unknown;
  honeypot: unknown;
  ip: string | null;
}): Promise<SubmitQuestionResult> {
  if (typeof input.honeypot === "string" && input.honeypot.trim() !== "") {
    // Bot filled the invisible field: pretend success, store nothing.
    return { ok: true, status: 201 };
  }
  if (typeof input.productId !== "string" || !input.productId) {
    return { ok: false, status: 400, error: "طلب غير صالح." };
  }
  const validated = validateQuestionInput(input);
  if (!validated.ok) {
    return {
      ok: false,
      status: 400,
      error: validated.error,
      fieldErrors: validated.fieldErrors,
    };
  }
  const product = await db.product.findUnique({
    where: { id: input.productId },
    select: { id: true },
  });
  if (!product) return { ok: false, status: 404, error: "المنتج غير موجود." };

  const askerIpHash = input.ip ? hashKey(input.ip) : null;
  if (askerIpHash) {
    const since = new Date(Date.now() - 10 * 60 * 1000);
    const recent = await db.question.count({
      where: { askerIpHash, createdAt: { gte: since } },
    });
    if (recent >= 3) {
      return {
        ok: false,
        status: 429,
        error: "بعت أسئلة كتير في وقت قصير — استنى شوية وحاول تاني.",
      };
    }
  }

  await db.question.create({
    data: {
      productId: product.id,
      askerName: validated.data.askerName,
      question: validated.data.question,
      phone: validated.data.phone,
      status: "pending",
      askerIpHash,
    },
  });
  return { ok: true, status: 201 };
}
