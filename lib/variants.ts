// Phase 1: shared helpers for product variants (color x size combinations).

// When a product has sizes but the admin entered no colors, its variants are
// generated under this single implicit color and the storefront hides the
// color picker (the product behaves as a size-only product).
export const DEFAULT_COLOR = "Default";

export type VariantLike = {
  color: string;
  sizeId: string;
  price?: number | null;
  stock: number;
};

/** Stable key for one (color, sizeId) combination. */
export const variantKey = (color: string, sizeId: string) =>
  `${color}::${sizeId}`;

/** Find the variant for a chosen combination, if it exists. */
export function findVariant<T extends VariantLike>(
  variants: T[] | undefined,
  color: string,
  sizeId: string
): T | undefined {
  if (!variants) return undefined;
  return variants.find((v) => v.color === color && v.sizeId === sizeId);
}

/**
 * The selectable colors of a product: its declared colors when present,
 * otherwise the distinct colors of its variants. Shared by the product
 * info panel (color picker) and the page wrapper (gallery filtering) so
 * both always agree on the selected color.
 */
export function colorOptionsFor(product: {
  colors?: string[] | null;
  variants?: { color: string }[] | null;
}): string[] {
  const fromProduct = (product.colors ?? []).filter(
    (c) => typeof c === "string" && c.length > 0
  );
  if (fromProduct.length > 0) return fromProduct;
  return Array.from(
    new Set((product.variants ?? []).map((v) => v.color))
  );
}

/**
 * The price a shopper pays for a variant: the variant's own price when set,
 * otherwise the product's effective price (discounted finalPrice when a
 * discount is active, else the base price).
 */
export function effectivePrice(
  product: { price: number | string; finalPrice?: number | null },
  variant?: VariantLike | null
): number {
  if (variant && variant.price != null) return Number(variant.price);
  // A finalPrice that is not BELOW the base price is not a discount —
  // never charge/display it as one (fake-discount guard).
  if (
    product.finalPrice &&
    product.finalPrice > 0 &&
    product.finalPrice < Number(product.price)
  )
    return Number(product.finalPrice);
  return Number(product.price);
}

/**
 * THE discount-percent rule, shared by card, product page and any
 * «خصم لحد X%» claim: floored whole percent of the real saving, and
 * null when there is no genuine saving of at least 1% — the same
 * product can never read 25% on the card and 30% on its page.
 */
export function discountPercentFor(
  compareAt: number | null | undefined,
  price: number | null | undefined
): number | null {
  const base = Number(compareAt);
  const paid = Number(price);
  if (!Number.isFinite(base) || !Number.isFinite(paid)) return null;
  if (base <= 0 || paid < 0 || paid >= base) return null;
  const percent = Math.floor(((base - paid) / base) * 100);
  return percent >= 1 ? percent : null;
}

export interface PriceDisplay {
  /** Price to show big: min in-stock variant price (card + product
   *  page before a size is picked always agree). */
  price: number;
  /** Struck-through compare-at — ONLY when genuinely higher than the
   *  shown price. A variant priced ABOVE base shows no compare-at:
   *  a struck-through lower price would fake a discount on an
   *  increase. Null = no compare-at. */
  compareAt: number | null;
  /** Real discount percent vs compareAt (floored), null when none. */
  discountPercent: number | null;
  /** True when in-stock variants span a price range («يبدأ من»). */
  isFromPrice: boolean;
}

/**
 * Honest price display for cards and the product page header.
 * With variants: the cheapest IN-STOCK variant is the headline
 * (a cheap sold-out size must not bait the card); when everything
 * is sold out the cheapest variant overall is shown. Compare-at is
 * the base price only when it is genuinely above the shown price.
 */
export function priceDisplay(product: {
  price: number | string;
  finalPrice?: number | null;
  variants?: VariantLike[] | null;
}): PriceDisplay {
  const base = Number(product.price);
  const variants = product.variants ?? [];
  let price: number;
  let isFromPrice = false;
  if (variants.length > 0) {
    const inStock = variants.filter((v) => (v.stock ?? 0) > 0);
    const pool = inStock.length > 0 ? inStock : variants;
    const prices = pool.map((v) => effectivePrice(product, v));
    price = Math.min(...prices);
    isFromPrice = Math.max(...prices) > price;
  } else {
    price = effectivePrice(product);
  }
  const compareAt =
    Number.isFinite(base) && base > price ? base : null;
  return {
    price,
    compareAt,
    discountPercent: discountPercentFor(compareAt, price),
    isFromPrice,
  };
}
