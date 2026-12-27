// ZOMA scale phase: maintain the denormalized Product fields
// (searchText/displayPrice/inStock/soldCount/rating*) that let the
// storefront filter/sort/paginate in MongoDB. Server-only.
//
// Every helper is BEST-EFFORT: a counter failure must never fail a
// checkout, an order transition or a review moderation. Drift is
// repairable at any time with scripts/backfill-scale-counters.mjs,
// which recomputes every field from the source rows (order items,
// approved reviews, variants) in chunks.
//
// The generated Prisma client in some environments predates these
// fields (prisma generate runs as part of the merge steps), so args
// touching them are cast through `never` — same pattern as the
// rate-limit delegate.

import { db } from "@/lib/db";
import { ratingAggregates, scaleFieldsFor } from "@/lib/catalog-query";

function logCounterFailure(event: string, error: unknown): void {
  console.error(
    JSON.stringify({
      event,
      error: error instanceof Error ? error.message : String(error),
    })
  );
}

/**
 * Recompute searchText/displayPrice/inStock for one product from its
 * current row + variants. Call after any product/variant/stock write
 * (create, edit, import chunk, checkout, cancel/reactivate).
 */
export async function refreshProductScaleFields(
  productId: string
): Promise<void> {
  try {
    const product = (await db.product.findUnique({
      where: { id: productId },
      select: {
        title: true,
        category: true,
        description: true,
        price: true,
        finalPrice: true,
        colors: true,
        gender: true,
        importCode: true,
        // Brands phase: brand name joins searchText (searching the
        // brand finds its pieces); refreshed on product save and on
        // brand rename (brands API refreshes its products).
        brand: { select: { name: true } },
        variants: { select: { color: true, price: true, stock: true } },
      } as never,
    })) as {
      title: string;
      category: string;
      description: string;
      price: number;
      finalPrice: number | null;
      colors: string[];
      gender: string | null;
      importCode: string | null;
      brand?: { name: string } | null;
      variants: { color: string; price: number | null; stock: number }[];
    } | null;
    if (!product) return;
    await db.product.update({
      where: { id: productId },
      data: scaleFieldsFor({ ...product, brandName: product.brand?.name ?? null }, product.variants ?? []) as never,
    });
  } catch (error) {
    logCounterFailure("scale_fields_refresh_failed", error);
  }
}

/** Refresh many products (import chunk / order lines), bounded. */
export async function refreshProductsScaleFields(
  productIds: string[]
): Promise<void> {
  const ids = Array.from(new Set(productIds.filter(Boolean))).slice(0, 100);
  for (const id of ids) {
    await refreshProductScaleFields(id);
  }
}

export interface SoldLine {
  productId: string;
  quantity: number;
}

/**
 * Move soldCount for order lines: +1 direction when an order starts
 * counting as a sale (checkout, reactivation), -1 when it stops
 * (cancel/return). Cancelled/returned orders are not sales — the
 * same definition the homepage ranking always used. Decrements are
 * clamped at zero so drift can never produce a negative counter.
 */
export async function adjustSoldCounts(
  lines: SoldLine[],
  direction: 1 | -1
): Promise<void> {
  const byProduct = new Map<string, number>();
  for (const line of lines) {
    if (!line.productId) continue;
    const qty = Math.max(0, Math.floor(line.quantity) || 0);
    if (qty === 0) continue;
    byProduct.set(line.productId, (byProduct.get(line.productId) ?? 0) + qty);
  }
  for (const [productId, qty] of Array.from(byProduct.entries())) {
    try {
      if (direction === 1) {
        await db.product.updateMany({
          where: { id: productId },
          data: { soldCount: { increment: qty } } as never,
        });
      } else {
        const decremented = await db.product.updateMany({
          where: { id: productId, soldCount: { gte: qty } } as never,
          data: { soldCount: { decrement: qty } } as never,
        });
        if (decremented.count === 0) {
          // Counter was absent/drifted below the line quantity:
          // clamp to zero instead of going negative.
          await db.product.updateMany({
            where: { id: productId },
            data: { soldCount: 0 } as never,
          });
        }
      }
    } catch (error) {
      logCounterFailure("sold_count_adjust_failed", error);
    }
  }
}

/**
 * Move the rating aggregates when a review enters/leaves the
 * approved set (approve +rating/+1, reject/delete/edit of an
 * approved review -rating/-1). Sum/count move atomically via
 * increment; avg/score are then rewritten from the fresh pair.
 */
export async function adjustRatingCounters(
  productId: string,
  sumDelta: number,
  countDelta: number
): Promise<void> {
  if (!productId || (sumDelta === 0 && countDelta === 0)) return;
  try {
    await db.product.updateMany({
      where: { id: productId },
      data: {
        ratingSum: { increment: sumDelta },
        ratingCount: { increment: countDelta },
      } as never,
    });
    const row = (await db.product.findUnique({
      where: { id: productId },
      select: { ratingSum: true, ratingCount: true } as never,
    })) as { ratingSum: number | null; ratingCount: number | null } | null;
    if (!row) return;
    const aggregates = ratingAggregates(
      row.ratingSum ?? 0,
      row.ratingCount ?? 0
    );
    await db.product.updateMany({
      where: { id: productId },
      data: {
        ratingSum: aggregates.ratingSum,
        ratingCount: aggregates.ratingCount,
        ratingAvg: aggregates.ratingAvg,
        ratingScore: aggregates.ratingScore,
      } as never,
    });
  } catch (error) {
    logCounterFailure("rating_counter_adjust_failed", error);
  }
}
