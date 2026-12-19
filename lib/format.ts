// Phase 2: single place for price formatting across the whole app.
// Egyptian pounds with Latin digits.
//
// Creative-display phase: prices DISPLAY as whole pounds, rounded UP
// (1,104.15 -> "1,105 ج.م", 450 -> "450 ج.م"). Display only — no stored
// value, cart math or checkout total is ever changed by this file; the
// exact amounts still live in the database and in the JSON-LD offer
// price (lib/seo.ts). Rounding up (rather than to nearest) is the
// chosen rule so a displayed price is never below the amount actually
// charged. Note the honest consequence: displayed line items can sum
// to a pound or two more than the displayed total (each figure is
// rounded independently); the total itself is the stored total,
// rounded the same way.
const numberFormatter = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

/**
 * Whole-pound display value of a price: rounded up, with a tiny epsilon
 * so float dust on an already-whole amount (1105.0000000001 from
 * discount math) does not display as 1,106. Pure — unit-checked.
 */
export function roundPriceDisplay(
  value: number | string | null | undefined
): number {
  const num = typeof value === "string" ? Number(value) : value ?? 0;
  if (typeof num !== "number" || Number.isNaN(num)) return 0;
  const rounded = Math.ceil(num - 1e-9);
  return rounded === 0 ? 0 : rounded; // avoid "-0 ج.م"
}

export function formatPrice(value: number | string | null | undefined): string {
  return `${numberFormatter.format(roundPriceDisplay(value))} ج.م`;
}

/** Quick-fixes phase: correct Arabic plural for a product count —
 *  0 لا توجد منتجات، 1 منتج واحد، 2 منتجين، 3–10 منتجات، 11+ منتج. */
export function formatProductCount(count: number): string {
  if (count <= 0) return "لا توجد منتجات";
  if (count === 1) return "منتج واحد";
  if (count === 2) return "منتجين";
  if (count <= 10) return `${count} منتجات`;
  return `${count} منتج`;
}

/**
 * Price-filter slider bounds from card prices: min floors, max CEILS
 * so the slider max always includes the most expensive product's
 * displayed price (551.65 → card 552 → slider max 552, never 551).
 * Null when there is nothing priced to filter.
 */
export function priceFilterBounds(
  prices: number[]
): { min: number; max: number } | null {
  const valid = (prices ?? []).filter(
    (price) => Number.isFinite(price) && price > 0
  );
  if (valid.length === 0) return null;
  return {
    min: Math.floor(Math.min(...valid)),
    max: roundPriceDisplay(Math.max(...valid)),
  };
}
