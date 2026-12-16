import { db } from "@/lib/db";

// Coupons phase: server-side usage claiming, same discipline as the
// stock guard (lib/stock.ts). Claiming is a SINGLE conditional update:
//   updateMany({ where: { id, isActive, dates..., usedCount: { lt: limit } },
//                data:  { usedCount: { increment: 1 } } })
// A single-document update in MongoDB is atomic, so when two orders
// race for the last redemption exactly one matches (count === 1) and
// the other is rejected — the usage limit can never be exceeded.
// Releasing (order failure / cancellation) decrements conditionally
// so usedCount never goes below zero.

/**
 * Atomically claim one redemption. Returns false when the coupon was
 * deactivated, expired, or exhausted between validation and claim —
 * the caller rejects with a 409 Arabic retry message instead of
 * silently charging full price.
 */
export async function tryClaimCouponUsage(
  couponId: string,
  usageLimit: number | null,
  now: Date = new Date()
): Promise<boolean> {
  const result = await db.coupon.updateMany({
    where: {
      id: couponId,
      isActive: true,
      // Catalog-fix audit: also match UNSET dates (Prisma/Mongo
      // equality-null does not match absent fields). Coupons are
      // created with explicit nulls today, so this is defensive.
      OR: [{ startsAt: null }, { startsAt: { isSet: false } }, { startsAt: { lte: now } }],
      AND: [
        { OR: [{ endsAt: null }, { endsAt: { isSet: false } }, { endsAt: { gte: now } }] },
        ...(usageLimit != null
          ? [{ usedCount: { lt: usageLimit } }]
          : []),
      ],
    },
    data: { usedCount: { increment: 1 } },
  });
  return result.count === 1;
}

/** Return one claimed redemption (order failed or was cancelled). */
export async function releaseCouponUsage(
  couponId: string | null | undefined
): Promise<void> {
  if (!couponId) return;
  await db.coupon.updateMany({
    where: { id: couponId, usedCount: { gt: 0 } },
    data: { usedCount: { decrement: 1 } },
  });
}

/**
 * How many times this customer already redeemed the coupon.
 * Signed-in customers are counted by Clerk userId, guests by the
 * checkout mobile number (normalized 01xxxxxxxxx). Cancelled orders
 * don't count — their usage was restored. This is a count-then-claim
 * check: the TOTAL limit is race-proof via tryClaimCouponUsage, while
 * two simultaneous orders from the same customer could both pass the
 * per-customer count — an accepted, documented limitation (the window
 * is one customer racing themselves, and COD orders are phone-confirmed
 * before shipping anyway).
 */
export async function countCustomerRedemptions(
  couponId: string,
  customer: { userId: string | null; phone: string }
): Promise<number> {
  return db.order.count({
    where: {
      couponId,
      couponUsageRestored: false,
      status: { not: "cancelled" },
      ...(customer.userId
        ? { userId: customer.userId }
        : { customerPhone: customer.phone }),
    },
  });
}
