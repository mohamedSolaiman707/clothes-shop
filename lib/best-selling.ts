// Discovery-nav phase: pure «الأكثر مبيعًا» ranking logic, shared by
// the homepage best-sellers section (lib/home-data.ts) and the shop
// sort (?sort=best-selling in app/utils/filteredData.tsx). Kept free of
// Prisma imports so it can be unit-checked in plain Node and safely
// imported from the filter util.
//
// Sales are REAL order-item quantities only. The server queries that
// feed this module exclude cancelled/returned orders (see
// lib/home-data.ts) — nothing here invents a sale.

export type SoldQuantityRow = {
  productId: string;
  quantity: number | null;
};

/** Sum sold quantities per product id (legacy rows without a quantity
 *  count as one unit, matching the homepage best-sellers logic). */
export function aggregateSoldQuantities(
  rows: SoldQuantityRow[]
): Map<string, number> {
  const totals = new Map<string, number>();
  for (const row of rows) {
    totals.set(
      row.productId,
      (totals.get(row.productId) ?? 0) + (row.quantity ?? 1)
    );
  }
  return totals;
}

/**
 * Comparator for «الأكثر مبيعًا»: most units sold first; products with
 * zero (or unknown) sales sink to the end. Ties return 0 so the
 * existing catalog order is preserved (Array.sort is stable).
 */
export function compareByBestSelling(
  a: { soldQuantity?: number | null },
  b: { soldQuantity?: number | null }
): number {
  return (b.soldQuantity ?? 0) - (a.soldQuantity ?? 0);
}
