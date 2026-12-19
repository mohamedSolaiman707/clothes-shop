// Favorites persistence guard.
//
// Guest favorites live in localStorage (zustand persist, key
// "favorites-storage") and account favorites mirror there too. Old or
// corrupted shapes (ids as a string/object, numeric ids, duplicates,
// deleted adult-product ids) must never crash /favorites or the header
// badge: only clean string ids survive, capped and deduped.

export const FAVORITES_STORAGE_VERSION = 1;
export const MAX_FAVORITE_IDS = 200;

export interface StoredFavoritesState {
  ids: string[];
  ownerId: string | null;
}

export function sanitizeFavoriteIds(value: unknown): string[] {
  const raw = Array.isArray(value)
    ? value
    : typeof value === "string" || typeof value === "number"
      ? [value]
      : [];
  const ids: string[] = [];
  for (const entry of raw) {
    const id =
      typeof entry === "string"
        ? entry.trim()
        : typeof entry === "number" && Number.isFinite(entry)
          ? String(entry)
          : entry && typeof entry === "object"
            ? sanitizeFavoriteIds([
                (entry as { id?: unknown; productId?: unknown }).id ??
                  (entry as { productId?: unknown }).productId,
              ])[0] ?? ""
            : "";
    if (id && !ids.includes(id)) ids.push(id);
    if (ids.length >= MAX_FAVORITE_IDS) break;
  }
  return ids;
}

export function migrateFavoritesState(
  persisted: unknown,
  version: number
): StoredFavoritesState {
  if (version > FAVORITES_STORAGE_VERSION) return { ids: [], ownerId: null };
  if (Array.isArray(persisted)) {
    return { ids: sanitizeFavoriteIds(persisted), ownerId: null };
  }
  if (!persisted || typeof persisted !== "object") {
    return { ids: [], ownerId: null };
  }
  const record = persisted as { ids?: unknown; ownerId?: unknown };
  return {
    ids: sanitizeFavoriteIds(record.ids),
    ownerId:
      typeof record.ownerId === "string" && record.ownerId.trim()
        ? record.ownerId.trim()
        : null,
  };
}
