// Smart package 2: on-device taste profile («على ذوقك»).
//
// Pure, dependency-free logic (unit-tested in
// scripts/test-smart-home-search.mjs). The profile lives ONLY in the
// shopper's browser (localStorage via hooks/use-taste-profile) — no
// account needed, nothing sent to the server, one-tap clear. Signals
// are weighted (purchase > cart > wishlist > view), decay over time,
// and capped so the profile stays small and recent taste wins.

export interface TasteProduct {
  id: string;
  title?: string;
  category?: string | null;
  colors?: string[] | null;
  variants?: {
    color: string;
    stock: number;
    size?: { name: string } | null;
  }[] | null;
  productSizes?: { name?: string | null }[] | null;
}

export type TasteSignalKind = "view" | "wishlist" | "cart" | "purchase";

export interface TasteProfile {
  categories: Record<string, number>;
  colors: Record<string, number>;
  sizes: Record<string, number>;
  viewedIds: string[];
  purchasedIds: string[];
  viewCount: number;
  updatedAt: number;
}

export const TASTE_SIGNAL_WEIGHT: Record<TasteSignalKind, number> = {
  view: 1,
  wishlist: 3,
  cart: 4,
  purchase: 8,
};

const HALF_LIFE_MS = 14 * 24 * 60 * 60 * 1000; // taste halves every 2 weeks
const MAX_KEYS = 24;
const MAX_IDS = 60;

export function emptyTasteProfile(now = Date.now()): TasteProfile {
  return {
    categories: {},
    colors: {},
    sizes: {},
    viewedIds: [],
    purchasedIds: [],
    viewCount: 0,
    updatedAt: now,
  };
}

function decayMap(
  map: Record<string, number>,
  factor: number
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(map)) {
    const decayed = value * factor;
    if (decayed >= 0.05) out[key] = decayed;
  }
  return out;
}

function capMap(map: Record<string, number>): Record<string, number> {
  const entries = Object.entries(map).sort((a, b) => b[1] - a[1]);
  return Object.fromEntries(entries.slice(0, MAX_KEYS));
}

function bump(
  map: Record<string, number>,
  key: string | null | undefined,
  weight: number
) {
  const clean = (key ?? "").trim();
  if (!clean) return;
  map[clean] = (map[clean] ?? 0) + weight;
}

/**
 * Record one signal. `size`/`color` are the shopper's chosen variant
 * when known (cart/purchase); views learn category + offered colors.
 */
export function recordTasteSignal(
  profile: TasteProfile,
  product: TasteProduct,
  kind: TasteSignalKind,
  options: { size?: string | null; color?: string | null; now?: number } = {}
): TasteProfile {
  const now = options.now ?? Date.now();
  const elapsed = Math.max(0, now - (profile.updatedAt || now));
  const factor = Math.pow(0.5, elapsed / HALF_LIFE_MS);
  const next: TasteProfile = {
    categories: decayMap(profile.categories, factor),
    colors: decayMap(profile.colors, factor),
    sizes: decayMap(profile.sizes, factor),
    viewedIds: [...profile.viewedIds],
    purchasedIds: [...profile.purchasedIds],
    viewCount: profile.viewCount,
    updatedAt: now,
  };

  const weight = TASTE_SIGNAL_WEIGHT[kind];
  bump(next.categories, product.category, weight);

  if (options.color) {
    bump(next.colors, options.color, weight);
  } else if (kind === "view" || kind === "wishlist") {
    // A view teaches a little about every offered color, split so a
    // 6-color product does not outweigh a chosen color.
    const offered = (product.colors ?? []).filter(Boolean);
    for (const color of offered) bump(next.colors, color, weight / Math.max(1, offered.length));
  }
  if (options.size) bump(next.sizes, options.size, weight);

  if (kind === "view") {
    next.viewCount += 1;
    if (!next.viewedIds.includes(product.id)) {
      next.viewedIds = [product.id, ...next.viewedIds].slice(0, MAX_IDS);
    }
  }
  if (kind === "purchase" && !next.purchasedIds.includes(product.id)) {
    next.purchasedIds = [product.id, ...next.purchasedIds].slice(0, MAX_IDS);
  }

  next.categories = capMap(next.categories);
  next.colors = capMap(next.colors);
  next.sizes = capMap(next.sizes);
  return next;
}

/** Enough real signal to personalize honestly (not cold start). */
export function hasEnoughTasteSignal(profile: TasteProfile | null): boolean {
  if (!profile) return false;
  return (
    profile.viewCount >= 3 ||
    profile.purchasedIds.length >= 1 ||
    Object.values(profile.categories).some((v) => v >= 4)
  );
}

export function topTasteKey(map: Record<string, number>): string | null {
  const entries = Object.entries(map).sort((a, b) => b[1] - a[1]);
  return entries.length > 0 ? entries[0][0] : null;
}

function productHasStock(product: TasteProduct): boolean {
  const variants = product.variants ?? [];
  if (variants.length === 0) return true; // legacy product, no stock data
  return variants.some((v) => v.stock > 0);
}

function availableInSize(product: TasteProduct, size: string): boolean {
  const variants = product.variants ?? [];
  if (variants.length > 0) {
    return variants.some((v) => v.size?.name === size && v.stock > 0);
  }
  return (product.productSizes ?? []).some((ps) => ps.name === size);
}

export interface TasteRankOptions {
  /** Fit-engine recommended size, wins over learned size when given. */
  fitSize?: string | null;
  limit?: number;
}

/**
 * Rank in-stock products for «على ذوقك»: category affinity first,
 * then color, with her size availability boosted to the front.
 * Already-purchased products are excluded; results are diversified
 * (max 3 per category) so the section never looks like one rack.
 */
export function rankForTaste<T extends TasteProduct>(
  products: T[],
  profile: TasteProfile,
  options: TasteRankOptions = {}
): T[] {
  const limit = options.limit ?? 8;
  const herSize = options.fitSize || topTasteKey(profile.sizes);
  const purchased = new Set(profile.purchasedIds);

  const scored = products
    .filter((p) => !purchased.has(p.id) && productHasStock(p))
    .map((product) => {
      let score = 0;
      score += (profile.categories[product.category ?? ""] ?? 0) * 10;
      for (const color of product.colors ?? []) {
        score += (profile.colors[color] ?? 0) * 4;
      }
      if (herSize && availableInSize(product, herSize)) score += 25;
      if (profile.viewedIds.includes(product.id)) score += 2;
      return { product, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  const perCategory = new Map<string, number>();
  const out: T[] = [];
  for (const { product } of scored) {
    const category = product.category ?? "";
    const count = perCategory.get(category) ?? 0;
    if (count >= 3 && out.length >= 4) continue;
    perCategory.set(category, count + 1);
    out.push(product);
    if (out.length >= limit) break;
  }
  return out;
}
