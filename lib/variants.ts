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
