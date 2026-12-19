// Hardening phase: atomic order cancellation + stale-pending sweep.
//
// Cancel race (the bug this fixes): the old admin PATCH read the
// order, released stock/coupon, then updated — two simultaneous
// cancels could both pass the read and restore stock/coupon twice.
// Now the status transition itself is the claim: a single conditional
// updateMany (where status != "cancelled", plus the restore flags)
// flips status + stockRestored + couponUsageRestored atomically, and
// ONLY the request that matched (count === 1) releases stock/coupon.
// The loser matches nothing and restores nothing. Exactly once.
//
// The same path powers the lazy auto-release sweep: pending orders
// older than 48h are cancelled (stock + coupon returned) when the
// admin orders list loads or a new order is created — no cron, no
// paid service. Server-only.

import { db } from "@/lib/db";
import { releaseCouponUsage } from "@/lib/coupon-server";
import {
  PENDING_AUTO_RELEASE_HOURS,
  PENDING_ORDER_STATUSES,
} from "@/lib/hardening";
import { releaseStock, reservationsFromOrderItems } from "@/lib/stock";
import { revalidateProduct } from "@/lib/revalidate-catalog";
import {
  adjustSoldCounts,
  refreshProductsScaleFields,
} from "@/lib/catalog-counters-server";

export interface CancelOrderResult {
  /** True when THIS call performed the transition + restore. */
  cancelled: boolean;
  /** True when the order was already cancelled (nothing restored). */
  alreadyCancelled: boolean;
}

/**
 * Atomically cancel an order and return its reserved stock + coupon
 * usage exactly once. `onlyFromStatuses` restricts the transition
 * (the sweep only cancels still-pending orders, so an order the admin
 * just confirmed is never auto-cancelled under them).
 */
export async function cancelOrderAtomic(
  orderId: string,
  options?: { onlyFromStatuses?: readonly string[] }
): Promise<CancelOrderResult> {
  const current = await db.order.findUnique({
    where: { id: orderId },
    include: { orderItems: true },
  });
  if (!current) return { cancelled: false, alreadyCancelled: false };
  if (current.status === "cancelled") {
    return { cancelled: false, alreadyCancelled: true };
  }

  const where: Record<string, unknown> = {
    id: orderId,
    status: options?.onlyFromStatuses
      ? { in: [...options.onlyFromStatuses] }
      : { not: "cancelled" },
  };
  // Claim the transition + both restore flags in ONE conditional
  // update. A racing cancel/reactivate makes this match nothing.
  const claimed = await db.order.updateMany({
    where: where as never,
    data: {
      status: "cancelled",
      stockRestored: true,
      couponUsageRestored: true,
      statusChangedAt: new Date(),
    } as never,
  });
  if (claimed.count !== 1) {
    return { cancelled: false, alreadyCancelled: true };
  }

  // We won the claim — restore exactly what this order reserved.
  // Flags were set in the claim, so even if a restore step fails the
  // order can never be double-restored by a retry; failures are
  // logged structured (order id only, no PII) for manual fixing.
  try {
    if (!current.stockRestored) {
      await releaseStock(reservationsFromOrderItems(current.orderItems));
    }
    const couponId = (current as { couponId?: string | null }).couponId;
    const couponRestored = (current as { couponUsageRestored?: boolean })
      .couponUsageRestored;
    if (couponId && !couponRestored) {
      await releaseCouponUsage(couponId);
    }
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "order_cancel_restore_failed",
        orderId,
        error: error instanceof Error ? error.message : String(error),
      })
    );
  }
  // ZOMA scale: a cancelled order stops counting as a sale; stock
  // fields refresh and each affected product invalidates precisely.
  // A returned order already stopped counting when it was returned;
  // cancelling it afterwards must not decrement twice.
  if (current.status !== "returned") {
    await adjustSoldCounts(
      current.orderItems.map((item: { productId: string; quantity?: number | null }) => ({
        productId: item.productId,
        quantity: item.quantity ?? 1,
      })),
      -1
    );
  }
  await refreshProductsScaleFields(
    current.orderItems.map((item: { productId: string }) => item.productId)
  );
  for (const item of current.orderItems as { productId: string }[]) revalidateProduct(item.productId);
  return { cancelled: true, alreadyCancelled: false };
}

/**
 * Lazy sweep: cancel pending orders older than the auto-release
 * window, returning their stock/coupon. Bounded (50 per call),
 * best-effort — callers log and continue on failure. Returns how
 * many orders this call actually released.
 */
export async function releaseStalePendingOrders(
  now: Date = new Date()
): Promise<number> {
  const cutoff = new Date(
    now.getTime() - PENDING_AUTO_RELEASE_HOURS * 60 * 60 * 1000
  );
  const stale = await db.order.findMany({
    where: {
      status: { in: [...PENDING_ORDER_STATUSES] },
      createdAt: { lt: cutoff },
    } as never,
    select: { id: true },
    orderBy: { createdAt: "asc" },
    take: 50,
  });

  let released = 0;
  for (const order of stale as Array<{ id: string }>) {
    const result = await cancelOrderAtomic(order.id, {
      onlyFromStatuses: PENDING_ORDER_STATUSES,
    });
    if (result.cancelled) released++;
  }
  if (released > 0) {
    console.error(
      JSON.stringify({ event: "pending_orders_auto_released", released })
    );
  }
  return released;
}

/** Fire-and-forget wrapper for request paths that must not fail. */
export function sweepStalePendingOrdersBestEffort(): void {
  releaseStalePendingOrders().catch((error) => {
    console.error(
      JSON.stringify({
        event: "pending_order_sweep_failed",
        error: error instanceof Error ? error.message : String(error),
      })
    );
  });
}
