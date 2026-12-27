// ZOMA scale phase: pure catalog query builders + denormalized-field
// math. No DB/React imports, so scripts/test-zoma-scale.mjs can load
// this file directly and simulate 500/2000-product catalogs against
// the exact where/orderBy shapes the server sends to Prisma.
//
// Why denormalized fields on Product (searchText, displayPrice,
// inStock, soldCount, ratingSum/Count/Avg/Score — prisma/schema):
// with 500+ products the storefront must filter/sort/paginate IN
// MongoDB, not download the catalog and slice in memory. Price sort
// needs the card price (min in-stock variant price), rating sort
// needs the Bayesian score, best-sellers need units sold, and Arabic
// search needs normalized text (ة/ه، ي/ى) — none of which Prisma can
// compute across relations at query time. The counters are maintained
// on every write path (lib/catalog-counters-server.ts) and can be
// rebuilt from source rows at any time with
// scripts/backfill-scale-counters.mjs (idempotent, chunked).

import { NOT_ARCHIVED_WHERE } from "@/lib/hardening";
import {
  ADULT_CATEGORY_NAMES,
  agePresetById,
  parseProductGender,
} from "@/lib/kids-theme";
import { normalizeArabic, parseIntent } from "@/lib/smart-search";
import { priceDisplay } from "@/lib/variants";
import { weightedRatingScore } from "@/lib/reviews";

/** Public catalog page size ceiling (shop/category/featured/API). */
export const CATALOG_PAGE_LIMIT = 48;
/** Hard ceiling for any public product list response. */
export const CATALOG_MAX_LIMIT = 48;
/** Search candidate pool: DB-matched rows ranked by smart-search. */
export const SEARCH_CANDIDATE_LIMIT = 240;
/** Exact-title pool merged ahead of the general search pool. */
export const SEARCH_TITLE_POOL_LIMIT = 100;

export interface CatalogParams {
  q?: string;
  /** Brands phase: brand SLUG from the URL (?brand=…). Resolved to
   *  an id server-side before the where is built (unknown/disabled
   *  slug = no matches, never silently unfiltered). */
  brand?: string;
  /** Internal: resolved brand id (set by server-data, not the URL). */
  brandId?: string;
  sort?: string;
  age?: string;
  gender?: string;
  rating?: string;
  price?: string;
  size?: string;
  page?: string;
}

export interface CatalogScope {
  /** Exact category NAME (the /shop/[category] route param). */
  category?: string | null;
  featuredOnly?: boolean;
  /** Brands phase: exact brand id (the /brands/[slug] page). */
  brandId?: string | null;
}

export function clampPage(page: unknown): number {
  const n = Math.floor(Number(page));
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(n, 1000);
}

export function clampLimit(limit: unknown, fallback = CATALOG_PAGE_LIMIT): number {
  const n = Math.floor(Number(limit));
  if (!Number.isFinite(n) || n < 1) return fallback;
  return Math.min(n, CATALOG_MAX_LIMIT);
}

/**
 * Prisma where for a catalog list: archived excluded, adult
 * categories excluded (ZOMA-only), and every facet pushed into the
 * database — category/gender/age/price/rating/size all resolve via
 * the indexes declared on Product/ProductVariant, so a page costs
 * O(page size), not O(catalog).
 */
export function buildCatalogWhere(
  params: CatalogParams,
  scope: CatalogScope = {}
): Record<string, unknown> {
  const and: Record<string, unknown>[] = [NOT_ARCHIVED_WHERE as never];
  // Adult street categories never list in the ZOMA storefront, even
  // though their rows remain (same rule filteredData applied).
  and.push({ category: { notIn: [...ADULT_CATEGORY_NAMES] } });
  if (scope.category) and.push({ category: scope.category });
  if (scope.featuredOnly) and.push({ featured: true });
  // Brands phase: brand facet resolves in MongoDB via the
  // [archivedAt, brandId, createdAt] index — pagination stays exact.
  const brandId = scope.brandId ?? params.brandId;
  if (brandId) and.push({ brandId });

  const gender = parseProductGender(params.gender ?? null);
  if (gender === "girls" || gender === "boys") {
    // That gender plus unisex; unset rows never match (no guessing).
    and.push({ gender: { in: [gender, "unisex"] } });
  } else if (gender === "unisex") {
    and.push({ gender: "unisex" });
  }

  const preset = params.age ? agePresetById(params.age) : null;
  if (preset) {
    // Overlap: product [ageMin, ageMax] intersects the preset range.
    // Products without age data have null bounds and never match.
    and.push({
      ageMinMonths: { lt: preset.maxMonths },
      ageMaxMonths: { gt: preset.minMonths },
    });
  }

  const price = Number(params.price);
  if (Number.isFinite(price) && price > 0) {
    // Card price = displayPrice (maintained). Legacy rows that have
    // not been backfilled yet (displayPrice absent) fall back to the
    // base/final price pair so they never vanish from a price filter.
    and.push({
      OR: [
        { displayPrice: { gt: 0, lte: price } },
        {
          AND: [
            {
              OR: [
                { displayPrice: null },
                { displayPrice: { isSet: false } },
              ],
            },
            {
              OR: [
                { finalPrice: { gt: 0, lte: price } },
                { price: { lte: price } },
              ],
            },
          ],
        },
      ],
    });
  }

  const rating = Number(params.rating);
  if (Number.isFinite(rating) && rating > 0) {
    // «4 نجوم فأعلى»: real average from approved reviews only.
    and.push({ ratingCount: { gte: 1 }, ratingAvg: { gte: rating } });
  }

  const size = (params.size ?? "").trim().slice(0, 40);
  if (size) {
    // Variant products: an in-stock variant of that size. Legacy
    // products (no variants): the declared productSizes link.
    and.push({
      OR: [
        {
          variants: {
            some: { stock: { gt: 0 }, size: { name: size } },
          },
        },
        {
          AND: [
            { variants: { none: {} } },
            { productSizes: { some: { name: size } } },
          ],
        },
      ],
    });
  }

  return { AND: and };
}

/**
 * Order for a catalog list. Sold-out pieces sink below buyable ones
 * in the default and best-selling orders (the old in-memory
 * partitionSoldOutLast); explicit price/latest/top-rated sorts keep
 * their pure order, exactly as filteredData behaved.
 */
export function buildCatalogOrderBy(
  sort: string | undefined
): Record<string, string>[] {
  switch (sort) {
    case "price-low-to-high":
      return [{ displayPrice: "asc" }, { createdAt: "desc" }];
    case "price-high-to-low":
      return [{ displayPrice: "desc" }, { createdAt: "desc" }];
    case "latest-arrivals":
      return [{ createdAt: "desc" }];
    case "top-rated":
      return [
        { ratingScore: "desc" },
        { ratingCount: "desc" },
        { ratingAvg: "desc" },
        { createdAt: "desc" },
      ];
    case "best-selling":
      return [
        { inStock: "desc" },
        { soldCount: "desc" },
        { createdAt: "desc" },
      ];
    default:
      return [{ inStock: "desc" }, { createdAt: "desc" }];
  }
}

/** Skip/take for one catalog page (page clamped, limit capped). */
export function catalogPagination(
  page: unknown,
  limit: unknown = CATALOG_PAGE_LIMIT
): { page: number; limit: number; skip: number; take: number } {
  const current = clampPage(page);
  const size = clampLimit(limit);
  return { page: current, limit: size, skip: (current - 1) * size, take: size };
}

// ---------------------------------------------------------------------
// Search: DB candidate retrieval (the 500-cap fix)
// ---------------------------------------------------------------------

/**
 * Normalized match terms for a shopper query: every synonym of every
 * understood concept («بجامه» → بيجامة/بجامة/…) plus the free terms.
 * These are matched against Product.searchText (stored normalized),
 * so the database searches the WHOLE catalog — product #501, #2000,
 * any position — and returns only bounded candidates for ranking.
 */
export function searchMatchTerms(query: string): string[] {
  const intent = parseIntent(query);
  const terms = new Set<string>();
  for (const concept of intent.concepts) {
    for (const term of concept.matchTerms) {
      if (term.length >= 2) terms.add(term);
    }
  }
  for (const term of intent.freeTerms) {
    if (term.length >= 2) terms.add(term);
  }
  // A query of pure stopwords/short tokens still searches literally.
  if (terms.size === 0) {
    for (const token of normalizeArabic(query).split(" ")) {
      if (token.length >= 2) terms.add(token);
    }
  }
  return Array.from(terms).slice(0, 40);
}

/** ة/ه and ي/ى spelling variants for legacy (un-backfilled) titles. */
export function legacyTitleVariants(term: string): string[] {
  const variants = new Set<string>([term]);
  if (term.includes("ه")) variants.add(term.replace(/ه/g, "ة"));
  if (term.includes("ي")) variants.add(term.replace(/ي/g, "ى"));
  if (term.includes("ا")) {
    variants.add(term.replace(/ا/g, "أ"));
    variants.add(term.replace(/ا/g, "إ"));
  }
  return Array.from(variants).slice(0, 4);
}

/**
 * Candidate where for search: the catalog facets AND (any match term
 * inside the normalized searchText, OR — for rows not backfilled
 * yet — a title/category/description containing a spelling variant).
 */
export function buildSearchWhere(
  query: string,
  params: CatalogParams = {},
  scope: CatalogScope = {}
): Record<string, unknown> {
  const terms = searchMatchTerms(query);
  const base = buildCatalogWhere(params, scope);
  if (terms.length === 0) return base;
  const or: Record<string, unknown>[] = terms.map((term) => ({
    searchText: { contains: term },
  }));
  for (const term of terms.slice(0, 12)) {
    for (const variant of legacyTitleVariants(term)) {
      or.push({ title: { contains: variant, mode: "insensitive" } });
    }
  }
  return { AND: [base, { OR: or }] };
}

/** Exact-title pool where: title contains a match term (any variant). */
export function buildTitleSearchWhere(
  query: string,
  params: CatalogParams = {},
  scope: CatalogScope = {}
): Record<string, unknown> {
  const terms = searchMatchTerms(query);
  const base = buildCatalogWhere(params, scope);
  if (terms.length === 0) return base;
  const or: Record<string, unknown>[] = [];
  for (const term of terms.slice(0, 12)) {
    for (const variant of legacyTitleVariants(term)) {
      or.push({ title: { contains: variant, mode: "insensitive" } });
    }
  }
  return { AND: [base, { OR: or }] };
}

// ---------------------------------------------------------------------
// Denormalized field math (single source for writers + backfill)
// ---------------------------------------------------------------------

export interface ScaleProductLike {
  title: string;
  category?: string | null;
  /** Brands phase: brand name, so searching the brand finds its pieces. */
  brandName?: string | null;
  description?: string | null;
  price: number;
  finalPrice?: number | null;
  colors?: string[] | null;
  gender?: string | null;
  importCode?: string | null;
}

export interface ScaleVariantLike {
  color: string;
  price?: number | null;
  stock: number;
}

/** Normalized searchable text stored on the product row. */
export function buildSearchText(
  product: ScaleProductLike,
  variants: ScaleVariantLike[] = []
): string {
  return normalizeArabic(
    [
      product.title,
      product.category ?? "",
      product.brandName ?? "",
      product.description ?? "",
      ...(product.colors ?? []),
      ...variants.map((v) => v.color),
      product.gender ?? "",
      product.importCode ?? "",
    ].join(" ")
  ).slice(0, 2000);
}

/** Card price: min effective variant price (in-stock pool first). */
export function computeDisplayPrice(
  product: ScaleProductLike,
  variants: ScaleVariantLike[] = []
): number {
  return priceDisplay({
    ...product,
    variants: variants.map((v) => ({ ...v, sizeId: "" })),
  }).price;
}

/** Buyable right now: legacy products (no variants) always are. */
export function computeInStock(variants: ScaleVariantLike[] = []): boolean {
  if (variants.length === 0) return true;
  return variants.some((v) => (v.stock ?? 0) > 0);
}

/** Rating aggregates from the approved sum/count pair. */
export function ratingAggregates(
  sum: number,
  count: number
): { ratingSum: number; ratingCount: number; ratingAvg: number; ratingScore: number } {
  const safeSum = Math.max(0, Math.round(sum) || 0);
  const safeCount = Math.max(0, Math.round(count) || 0);
  return {
    ratingSum: safeSum,
    ratingCount: safeCount,
    ratingAvg: safeCount > 0 ? safeSum / safeCount : 0,
    ratingScore: weightedRatingScore(safeSum, safeCount),
  };
}

/** The full denormalized patch for one product row. */
export function scaleFieldsFor(
  product: ScaleProductLike,
  variants: ScaleVariantLike[] = []
): { searchText: string; displayPrice: number; inStock: boolean } {
  return {
    searchText: buildSearchText(product, variants),
    displayPrice: computeDisplayPrice(product, variants),
    inStock: computeInStock(variants),
  };
}

// ---------------------------------------------------------------------
// Import chunking (resumable batches)
// ---------------------------------------------------------------------

/** Products processed per import request (one Vercel invocation). */
export const IMPORT_CHUNK_SIZE = 20;
/** Server ceiling: a client may never ask for a bigger chunk. */
export const IMPORT_MAX_CHUNK = 50;

export interface ImportChunkPlan {
  offset: number;
  limit: number;
  /** Products processed including this chunk. */
  processed: number;
  /** Offset of the next chunk, or null when the import is done. */
  nextOffset: number | null;
  done: boolean;
  total: number;
}

/**
 * Chunk plan for a resumable import. The client loops commit with
 * offset=nextOffset until done; a failed chunk resumes from the last
 * confirmed offset, and re-running a chunk is safe because the
 * importCode update key makes every product idempotent.
 */
export function importChunkPlan(
  total: number,
  offset: unknown,
  limit: unknown = IMPORT_CHUNK_SIZE
): ImportChunkPlan {
  const safeTotal = Math.max(0, Math.floor(total) || 0);
  const safeOffset = Math.min(
    safeTotal,
    Math.max(0, Math.floor(Number(offset)) || 0)
  );
  const requested = Math.floor(Number(limit));
  const safeLimit =
    Number.isFinite(requested) && requested > 0
      ? Math.min(requested, IMPORT_MAX_CHUNK)
      : IMPORT_CHUNK_SIZE;
  const processed = Math.min(safeTotal, safeOffset + safeLimit);
  const done = processed >= safeTotal;
  return {
    offset: safeOffset,
    limit: safeLimit,
    processed,
    nextOffset: done ? null : processed,
    done,
    total: safeTotal,
  };
}
