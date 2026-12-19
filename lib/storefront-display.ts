// Creative product-display phase (Part 2, storefront): pure logic for
// the gallery zoom/lightbox, the product-video slide, the
// «كمّل اللوك» quick-add decision and the honest low-stock line.
// No React, no DOM — unit-checkable in plain node, shared by the
// gallery, the lightbox and the complete-the-look cards.

import type { Product, ProductVariant } from "@/types";
import { isValidStoredImagePath } from "@/lib/images";

// ---------------------------------------------------------------------
// Gallery slides: images plus the optional product video
// ---------------------------------------------------------------------

export type GallerySlide =
  | { kind: "image"; url: string }
  | { kind: "video"; url: string; poster: string | null };

/**
 * Slide order for the product gallery. The video (when the owner
 * uploaded one) sits right AFTER the first photo: the first photo
 * stays the page's first impression / LCP element and the video
 * poster, and the clip is one swipe away instead of buried at the
 * end. No video = the images exactly as before (zero change).
 */
export function buildGallerySlides(
  images: string[],
  videoUrl?: string | null
): GallerySlide[] {
  // ZOMA-ready: undefined/blank/"undefined"-segment entries never
  // become slides — the main stage falls back to the first VALID
  // thumbnail instead of rendering blank.
  const validImages = (images ?? []).filter(isValidStoredImagePath);
  const slides: GallerySlide[] = validImages.map((url) => ({
    kind: "image",
    url,
  }));
  const video = videoUrl?.trim();
  if (!video || !isValidStoredImagePath(video)) return slides;
  const videoSlide: GallerySlide = {
    kind: "video",
    url: video,
    poster: validImages[0] ?? null,
  };
  if (slides.length === 0) return [videoSlide];
  return [slides[0], videoSlide, ...slides.slice(1)];
}

// ---------------------------------------------------------------------
// Zoom math. One model everywhere (desktop hover lens, mobile pinch /
// double-tap, lightbox): the image scales around the stage CENTER and
// a screen-pixel translate offset positions the zoomed view, i.e.
//   screenPoint = center + offset + scale * (imagePoint - center)
// so every gesture is just "choose scale + offset, then clamp".
// ---------------------------------------------------------------------

export interface ZoomState {
  scale: number;
  /** Screen-pixel pan offset (0,0 = centered). */
  x: number;
  y: number;
}

export const ZOOM_IDENTITY: ZoomState = { scale: 1, x: 0, y: 0 };
export const HOVER_ZOOM_SCALE = 2;
export const DOUBLE_TAP_ZOOM_SCALE = 2.5;
export const MAX_ZOOM_SCALE = 4;

export function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Largest pan offset that keeps the zoomed image covering the stage
 * (no empty gap at the edges): the image overflows by
 * size * (scale - 1), half of it on each side.
 */
export function maxPanOffset(scale: number, size: number): number {
  return Math.max(0, (size * (scale - 1)) / 2);
}

export function clampZoom(
  zoom: ZoomState,
  stageWidth: number,
  stageHeight: number
): ZoomState {
  const scale = clampNumber(zoom.scale, 1, MAX_ZOOM_SCALE);
  if (scale <= 1) return ZOOM_IDENTITY;
  return {
    scale,
    x: clampNumber(zoom.x, -maxPanOffset(scale, stageWidth), maxPanOffset(scale, stageWidth)),
    y: clampNumber(zoom.y, -maxPanOffset(scale, stageHeight), maxPanOffset(scale, stageHeight)),
  };
}

/**
 * Desktop hover lens: the point under the cursor stays under the
 * cursor while magnified. From the model above with imagePoint =
 * cursor: offset = (1 - scale) * (cursor - center).
 */
export function hoverZoom(
  cursorX: number,
  cursorY: number,
  stageWidth: number,
  stageHeight: number,
  scale: number = HOVER_ZOOM_SCALE
): ZoomState {
  return clampZoom(
    {
      scale,
      x: (1 - scale) * (cursorX - stageWidth / 2),
      y: (1 - scale) * (cursorY - stageHeight / 2),
    },
    stageWidth,
    stageHeight
  );
}

/**
 * Double-tap zoom: the tapped point moves to the stage center.
 * offset = scale * (center - tap), clamped so the image still
 * covers the stage (taps near an edge land as close as possible).
 */
export function zoomToPoint(
  tapX: number,
  tapY: number,
  stageWidth: number,
  stageHeight: number,
  scale: number = DOUBLE_TAP_ZOOM_SCALE
): ZoomState {
  return clampZoom(
    {
      scale,
      x: scale * (stageWidth / 2 - tapX),
      y: scale * (stageHeight / 2 - tapY),
    },
    stageWidth,
    stageHeight
  );
}

/** Pinch: scale follows the finger-distance ratio from gesture start. */
export function pinchScale(
  startScale: number,
  startDistance: number,
  distance: number
): number {
  if (startDistance <= 0) return startScale;
  return clampNumber(
    (startScale * distance) / startDistance,
    1,
    MAX_ZOOM_SCALE
  );
}

export function zoomTransform(zoom: ZoomState): string {
  return `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.scale})`;
}

// ---------------------------------------------------------------------
// «كمّل اللوك» quick-add decision
// ---------------------------------------------------------------------

export type QuickAddDecision =
  /** Safe to add directly: no variant choice exists to get wrong. */
  | { action: "add"; variant: ProductVariant | null; sizeName: string }
  /** A real choice exists — send the shopper to the product page. */
  | { action: "choose" }
  /** Nothing in stock — never offer an add that cannot succeed. */
  | { action: "sold-out" };

/**
 * Decide whether a complete-the-look card may add to cart directly.
 * Direct add ONLY when there is exactly one purchasable combination:
 * a single in-stock variant, or a legacy (no-variant) product with at
 * most one named size. Anything else links to the product page with
 * «اختر المقاس» — a wrong size/color is never added silently.
 */
export function quickAddDecision(
  product: Pick<Product, "variants" | "productSizes">
): QuickAddDecision {
  const variants = product.variants ?? [];
  if (variants.length > 0) {
    const inStock = variants.filter((v) => (v.stock ?? 0) > 0);
    if (inStock.length === 0) return { action: "sold-out" };
    if (inStock.length > 1) return { action: "choose" };
    const variant = inStock[0];
    return {
      action: "add",
      variant,
      sizeName: variant.size?.name ?? "",
    };
  }
  // Legacy product: sizes only, no stock tracking. One named size (or
  // none at all) needs no choice; an unnamed size row cannot be put
  // on a cart line honestly, so it goes to the product page instead.
  const sizes = product.productSizes ?? [];
  if (sizes.length === 0) return { action: "add", variant: null, sizeName: "" };
  if (sizes.length === 1 && sizes[0].name) {
    return { action: "add", variant: null, sizeName: sizes[0].name };
  }
  return { action: "choose" };
}

// ---------------------------------------------------------------------
// Honest stock line level (real selected-variant stock only)
// ---------------------------------------------------------------------

export type StockLevel = "out" | "critical" | "low" | "available";

/**
 * Urgency is shown only when stock is genuinely low: 1–2 critical,
 * 3–5 low, above that a plain «متوفر» with no count pressure.
 */
export function stockLevel(stock: number): StockLevel {
  if (stock <= 0) return "out";
  if (stock <= 2) return "critical";
  if (stock <= 5) return "low";
  return "available";
}
