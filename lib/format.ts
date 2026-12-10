// Phase 2: single place for price formatting across the whole app.
// Egyptian pounds with Latin digits, e.g. formatPrice(450) -> "450.00 ج.م".
const numberFormatter = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatPrice(value: number | string | null | undefined): string {
  const num = typeof value === "string" ? Number(value) : value ?? 0;
  if (typeof num !== "number" || Number.isNaN(num)) {
    return `0.00 ج.م`;
  }
  return `${numberFormatter.format(num)} ج.م`;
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
