import { db } from "@/lib/db";
import { unstable_cache } from "next/cache";
import { CATALOG_CACHE_TAG } from "@/lib/revalidate-catalog";
import { aggregateSoldQuantities } from "@/lib/best-selling";
import type { OrderStatus } from "@/lib/order-status";

// Homepage-wow phase: server-side homepage data that must come from real
// store records (never invented for display).

// Cancelled/returned orders are not sales; legacy orders without a
// status still count. Shared by the homepage ranking and the shop
// «الأكثر مبيعًا» sort so both always agree.
// Typed with the structural OrderStatus mirror: extracted from the
// findMany call, the literal would widen to string[] and the real
// Prisma client would reject it (same class as the reviews typefix).
const soldOrderItemsWhere: {
  order: {
    OR: (
      | { status: null }
      | { status: { isSet: false } }
      | { status: { notIn: OrderStatus[] } }
    )[];
  };
} = {
  order: {
    OR: [
      { status: null },
      // Pre-Phase-1 orders have no status field at all; Prisma/Mongo
      // equality-null does not match unset fields (catalog-fix).
      { status: { isSet: false } },
      { status: { notIn: ["cancelled", "returned"] } },
    ],
  },
};

/**
 * Product ids ranked by REAL units sold (sum of order-item quantities),
 * best first. Cancelled/returned orders do not count as sales; legacy
 * orders without a status still count. Returns [] when there are no
 * orders yet or the database is unreachable — the homepage then falls
 * back to featured products under an honest «مختارات ZOMA» label instead
 * of faking a best-sellers list.
 */
async function getBestSellerProductIdsUncached(
  limit = 8
): Promise<string[]> {
  try {
    const rows = await db.orderItem.findMany({
      where: soldOrderItemsWhere,
      select: { productId: true, quantity: true },
      // Small store, small scan — capped so this can never run away.
      take: 5000,
    });

    return Array.from(aggregateSoldQuantities(rows).entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([productId]) => productId);
  } catch {
    return [];
  }
}

/**
 * Discovery-nav phase: real sold quantities for a specific product
 * list, in ONE bounded query (no N+1), so shop/category/featured can
 * sort by «الأكثر مبيعًا» (?sort=best-selling) with the exact same
 * sales definition as the homepage. Products absent from the map have
 * zero sales and sort last. Failures degrade to an empty map — the
 * catalog still renders, just in its default order.
 */
export async function getSoldQuantitiesServer(
  productIds: string[]
): Promise<Map<string, number>> {
  if (productIds.length === 0) return new Map();
  try {
    const rows = await db.orderItem.findMany({
      where: {
        productId: { in: productIds },
        ...soldOrderItemsWhere,
      },
      select: { productId: true, quantity: true },
      // Same bounded scan as the homepage ranking.
      take: 5000,
    });
    return aggregateSoldQuantities(rows);
  } catch {
    return new Map();
  }
}

const getBestSellerIdsCached = unstable_cache(getBestSellerProductIdsUncached, ["catalog-best-sellers"], { revalidate: 60, tags: [CATALOG_CACHE_TAG] });
export async function getBestSellerProductIds(limit = 8): Promise<string[]> { return getBestSellerIdsCached(limit); }
