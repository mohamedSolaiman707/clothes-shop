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
  if (product.finalPrice && product.finalPrice > 0)
    return Number(product.finalPrice);
  return Number(product.price);
}
