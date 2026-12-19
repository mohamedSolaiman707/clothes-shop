// ZOMA live search (speed-first, Mo 2026-12-19): one shared contract
// for header/hero suggestions and shop auto-filter. Typing never
// fires a request per keystroke: 300ms debounce, minimum 2 chars,
// stale requests aborted, identical queries served from an in-memory
// cache. No libraries — fetch + AbortController only.
import { normalizeArabic } from "@/lib/smart-search";

export const LIVE_SEARCH_DEBOUNCE_MS = 300;
export const LIVE_SEARCH_MIN_CHARS = 2;
export const LIVE_SEARCH_LIMIT = 8;

export interface LiveSearchItem {
  id: string;
  title: string;
  category: string | null;
  price: number;
  image: string | null;
}

export function liveSearchKey(query: string): string {
  return normalizeArabic(query);
}

export function shouldLiveSearch(query: string): boolean {
  return liveSearchKey(query).length >= LIVE_SEARCH_MIN_CHARS;
}

// Module-level cache: survives component remounts within the session,
// so retyping/backspacing to a previous query costs zero requests.
const cache = new Map<string, LiveSearchItem[]>();
const CACHE_MAX = 50;

export function cachedLiveSearch(query: string): LiveSearchItem[] | null {
  return cache.get(liveSearchKey(query)) ?? null;
}

export function storeLiveSearch(query: string, items: LiveSearchItem[]) {
  const key = liveSearchKey(query);
  if (!key) return;
  if (cache.size >= CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(key, items.slice(0, LIVE_SEARCH_LIMIT));
}

export async function fetchLiveSearch(
  query: string,
  signal: AbortSignal
): Promise<LiveSearchItem[]> {
  const hit = cachedLiveSearch(query);
  if (hit) return hit;
  const res = await fetch(
    `/api/search?q=${encodeURIComponent(query.trim())}`,
    { signal, headers: { accept: "application/json" } }
  );
  if (!res.ok) return [];
  const data = await res.json().catch(() => null);
  const items: LiveSearchItem[] = Array.isArray(data?.items)
    ? data.items.slice(0, LIVE_SEARCH_LIMIT)
    : [];
  storeLiveSearch(query, items);
  return items;
}
