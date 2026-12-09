// Per-color images phase: helpers shared by the storefront product page.
//
// A product carries two parallel representations of its gallery:
// - `imageURLs: string[]` — the original list, still used by product cards,
//   the cart and every other consumer (unchanged by this phase).
// - `images: { url, color }[]` — the same URLs with an optional color tag
//   (null = generic image, shown for every color). Only products created or
//   edited after this phase have it; older products fall back to imageURLs
//   with every image treated as generic.

import type { ProductImage } from "@/types";

type ProductImagesSource = {
  imageURLs?: string[] | null;
  images?: ProductImage[] | null;
};

/** The product's gallery as { url, color } entries, in display order. */
export function normalizeProductImages(
  product: ProductImagesSource
): ProductImage[] {
  if (product.images && product.images.length > 0) {
    return product.images.map((img) => ({
      url: img.url,
      color: img.color ?? null,
    }));
  }
  return (product.imageURLs ?? []).map((url) => ({ url, color: null }));
}

/**
 * URLs to show for the selected color: images tagged with that color plus
 * generic (untagged) images. When nothing matches (e.g. the color has no
 * tagged images and there are no generic ones), fall back to ALL images so
 * the gallery is never empty for a product that has photos.
 */
export function filterImageUrlsForColor(
  images: ProductImage[],
  color: string | null | undefined
): string[] {
  if (!color) return images.map((img) => img.url);
  const matching = images.filter(
    (img) => img.color === color || img.color === null || img.color === ""
  );
  if (matching.length > 0) return matching.map((img) => img.url);
  return images.map((img) => img.url);
}

/**
 * Server-side (API) validation for one image color tag: the tag survives
 * only when it names one of the product's declared colors; anything else
 * (unknown color, free-text mismatch, non-string) is coerced to null so the
 * image becomes generic instead of silently disappearing from the gallery.
 */
export function coerceImageColor(
  value: unknown,
  declaredColors: string[]
): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return declaredColors.includes(trimmed) ? trimmed : null;
}
