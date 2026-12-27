// Brands phase: pure brand helpers (no DB/React imports, so
// scripts/test-zoma-brands.mjs can load this file directly).
//
// ZOMA sells pieces from several manufacturer brands and mothers
// shop by brand name, so brands are a first-class facet: admin
// assigns each product a brand, the shop filters by it in MongoDB,
// every brand gets /brands/[slug], and the homepage «تسوقي حسب
// البراند» section shows only brands with enough visible pieces to
// never look empty.

/** Homepage section floor: below this a brand stays filter-only. */
export const HOMEPAGE_BRAND_MIN_PRODUCTS = 4;

/** Public brand page path (slug is stored, stable across renames). */
export function brandCanonicalPath(slug: string): string {
  return `/brands/${encodeURIComponent(slug)}`;
}

/**
 * URL slug from a brand name: Latin letters/digits kept, everything
 * else collapses to single dashes. Pure-Arabic names produce "" —
 * the caller then falls back to a generated `brand-…` slug (the
 * admin can still rename the display name freely; the slug is an
 * address, not a label).
 */
export function slugifyBrandName(name: string): string {
  return String(name ?? "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
}

/** Fallback slug for names with no Latin characters. */
export function fallbackBrandSlug(seed: string): string {
  const clean = String(seed ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(-8);
  return clean ? `brand-${clean}` : "brand";
}

/**
 * First free slug: base, base-2, base-3… `taken` is the set of
 * existing slugs (excluding the brand being edited, if any).
 */
export function uniqueBrandSlug(base: string, taken: Set<string>): string {
  const root = base || "brand";
  if (!taken.has(root)) return root;
  for (let n = 2; n < 1000; n += 1) {
    const candidate = `${root}-${n}`;
    if (!taken.has(candidate)) return candidate;
  }
  return `${root}-${Date.now().toString(36)}`;
}

export interface BrandInput {
  name?: unknown;
  description?: unknown;
  logoUrl?: unknown;
  sortOrder?: unknown;
  enabled?: unknown;
}

export interface CleanBrand {
  name: string;
  description: string | null;
  logoUrl: string | null;
  sortOrder: number;
  enabled: boolean;
}

/**
 * Validate/clean admin brand input server-side (never trust the
 * browser). Logo is optional — a brand without a logo renders its
 * name as the tile, never a broken image. A manual logo URL (the
 * hidden advanced fallback) must be an http(s) URL or a stored
 * S3-style path; anything else is dropped to null rather than
 * stored and rendered blindly.
 */
export function cleanBrandInput(
  input: BrandInput
): { ok: true; brand: CleanBrand } | { ok: false; error: string } {
  const name = String(input.name ?? "").trim().replace(/\s+/g, " ");
  if (name.length < 2) {
    return { ok: false, error: "اسم البراند حرفين على الأقل" };
  }
  if (name.length > 60) {
    return { ok: false, error: "اسم البراند طويل زيادة (٦٠ حرف كحد أقصى)" };
  }
  const description =
    String(input.description ?? "").trim().slice(0, 500) || null;
  const rawLogo = String(input.logoUrl ?? "").trim();
  let logoUrl: string | null = null;
  if (rawLogo) {
    if (/^https?:\/\/[^\s]+$/i.test(rawLogo) || /^\/[^\s]+$/.test(rawLogo)) {
      logoUrl = rawLogo.slice(0, 500);
    } else {
      return { ok: false, error: "رابط اللوجو غير صالح" };
    }
  }
  const sortOrderRaw = Math.floor(Number(input.sortOrder));
  const sortOrder = Number.isFinite(sortOrderRaw)
    ? Math.min(999, Math.max(0, sortOrderRaw))
    : 0;
  return {
    ok: true,
    brand: {
      name,
      description,
      logoUrl,
      sortOrder,
      enabled: input.enabled !== false,
    },
  };
}

export interface BrandWithCount {
  id: string;
  name: string;
  slug: string;
  logoUrl?: string | null;
  description?: string | null;
  sortOrder?: number;
  enabled?: boolean;
  /** Visible (non-archived, storefront) products of this brand. */
  productCount: number;
}

/** Admin order first (sortOrder), then biggest catalog, then name. */
export function sortBrands<T extends BrandWithCount>(brands: T[]): T[] {
  return [...brands].sort(
    (a, b) =>
      (a.sortOrder ?? 0) - (b.sortOrder ?? 0) ||
      b.productCount - a.productCount ||
      a.name.localeCompare(b.name, "ar")
  );
}

/**
 * Brands for the shop filter: enabled with at least one visible
 * product (a filter that returns nothing is a dead end).
 */
export function filterableBrands<T extends BrandWithCount>(brands: T[]): T[] {
  return sortBrands(
    brands.filter((b) => b.enabled !== false && b.productCount > 0)
  );
}

/**
 * Brands for the homepage «تسوقي حسب البراند» section: enabled with
 * >= HOMEPAGE_BRAND_MIN_PRODUCTS visible products, so the section
 * never looks empty; the caller hides the whole section when this
 * returns [].
 */
export function homepageBrands<T extends BrandWithCount>(brands: T[]): T[] {
  return sortBrands(
    brands.filter(
      (b) =>
        b.enabled !== false && b.productCount >= HOMEPAGE_BRAND_MIN_PRODUCTS
    )
  );
}
