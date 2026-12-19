import { revalidateTag } from "next/cache";

// Hardening Group C: one tag for every cached catalog read
// (lib/server-data). Admin catalog mutations and stock-changing
// order events call this so edits show immediately; the 60s TTL in
// server-data is only the safety net for paths that forget.
export const CATALOG_CACHE_TAG = "catalog";
// Admin-speed phase: dashboard aggregates/alerts/smart-admin/sidebar
// counters cache 30-45s under this tag; mutations below invalidate
// immediately so numbers stay accurate after any admin action.
export const ADMIN_CACHE_TAG = "admin-dashboard";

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
  } catch {
    // Outside a request context (scripts/tests): TTL still bounds staleness.
  }
}
