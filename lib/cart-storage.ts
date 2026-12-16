// Hardening Group C: cart persistence guard.
//
// The cart lives in localStorage (zustand persist, key
// "cart-storage"). Old/foreign shapes must never crash the store or
// resurrect junk lines: anything that is not a recognizable cart is
// ignored (empty cart), recognizable lines are kept with quantity
// clamped to a sane integer. Prices in the cart are display-only —
// checkout always recomputes from the DB (AGENTS.md rule 3).

export const CART_STORAGE_VERSION = 1;

export interface StoredCartState {
  items: unknown[];
  governorate: string;
}

function isCartLine(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== "object") return false;
  const line = value as Record<string, unknown>;
  return (
    typeof line.id === "string" &&
    line.id.length > 0 &&
    typeof line.title === "string" &&
    Number.isFinite(Number(line.price))
  );
}

/**
 * Migrate/normalize a persisted cart payload of any vintage:
 * - current shape { items, governorate } (version 0 or 1): kept,
 *   lines filtered + quantity clamped 1..99;
 * - bare array of lines (pre-zustand shape): adopted as items;
 * - anything else / newer unknown version: ignored (empty cart)
 *   rather than guessed at.
 */
export function migrateCartState(
  persisted: unknown,
  version: number
): StoredCartState {
  const empty: StoredCartState = { items: [], governorate: "" };
  if (version > CART_STORAGE_VERSION) return empty;
  const rawItems = Array.isArray(persisted)
    ? persisted
    : persisted && typeof persisted === "object"
      ? (persisted as { items?: unknown }).items
      : null;
  if (!Array.isArray(rawItems)) return empty;
  const items = rawItems.filter(isCartLine).map((line) => ({
    ...line,
    quantity: Math.min(
      99,
      Math.max(1, Math.floor(Number(line.quantity)) || 1)
    ),
  }));
  const governorate =
    persisted && typeof persisted === "object" && !Array.isArray(persisted)
      ? (persisted as { governorate?: unknown }).governorate
      : "";
  return {
    items,
    governorate: typeof governorate === "string" ? governorate : "",
  };
}
