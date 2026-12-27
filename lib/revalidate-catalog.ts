import { revalidatePath, revalidateTag } from "next/cache";

// Hardening Group C: one tag for every cached catalog read
// (lib/server-data). Admin catalog mutations and stock-changing
// order events call this so edits show immediately; the 60s TTL in
// server-data is only the safety net for paths that forget.
export const CATALOG_CACHE_TAG = "catalog";
// Admin-speed phase: dashboard aggregates/alerts/smart-admin/sidebar
// counters cache 30-45s under this tag; mutations below invalidate
// immediately so numbers stay accurate after any admin action.
export const ADMIN_CACHE_TAG = "admin-dashboard";
// ZOMA scale phase: precise invalidation. A single product's core
// read caches for an hour under its OWN tag, so editing one product
// never flushes every other product page; the sitemap data caches
// under its own tag too. List reads (shop/home/facets) still share
// the catalog tag — any product can enter/leave a list — but their
// TTLs are longer now because invalidation, not expiry, is what
// keeps them correct.
export const SITEMAP_CACHE_TAG = "sitemap";

export function productCacheTag(productId: string): string {
  return `product:${productId}`;
}

export function revalidateAdmin(): void {
  try {
    revalidateTag(ADMIN_CACHE_TAG);
  } catch {
    // Outside a request context: TTL still bounds staleness.
  }
}

export function revalidateCatalog(): void {
  try {
    revalidateTag(CATALOG_CACHE_TAG);
    revalidateTag(ADMIN_CACHE_TAG);
    revalidateTag(SITEMAP_CACHE_TAG);
    // Perf phase 2: ISR shells refresh immediately on admin/stock edits.
    revalidatePath("/");
    revalidatePath("/shop");
    revalidatePath("/featured");
    revalidatePath("/product/[productId]", "page");
    revalidatePath("/shop/[category]", "page");
    // Brands phase: brand pages + homepage brand section.
    revalidatePath("/brands/[slug]", "page");
  } catch {
    // Outside a request context (scripts/tests): TTL still bounds staleness.
  }
}

/**
 * Precise invalidation for ONE product change (edit, stock move,
 * review moderation): its own page/tag plus the shared list reads it
 * can appear in. Other products' cached cores stay warm.
 */
export function revalidateProduct(productId: string): void {
  try {
    if (productId) {
      revalidateTag(productCacheTag(productId));
      revalidatePath(`/product/${productId}`);
    }
    revalidateTag(CATALOG_CACHE_TAG);
    revalidateTag(ADMIN_CACHE_TAG);
    revalidateTag(SITEMAP_CACHE_TAG);
    revalidatePath("/");
    revalidatePath("/shop");
    revalidatePath("/featured");
    revalidatePath("/shop/[category]", "page");
  } catch {
    // Outside a request context (scripts/tests): TTL still bounds staleness.
  }
}
