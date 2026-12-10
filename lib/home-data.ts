import { db } from "@/lib/db";

// Homepage-wow phase: server-side homepage data that must come from real
// store records (never invented for display).

type SoldRow = {
  productId: string;
  quantity: number | null;
};

/**
 * Product ids ranked by REAL units sold (sum of order-item quantities),
 * best first. Cancelled/returned orders do not count as sales; legacy
 * orders without a status still count. Returns [] when there are no
 * orders yet or the database is unreachable — the homepage then falls
 * back to featured products under an honest «مختارات زيّ» label instead
 * of faking a best-sellers list.
 */
export async function getBestSellerProductIds(
  limit = 8
): Promise<string[]> {
  try {
    const rows: SoldRow[] = await db.orderItem.findMany({
      where: {
        order: {
          OR: [
            { status: null },
            { status: { notIn: ["cancelled", "returned"] } },
          ],
        },
      },
      select: { productId: true, quantity: true },
      // Small store, small scan — capped so this can never run away.
      take: 5000,
    });

    const totals = new Map<string, number>();
    for (const row of rows) {
      totals.set(
        row.productId,
        (totals.get(row.productId) ?? 0) + (row.quantity ?? 1)
      );
    }

    return Array.from(totals.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([productId]) => productId);
  } catch {
    return [];
  }
}
