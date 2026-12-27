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
import {
  aiAngleLabel,
  aiAngleSpinOrder,
  buildSpinSequence,
  type SpinFrame,
} from "@/lib/ai-model-shared";

type ProductImagesSource = {
  imageURLs?: string[] | null;
  images?: ProductImage[] | null;
};

/** Public S3 bucket that hosts every store image (products + billboards). */
export const S3_BASE_URL =
  "https://mo-clothes-shop-images.s3.eu-north-1.amazonaws.com";

/**
 * Kids-demo repair: is this stored value a real image path/URL?
 * The live kids demo rendered `…amazonaws.comundefined` — a product
 * with an EMPTY imageURLs list fed `${baseUrl}${imageURLs[0]}`. Any
 * value that is empty, or carries a literal "undefined"/"null" path
 * segment (the stringified JS hole), is NOT an image and must never
 * be persisted or rendered. Pure — unit-checked.
 */
export function isValidStoredImagePath(raw: unknown): raw is string {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (/\s/.test(trimmed)) return false;
  const segments = trimmed.split(/[/?#]/).filter(Boolean);
  if (segments.length === 0) return false;
  return !segments.some((segment) => {
    const lower = segment.toLowerCase();
    return lower === "undefined" || lower === "null";
  });
}

/** Only the valid entries of a stored image list, order preserved. */
export function validStoredImagePaths(
  list?: (string | null | undefined)[] | null
): string[] {
  return (list ?? []).filter(isValidStoredImagePath);
}

/**
 * Is this stored value a site-local public asset (served from
 * `public/`) rather than an S3 key? The seeded hero slides store
 * `/images/hero/mother-baby.jpg` and `/images/categories/*.jpg`
 * (scripts/seed-hero-slides.mjs, lib/hero-carousel defaults), and
 * root assets like `/logo.png` exist too. Prefixing those with the
 * S3 bucket produced dead `…amazonaws.com/images/hero/…` URLs —
 * the broken alt-text tiles in the admin media picker. S3 upload
 * keys never start with `/images/` (they are `products/…`,
 * `billboards/…`, `brands/…`), and a leading-slash S3 key like
 * `/billboards/x.jpg` has a second segment, so it does not match
 * the root-file rule either.
 */
export function isSiteLocalImagePath(raw: unknown): boolean {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (trimmed.startsWith("//")) return false;
  if (trimmed.startsWith("/images/")) return true;
  return /^\/[^/]+\.(?:png|jpe?g|webp|svg|gif|avif)$/i.test(trimmed);
}

/**
 * Resolve a stored image path to a full URL. Stored paths have
 * inconsistent leading slashes in the existing data — normalize so both
 * forms resolve against the bucket exactly once. Full URLs, browser
 * preview URLs (blob:/data:) and site-local public assets pass
 * through; empty/invalid input returns null so callers show a
 * placeholder instead of a broken `…/undefined` image.
 */
export function resolveImageUrl(raw?: string | null): string | null {
  if (!isValidStoredImagePath(raw)) return null;
  const trimmed = raw.trim();
  if (/^(?:https?:|blob:|data:)/i.test(trimmed)) return trimmed;
  if (isSiteLocalImagePath(trimmed)) return trimmed;
  return `${S3_BASE_URL}/${trimmed.replace(/^\/+/, "")}`;
}

/** The product's gallery as { url, color } entries, in display order. */
export function normalizeProductImages(
  product: ProductImagesSource
): ProductImage[] {
  const embedded = (product.images ?? []).filter((img) =>
    isValidStoredImagePath(img?.url)
  );
  if (embedded.length > 0) {
    return embedded.map((img) => ({
      url: img.url,
      color: img.color ?? null,
      isAiGenerated: img.isAiGenerated ?? null,
      angle: img.angle ?? null,
      spinOrder: img.spinOrder ?? null,
    }));
  }
  return validStoredImagePaths(product.imageURLs).map((url) => ({
    url,
    color: null,
  }));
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

/**
 * Single representative image URL for a selected color (look/cart
 * picker rows): an image explicitly tagged with that color wins over
 * generic ones regardless of gallery order; when the color has no
 * tagged image, fall back to the first generic image, then the first
 * image overall. Null only when the product has no photos at all.
 * Honest by construction: if the admin never tagged images per color,
 * every color shows the same generic photo — that is data, not a bug.
 */
export function imageUrlForColor(
  product: ProductImagesSource,
  color: string | null | undefined
): string | null {
  const images = normalizeProductImages(product);
  if (images.length === 0) return null;
  if (color) {
    const tagged = images.find((img) => img.color === color);
    if (tagged) return tagged.url;
  }
  const generic = images.find((img) => !img.color);
  return (generic ?? images[0]).url;
}

/** Same color filtering as filterImageUrlsForColor, keeping metadata. */
export function filterImagesForColor(
  images: ProductImage[],
  color: string | null | undefined
): ProductImage[] {
  if (!color) return images;
  const matching = images.filter(
    (img) => img.color === color || img.color === null || img.color === ""
  );
  return matching.length > 0 ? matching : images;
}

/**
 * Drag-to-rotate frames from the (color-filtered) gallery: images that
 * carry an angle tag, expanded into a continuous rotation sequence.
 * Creative-display phase: the tag may come from an API-approved AI
 * frame OR from the owner tagging a manually produced photo by hand
 * (AI-generated or real) — either way it is an owner-confirmed angle.
 * isAiGenerated stays separate and drives the honesty note, not spin
 * eligibility. Empty unless at least 3 distinct angles exist — below
 * that the normal gallery is the honest presentation.
 */
export function spinFramesFromImages(images: ProductImage[]): SpinFrame[] {
  const frames: SpinFrame[] = images
    .filter((img) => img.angle)
    .map((img) => ({
      url: img.url,
      angle: img.angle as string,
      label: aiAngleLabel(img.angle),
      spinOrder: img.spinOrder ?? aiAngleSpinOrder(img.angle),
    }));
  const distinctAngles = new Set(frames.map((f) => f.angle)).size;
  if (distinctAngles < 3) return [];
  return buildSpinSequence(frames);
}
