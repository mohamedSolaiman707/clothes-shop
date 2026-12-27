import { cache } from "react";
import { NOT_ARCHIVED_WHERE } from "@/lib/hardening";
import { toCardProducts } from "@/lib/card-product";
import { unstable_cache } from "next/cache";

import {
  CATALOG_CACHE_TAG,
  SITEMAP_CACHE_TAG,
  productCacheTag,
} from "@/lib/revalidate-catalog";

import { db } from "@/lib/db";
import {
  buildCatalogOrderBy,
  buildCatalogWhere,
  buildSearchWhere,
  buildTitleSearchWhere,
  catalogPagination,
  SEARCH_CANDIDATE_LIMIT,
  SEARCH_TITLE_POOL_LIMIT,
  type CatalogParams,
  type CatalogScope,
} from "@/lib/catalog-query";
import { smartSearch } from "@/lib/smart-search";
import { normalizeHeroSlides, type HeroSlide } from "@/lib/hero-carousel";
import { detectGenderSearchTerm } from "@/lib/kids-theme";
import { FREE_SHIPPING_THRESHOLD_KEY } from "@/lib/governorates";
import { getShippingConfigServer } from "@/lib/shipping-server";
import {
  cleanSizeGuide,
  selectCompleteLookFallback,
} from "@/lib/creative-display";
import {
  lookAgeGenderCompatible,
  selectAutoLook,
  selectCartSuggestion,
} from "@/lib/complete-look";
import {
  agePresetById,
  isAdultCategoryName,
  isAdultCategoryProduct,
} from "@/lib/kids-theme";
import {
  getBrandCalibrationServer,
  getProductFitBiasServer,
} from "@/lib/fit-calibration-server";
import type { BrandCalibrationEntry, FitBias } from "@/lib/fit-engine";
import type {
  BillboardRecord,
  Brand,
  Category,
  CompleteLook,
  Product,
  SizeGuide,
} from "@/types";

// SEO + speed phase: server-side data layer for storefront pages.
//
// Before this phase, server components fetched the store's OWN API
// over HTTP (lib/apiCalls → NEXT_PUBLIC_API_URL/api/...). That cost
// a full network round-trip per section, rendered blank/skeleton
// states while waiting, and printed ECONNREFUSED noise during local
// builds (the build tried to call localhost:3000 before any server
// existed). These helpers run the exact same Prisma queries the API
// routes run and return the exact same JSON shapes, so rendered
// output, ordering, stock and discount behaviour are unchanged —
// only the transport disappears.
//
// API routes are untouched: client components and the admin still
// use them.
//
// ZOMA scale phase: NO read in this file loads the whole catalog.
// Shop/category/featured paginate in MongoDB (lib/catalog-query
// builders + Product indexes), the homepage reads bounded rails,
// search retrieves bounded DB candidates by normalized searchText
// (product #501+ is findable), and rating/sales come from maintained
// counters on the product row — no 5000-row order scan, no grouped
// review query per list. Catalog DATA reads are cached with
// unstable_cache under the "catalog" tag (product cores under their
// own product:<id> tag, sitemap under "sitemap") with longer TTLs;
// every mutation invalidates precisely (revalidateProduct /
// revalidateCatalog), so TTL is only the safety net. Cart, checkout
// and auth stay fully dynamic — price/stock are re-read from the DB
// before money moves.
// React cache() dedupes repeated reads inside one request (shop
// page + sidebar, category metadata + page, layout threshold).
//
// NEVER import this file from a client component: it pulls Prisma
// (and DATABASE_URL) into the bundle graph. Client-side fetching
// stays in lib/apiCalls.ts with relative URLs.

/**
 * Mirror the API's JSON exactly (Dates → ISO strings, undefined
 * dropped) so server-rendered props are byte-identical to what the
 * old axios responses produced, and safe to pass into client
 * components across the RSC boundary.
 *
 * This is the one deliberate type boundary in this file: Prisma row
 * types (Date objects, extra columns) go in, the declared API shape
 * (types.ts — ISO date strings, price as number) comes out. The
 * target type is stated explicitly at each call site instead of
 * casting afterwards, because a post-hoc `as Product[]` on the
 * Prisma-typed value is (correctly) rejected by the real Prisma
 * client types: Date is not string, and extra/missing relation
 * fields don't overlap. Runtime truth was verified field-by-field
 * against types.ts in the SEO type-fix phase (price Float → number,
 * discount/finalPrice Float? → number | null, dates → ISO strings).
 */
function serialize<U>(value: unknown): U {
  return JSON.parse(JSON.stringify(value)) as U;
}

/**
 * ZOMA scale: rating summary + sold quantity ride on the product row
 * as maintained counters (ratingAvg/ratingCount/ratingScore/
 * soldCount — lib/catalog-counters-server.ts), so attaching them is
 * a pure map over the page being rendered. No grouped review query,
 * no order-item scan, however large the catalog or order history.
 * Products without approved reviews keep ratingSummary absent —
 * cards show no stars (never fabricated).
 */
function attachListExtras(products: Product[]): Product[] {
  return products.map((product) => {
    const count = product.ratingCount ?? 0;
    const sold = product.soldCount ?? 0;
    if (count <= 0 && sold <= 0) return product;
    return {
      ...product,
      ...(count > 0
        ? {
            ratingSummary: {
              average: product.ratingAvg ?? 0,
              count,
              score: product.ratingScore ?? 0,
            },
          }
        : {}),
      ...(sold > 0 ? { soldQuantity: sold } : {}),
    };
  });
}

function attachRatingSummaries(products: Product[]): Product[] {
  return attachListExtras(products);
}

// Perf phase 2: narrow list select. Description stays server-side for
// smart-search ranking; toCardProduct strips it before HTML/RSC.
// Heavy creative/fit/SEO fields never leave the DB for list pages.
const productListSelect = {
  id: true, title: true, description: true, imageURLs: true,
  category: true, categoryId: true, price: true, finalPrice: true,
  // Brands phase: card brand line + brand-page link.
  brandId: true,
  brand: { select: { id: true, name: true, slug: true } },
  discount: true, featured: true, colors: true, createdAt: true,
  ageMinMonths: true, ageMaxMonths: true, gender: true,
  // ZOMA scale counters (rating/sales/price/stock without extra queries).
  displayPrice: true, inStock: true, soldCount: true,
  ratingSum: true, ratingCount: true, ratingAvg: true, ratingScore: true,
  variants: { select: { color: true, sizeId: true, price: true, stock: true, size: { select: { name: true } } } },
  productSizes: { select: { name: true } },
} as const;

export interface CatalogPageResult {
  products: Product[];
  total: number;
  pages: number;
  page: number;
  /** Smart-search intent extras (search queries only). */
  concepts: { id: string; label: string }[];
  correction: { from: string; to: string } | null;
  relaxed: boolean;
  detectedGender: string | null;
  detectedRest: string;
}

/** Explicit-sort comparator over bounded search candidates. */
function sortCandidates(products: Product[], sort: string): Product[] {
  const price = (p: Product) => p.displayPrice ?? p.price ?? 0;
  const sorted = [...products];
  switch (sort) {
    case "price-low-to-high":
      sorted.sort((a, b) => price(a) - price(b));
      break;
    case "price-high-to-low":
      sorted.sort((a, b) => price(b) - price(a));
      break;
    case "latest-arrivals":
      sorted.sort(
        (a, b) =>
          new Date(b.createdAt ?? 0).getTime() -
          new Date(a.createdAt ?? 0).getTime()
      );
      break;
    case "top-rated":
      sorted.sort(
        (a, b) =>
          (b.ratingScore ?? 0) - (a.ratingScore ?? 0) ||
          (b.ratingCount ?? 0) - (a.ratingCount ?? 0)
      );
      break;
    case "best-selling":
      sorted.sort((a, b) => (b.soldCount ?? 0) - (a.soldCount ?? 0));
      break;
  }
  return sorted;
}

/**
 * One catalog page (shop / category / featured), filtered, sorted and
 * paginated IN MongoDB — the query returns at most 48 rows plus a
 * count, whether the catalog holds 50 or 5000 products.
 *
 * Search (?q=) retrieves bounded candidates from the database by
 * normalized searchText (exact-title pool merged first, so a precise
 * title match is never crowded out), then the existing smart-search
 * engine ranks only those candidates. The whole collection is
 * searched — the old newest-500 cap that hid older products is gone.
 * A بناتي/ولادي word in a kids query becomes the gender facet, as
 * before, and the rest still searches as text.
 */
export async function getCatalogPageServer(
  params: CatalogParams,
  scope: CatalogScope = {}
): Promise<CatalogPageResult> {
  const { page, limit, skip, take } = catalogPagination(params.page);
  const rawQuery = (params.q ?? "").trim();
  const detected = rawQuery ? detectGenderSearchTerm(rawQuery) : null;
  const effectiveParams: CatalogParams = { ...params };
  // Brands phase: ?brand=<slug> resolves to the brand id here (one
  // indexed lookup). Unknown or disabled slug = a sentinel id that
  // matches nothing — the shopper asked for a brand we do not show,
  // so an honest empty result beats silently listing everything.
  if (effectiveParams.brand && !scope.brandId) {
    const brand = await (db as never as {
      brand: { findUnique: (a: unknown) => Promise<{ id: string; enabled: boolean } | null> };
    }).brand
      .findUnique({
        where: { slug: effectiveParams.brand },
        select: { id: true, enabled: true },
      })
      .catch(() => null);
    effectiveParams.brandId = brand?.enabled ? brand.id : "__no_such_brand__";
  }
  let searchQuery = rawQuery;
  if (detected?.gender) {
    if (!effectiveParams.gender) effectiveParams.gender = detected.gender;
    searchQuery = detected.rest.trim();
  }

  if (!searchQuery) {
    const where = buildCatalogWhere(effectiveParams, scope);
    const [total, rows] = await Promise.all([
      db.product.count({ where: where as never }),
      db.product.findMany({
        where: where as never,
        orderBy: buildCatalogOrderBy(effectiveParams.sort) as never,
        skip,
        take,
        select: productListSelect as never,
      }),
    ]);
    return {
      products: attachListExtras(serialize<Product[]>(rows)),
      total,
      pages: Math.max(1, Math.ceil(total / limit)),
      page,
      concepts: [],
      correction: null,
      relaxed: false,
      detectedGender: detected?.gender ?? null,
      detectedRest: detected?.rest ?? "",
    };
  }

  const candidateOrder = [
    { inStock: "desc" },
    { soldCount: "desc" },
    { createdAt: "desc" },
  ];
  const [titlePool, generalPool] = await Promise.all([
    db.product.findMany({
      where: buildTitleSearchWhere(searchQuery, effectiveParams, scope) as never,
      orderBy: candidateOrder as never,
      take: SEARCH_TITLE_POOL_LIMIT,
      select: productListSelect as never,
    }),
    db.product.findMany({
      where: buildSearchWhere(searchQuery, effectiveParams, scope) as never,
      orderBy: candidateOrder as never,
      take: SEARCH_CANDIDATE_LIMIT,
      select: productListSelect as never,
    }),
  ]);
  const byId = new Map<string, Product>();
  for (const row of serialize<Product[]>([...titlePool, ...generalPool])) {
    if (!byId.has(row.id)) byId.set(row.id, row);
  }
  const candidates = attachListExtras(Array.from(byId.values()));
  const smart = smartSearch(candidates, searchQuery);
  // An explicit sort re-orders the matched set; relevance order is
  // the default. Sold-out pieces sink last either way (smartSearch
  // already partitions; the explicit sort keeps that partition).
  let ranked = smart.results;
  if (effectiveParams.sort) {
    const inStock = ranked.filter((p) => p.inStock !== false);
    const soldOut = ranked.filter((p) => p.inStock === false);
    ranked = [
      ...sortCandidates(inStock, effectiveParams.sort),
      ...sortCandidates(soldOut, effectiveParams.sort),
    ];
  }
  const total = ranked.length;
  const pages = Math.max(1, Math.ceil(total / limit));
  const current = Math.min(page, pages);
  return {
    products: ranked.slice((current - 1) * limit, current * limit),
    total,
    pages,
    page: current,
    concepts: smart.intent.concepts.map((c) => ({ id: c.id, label: c.label })),
    correction: smart.intent.correction,
    relaxed: smart.relaxed,
    detectedGender: detected?.gender ?? null,
    detectedRest: detected?.rest ?? "",
  };
}

/** Bounded rail query: visible products, in-stock first, capped. */
async function railProducts(
  extraWhere: Record<string, unknown>,
  orderBy: Record<string, string>[],
  take: number
): Promise<Product[]> {
  const rows = await db.product.findMany({
    where: { AND: [buildCatalogWhere({}), extraWhere] } as never,
    orderBy: orderBy as never,
    take,
    select: productListSelect as never,
  });
  return attachListExtras(serialize<Product[]>(rows));
}

export interface HomeProducts {
  newArrivals: Product[];
  featured: Product[];
  bestSellers: Product[];
  newborn: Product[];
  topRated: Product[];
  forYou: Product[];
  /** Real maximum discount percent in the catalog (0 = none). */
  maxDiscountPercent: number;
}

async function getHomeProductsUncached(): Promise<HomeProducts> {
  const newbornPreset = agePresetById("newborn");
  const [
    newArrivals,
    featured,
    bestSellers,
    newborn,
    topRated,
    forYou,
    discountRow,
  ] = await Promise.all([
    railProducts({}, [{ inStock: "desc" }, { createdAt: "desc" }], 8),
    railProducts(
      { featured: true },
      [{ inStock: "desc" }, { createdAt: "desc" }],
      8
    ),
    // Real units sold from the maintained counter; zero-sale pieces
    // never enter the rail, so the homepage label stays honest.
    railProducts(
      { soldCount: { gt: 0 } },
      [{ inStock: "desc" }, { soldCount: "desc" }, { createdAt: "desc" }],
      8
    ),
    newbornPreset
      ? railProducts(
          {
            ageMinMonths: { lt: newbornPreset.maxMonths },
            ageMaxMonths: { gt: newbornPreset.minMonths },
          },
          [{ inStock: "desc" }, { createdAt: "desc" }],
          8
        )
      : Promise.resolve([] as Product[]),
    railProducts(
      { ratingCount: { gte: 1 } },
      [
        { inStock: "desc" },
        { ratingScore: "desc" },
        { ratingCount: "desc" },
      ],
      10
    ),
    railProducts({}, [{ inStock: "desc" }, { soldCount: "desc" }], 24),
    db.product.findFirst({
      where: buildCatalogWhere({}) as never,
      orderBy: { discount: "desc" } as never,
      select: { price: true, finalPrice: true, discount: true } as never,
    }),
  ]);
  const row = discountRow as {
    price: number;
    finalPrice: number | null;
    discount: number | null;
  } | null;
  let maxDiscountPercent = 0;
  if (row) {
    // Same floored rule as lib/hardening maxCatalogDiscountPercent,
    // applied to the single highest-discount row.
    if (
      row.finalPrice &&
      row.finalPrice > 0 &&
      row.price > 0 &&
      row.finalPrice < row.price
    ) {
      maxDiscountPercent = Math.floor(
        ((row.price - row.finalPrice) / row.price) * 100
      );
    } else if (row.discount) {
      maxDiscountPercent = Math.floor(row.discount);
    }
    if (maxDiscountPercent > 100) maxDiscountPercent = 0;
  }
  return {
    newArrivals,
    featured,
    bestSellers,
    newborn,
    topRated,
    forYou,
    maxDiscountPercent,
  };
}
const getHomeProductsCached = unstable_cache(
  getHomeProductsUncached,
  ["catalog-home-rails"],
  { revalidate: 300, tags: [CATALOG_CACHE_TAG] }
);
export const getHomeProductsServer = cache(
  async (): Promise<HomeProducts> => getHomeProductsCached()
);

export interface CatalogFacets {
  /** Size names buyable somewhere in the visible catalog. */
  sizes: string[];
  priceBounds: { min: number; max: number } | null;
  priceBoundsByCategory: Record<string, { min: number; max: number } | null>;
}

async function getCatalogFacetsUncached(): Promise<CatalogFacets> {
  const visibleWhere = buildCatalogWhere({});
  const [variantSizes, legacySizes, priceGroups] = await Promise.all([
    // One row per size that has an in-stock variant (grouped in DB).
    (
      db.productVariant.groupBy as unknown as (args: unknown) => Promise<
        { sizeId: string }[]
      >
    )({
      by: ["sizeId"],
      where: { stock: { gt: 0 }, product: visibleWhere },
    }).catch(() => [] as { sizeId: string }[]),
    // Legacy products (no variants) contribute their declared sizes.
    (
      db.productSize.groupBy as unknown as (args: unknown) => Promise<
        { sizeId: string }[]
      >
    )({
      by: ["sizeId"],
      where: { product: { AND: [visibleWhere, { variants: { none: {} } }] } },
    }).catch(() => [] as { sizeId: string }[]),
    // Price bounds per category from the maintained displayPrice.
    (
      db.product.groupBy as unknown as (args: unknown) => Promise<
        {
          category: string;
          _min: { displayPrice: number | null };
          _max: { displayPrice: number | null };
        }[]
      >
    )({
      by: ["category"],
      where: { AND: [visibleWhere, { displayPrice: { gt: 0 } }] },
      _min: { displayPrice: true },
      _max: { displayPrice: true },
    }).catch(
      () =>
        [] as {
          category: string;
          _min: { displayPrice: number | null };
          _max: { displayPrice: number | null };
        }[]
    ),
  ]);
  const sizeIds = Array.from(
    new Set([...variantSizes, ...legacySizes].map((row) => row.sizeId))
  );
  const sizeRows = sizeIds.length
    ? await db.size.findMany({
        where: { id: { in: sizeIds } },
        select: { name: true },
      })
    : [];
  const priceBoundsByCategory: CatalogFacets["priceBoundsByCategory"] = {};
  let overallMin = Infinity;
  let overallMax = 0;
  for (const group of priceGroups) {
    const min = group._min.displayPrice;
    const max = group._max.displayPrice;
    if (min == null || max == null || max <= 0) continue;
    priceBoundsByCategory[group.category] = {
      min: Math.floor(min),
      max: Math.ceil(max),
    };
    overallMin = Math.min(overallMin, min);
    overallMax = Math.max(overallMax, max);
  }
  return {
    sizes: (sizeRows as { name: string }[]).map((row) => row.name),
    priceBounds:
      overallMax > 0
        ? { min: Math.floor(overallMin), max: Math.ceil(overallMax) }
        : null,
    priceBoundsByCategory,
  };
}
const getCatalogFacetsCached = unstable_cache(
  getCatalogFacetsUncached,
  ["catalog-facets"],
  { revalidate: 3600, tags: [CATALOG_CACHE_TAG] }
);
export const getCatalogFacetsServer = cache(
  async (): Promise<CatalogFacets> => getCatalogFacetsCached()
);

/**
 * Products by id for the favorites page/API: bounded (100 ids),
 * visible only, card select — never the whole catalog.
 */
export async function getProductsByIdsServer(
  ids: string[]
): Promise<Product[]> {
  const clean = Array.from(
    new Set(ids.filter((id) => typeof id === "string" && id))
  ).slice(0, 100);
  if (clean.length === 0) return [];
  const rows = await db.product.findMany({
    where: { AND: [{ id: { in: clean } }, buildCatalogWhere({})] } as never,
    select: productListSelect as never,
  });
  const byId = new Map(
    attachListExtras(serialize<Product[]>(rows)).map((p) => [p.id, p])
  );
  return clean
    .map((id) => byId.get(id))
    .filter((p): p is Product => Boolean(p));
}

/**
 * Creative-display phase: resolve the display extras for one product —
 * «كمّل اللوك» products and the category size guide.
 *
 * Complete look: the owner's picked ids, in picked order, with deleted
 * products (and self, defensively) dropped. When nothing usable was
 * picked, fall back to same-category suggestions (in-stock first) with
 * isFallback=true so the storefront labels them honestly instead of as
 * a curated look. Size guide: the product's category guide (by
 * categoryId, falling back to the category name for legacy rows whose
 * categoryId went stale), cleaned on read; null when unset/invalid.
 */
export async function getProductDisplayExtrasServer(product: {
  id: string;
  title?: string;
  category: string;
  categoryId?: string | null;
  completeLookIds?: string[] | null;
  ageMinMonths?: number | null;
  ageMaxMonths?: number | null;
  gender?: string | null;
}): Promise<{
  completeLook: CompleteLook;
  sizeGuide: SizeGuide | null;
  fitCalibration: BrandCalibrationEntry[];
  fitBias: FitBias;
}> {
  const pickedIds = (product.completeLookIds ?? []).filter(
    (id) => typeof id === "string" && id && id !== product.id
  );

  // Fast-nav phase: everything that does not depend on the look
  // resolution starts NOW, in parallel with it — category (size
  // guide), brand fit calibration and the learned fit bias used to
  // run as extra sequential rounds after the look was resolved.
  const fitCalibrationPromise = getBrandCalibrationServer();
  const fitBiasPromise = getProductFitBiasServer(product.id);
  const [picked, categoryById] = await Promise.all([
    pickedIds.length > 0
      ? db.product.findMany({
          where: { id: { in: pickedIds }, AND: [NOT_ARCHIVED_WHERE] } as never,
          select: productListSelect as never,
        })
      : Promise.resolve([]),
    product.categoryId
      ? db.category.findUnique({
          where: { id: product.categoryId },
          select: { sizeGuide: true },
        })
      : Promise.resolve(null),
  ]);

  const pickedById = new Map<string, Product>(
    serialize<Product[]>(picked).map((p) => [p.id, p])
  );
  const pickedProducts = pickedIds
    .map((id) => pickedById.get(id))
    .filter((p): p is Product => Boolean(p))
    // ZOMA-ready: even manual picks must be age/gender compatible
    // with the hero and never an adult-category piece.
    .filter(
      (p) =>
        !isAdultCategoryProduct(p) &&
        lookAgeGenderCompatible(
          { ...product, title: product.title ?? "" },
          p
        )
    );

  let completeLook: CompleteLook;
  // Fast-nav phase: auto/similar candidates already carry rating
  // summaries from attachListExtras, so re-attaching them afterwards
  // (the old code did, one more grouped query) was pure waste. Only
  // manual owner picks — fetched raw above — still need summaries.
  let lookAlreadyRated = false;
  if (pickedProducts.length > 0) {
    // Manual owner picks always win over any automatic suggestion.
    completeLook = {
      products: pickedProducts,
      isFallback: false,
      source: "manual",
    };
  } else {
    // Complete-look phase: the admin does nothing and the look still
    // works — conservative category-complement suggestions (top↔
    // bottom, dress↔outer layer…) ranked by REAL sold quantities,
    // then real rating score, then newest. Only when nothing honestly
    // complements do we fall back to same-category «منتجات مشابهة».
    const candidates = await db.product.findMany({
      where: {
        AND: [{ id: { not: product.id } }, buildCatalogWhere({})],
      } as never,
      select: productListSelect as never,
      // Bounded pool for ranking (section shows at most 3); ordered
      // by real sales so the pool holds the strongest candidates
      // however large the catalog grows.
      orderBy: [
        { inStock: "desc" },
        { soldCount: "desc" },
        { ratingScore: "desc" },
      ] as never,
      take: 40,
    });
    const ranked = attachListExtras(serialize<Product[]>(candidates));
    lookAlreadyRated = true;
    const autoLook = selectAutoLook(
      {
        id: product.id,
        title: product.title ?? "",
        category: product.category,
        ageMinMonths: product.ageMinMonths ?? null,
        ageMaxMonths: product.ageMaxMonths ?? null,
        gender: product.gender ?? null,
      },
      ranked.filter((p) => !isAdultCategoryProduct(p))
    );
    if (autoLook.length > 0) {
      completeLook = { products: autoLook, isFallback: false, source: "auto" };
    } else {
      completeLook = {
        products: selectCompleteLookFallback(
          ranked.filter(
            (p) =>
              p.category === product.category &&
              !isAdultCategoryProduct(p) &&
              lookAgeGenderCompatible(
                { ...product, title: product.title ?? "" },
                p
              )
          ),
          product.id
        ),
        isFallback: true,
        source: "similar",
      };
    }
  }

  let sizeGuide = cleanSizeGuide(
    (categoryById as { sizeGuide?: unknown } | null)?.sizeGuide
  );
  // Name lookup only when the id resolved to nothing (stale legacy
  // categoryId); a found category's empty guide is authoritative.
  if (!categoryById && product.category) {
    const categoryByName = await db.category.findFirst({
      where: { category: product.category },
      select: { sizeGuide: true },
    });
    sizeGuide = cleanSizeGuide(
      (categoryByName as { sizeGuide?: unknown } | null)?.sizeGuide
    );
  }

  if (!lookAlreadyRated) {
    completeLook = {
      ...completeLook,
      products: attachRatingSummaries(completeLook.products),
    };
  }
  // Fit-simple: brand calibration (set once in admin settings) +
  // learned bias from real reviews/exchanges. Both degrade to
  // empty/null-direction on any failure — the fit card then honestly
  // falls back to the size guide / general table. Started above, in
  // parallel with the look resolution.
  const [fitCalibration, fitBias] = await Promise.all([
    fitCalibrationPromise,
    fitBiasPromise,
  ]);
  return { completeLook: { ...completeLook, products: toCardProducts(completeLook.products, 4) }, sizeGuide, fitCalibration, fitBias };
}

/**
 * One product with variants+sizes, same shape as GET /api/product/[id],
 * plus the creative-display fields: videoUrl / modelInfo /
 * completeLookIds / editorialBlocks ride on the row itself, and
 * completeLook + sizeGuide are attached resolved (additive only).
 */
// Fast-nav phase: the CORE product row only — one query, no display
// extras. generateMetadata needs just title/description/image, so it
// must not drag the complete-look candidate pool, fit calibration
// and rating summaries behind it; the page starts the extras in
// parallel with its other essential reads instead of after them.
// React cache() dedupes metadata + page in one request. Uncached
// across requests (force-dynamic page): price/stock are re-read
// from the DB on every view, and checkout recomputes totals from
// the DB again — display data is never trusted for money.
async function getProductCoreServerUncached(
  productId: string
): Promise<Product | null> {
  const product = await db.product.findUnique({
    where: { id: productId },
    include: {
      productSizes: true,
      variants: { include: { size: true } },
      // Brands phase: brand line + link on the product page.
      brand: { select: { id: true, name: true, slug: true, logoUrl: true } },
    } as never,
  });
  if (!product) return null;
  // Hardening: archived product page is gone (404), like a deleted one.
  if ((product as { archivedAt?: Date | null }).archivedAt) return null;
  return serialize<Product>(product);
}
// ZOMA scale: product core caches 1h under its OWN product:<id> tag
// (precise invalidation — editing one product never flushes every
// other product page; every product mutation path calls
// revalidateProduct). Checkout still recomputes from the DB, so a
// cached display price/stock is never trusted for money.
export const getProductCoreServer = cache(
  async (productId: string): Promise<Product | null> => {
    const cached = unstable_cache(getProductCoreServerUncached, ["catalog-product-core", productId], {
      revalidate: 3600,
      tags: [productCacheTag(productId)],
    });
    return cached(productId);
  }
);

// Review-fixes: React cache() dedupes metadata + page in one request.
export const getProductServer = cache(async function getProductServer(
  productId: string
): Promise<Product | null> {
  const serialized = await getProductCoreServer(productId);
  if (!serialized) return null;
  const extras = await getProductDisplayExtrasServer(serialized);
  return { ...serialized, ...extras };
});

/**
 * «منتجات مشابهة»: same category, excluding the product itself,
 * first 4 — exactly what the product page used to filter client-side
 * from the full catalog, now one indexed query on the server.
 */
export async function getRelatedProductsServer(
  product: Pick<Product, "id" | "category">
): Promise<Product[]> {
  const products = await db.product.findMany({
    where: {
      category: product.category,
      id: { not: product.id },
      AND: [NOT_ARCHIVED_WHERE],
    } as never,
    select: productListSelect as never,
    orderBy: [{ inStock: "desc" }, { soldCount: "desc" }] as never,
    take: 4,
  });
  return attachRatingSummaries(serialize<Product[]>(products));
}

/**
 * Sizes linked to a category — same result as GET /api/sizes/[id]
 * (which the product page used to fetch after mount).
 */
export async function getCategorySizesServer(
  categoryId: string
): Promise<{ id: string; name: string }[]> {
  if (!categoryId) return [];
  const category: any = await db.category.findUnique({
    where: { id: categoryId },
    include: { categorySizes: { include: { size: true } } },
  });
  if (!category) return [];
  return serialize<{ id: string; name: string }[]>(
    (category.categorySizes ?? []).map((cs: any) => cs.size)
  );
}

/**
 * Categories with the additive representative imageURL, same shape
 * as GET /api/categories — counts grouped in the DB, representative
 * images bounded per category, cached 1h under the catalog tag.
 */
async function getCategoriesServerUncached(): Promise<Category[]> {
  const [categories, counts, billboards] = await Promise.all([
    db.category.findMany({
      select: { id: true, category: true, billboard: true, billboardId: true },
    }),
    // Counts grouped in the DB — never one row per product.
    (
      db.product.groupBy as unknown as (args: unknown) => Promise<
        { categoryId: string; _count: { _all: number } }[]
      >
    )({
      by: ["categoryId"],
      where: NOT_ARCHIVED_WHERE,
      _count: { _all: true },
    }).catch(() => [] as { categoryId: string; _count: { _all: number } }[]),
    db.billboard.findMany({ select: { id: true, imageURL: true } }),
  ]);

  const productCountByCategoryId = new Map<string, number>(
    counts.map((row) => [row.categoryId, row._count?._all ?? 0])
  );
  // Representative image: oldest products of each category that HAS
  // products, bounded at 5 rows per category (categories are tens,
  // products are thousands — this stays flat as the catalog grows).
  const validImage = (urls: unknown): string | null =>
    ((urls as string[]) ?? []).find(
      (url) =>
        typeof url === "string" &&
        url.trim() !== "" &&
        !url.split(/[/?#]/).some((seg) => {
          const lower = seg.toLowerCase();
          return lower === "undefined" || lower === "null";
        })
    ) ?? null;
  const imageByCategoryId = new Map<string, string>();
  await Promise.all(
    (categories as { id: string }[])
      .filter((cat) => (productCountByCategoryId.get(cat.id) ?? 0) > 0)
      .map(async (cat) => {
        const rows = await db.product.findMany({
          where: { categoryId: cat.id, AND: [NOT_ARCHIVED_WHERE] } as never,
          orderBy: { createdAt: "asc" },
          select: { imageURLs: true },
          take: 5,
        });
        for (const row of rows as { imageURLs: string[] }[]) {
          const valid = validImage(row.imageURLs);
          if (valid) {
            imageByCategoryId.set(cat.id, valid);
            break;
          }
        }
      })
  );
  const billboardImageById = new Map<string, string>(
    (billboards as any[]).map((b) => [b.id, b.imageURL])
  );

  const withImages = (categories as any[]).map((cat) => ({
    ...cat,
    imageURL:
      imageByCategoryId.get(cat.id) ??
      (cat.billboardId ? billboardImageById.get(cat.billboardId) ?? null : null),
    productCount: productCountByCategoryId.get(cat.id) ?? 0,
    productImageURL: imageByCategoryId.get(cat.id) ?? null,
  }));
  return serialize<Category[]>(withImages);
}
const getCategoriesCached = unstable_cache(getCategoriesServerUncached, ["catalog-categories"], { revalidate: 3600, tags: [CATALOG_CACHE_TAG] });
export const getCategoriesServer = cache(async (): Promise<Category[]> => getCategoriesCached());

/** One category record by name (for category-page metadata), or null. */
async function getCategoryByNameServerUncached(
  category: string
): Promise<Category | null> {
  let name = category;
  try {
    name = decodeURIComponent(category);
  } catch {
    // Already-decoded names pass through untouched.
  }
  const categories = await getCategoriesServer();
  return (
    categories.find(
      (cat) => cat.category.toLowerCase() === name.toLowerCase()
    ) ?? null
  );
}
export const getCategoryByNameServer = cache(getCategoryByNameServerUncached);


/**
 * Brands phase: enabled brands with their VISIBLE product counts
 * (non-archived, non-adult — the exact storefront where), counts
 * grouped in MongoDB. Cached 1h under the catalog tag; every brand
 * or product mutation invalidates it. Callers decide the surface:
 * shop filter (>=1) vs homepage section (>=4, lib/brands.ts).
 * Pre-push databases (no Brand collection yet) degrade to [] so
 * the storefront never breaks before `prisma db push` runs.
 */
async function getBrandsServerUncached(): Promise<Brand[]> {
  try {
    const brandDb = (db as never as {
      brand: {
        findMany: (a: unknown) => Promise<
          {
            id: string;
            name: string;
            slug: string;
            logoUrl: string | null;
            description: string | null;
            sortOrder: number;
            enabled: boolean;
            updatedAt: Date;
          }[]
        >;
      };
    }).brand;
    const [brands, counts] = await Promise.all([
      brandDb.findMany({
        where: { enabled: true },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        select: {
          id: true,
          name: true,
          slug: true,
          logoUrl: true,
          description: true,
          sortOrder: true,
          enabled: true,
          updatedAt: true,
        },
      }),
      (
        db.product.groupBy as unknown as (args: unknown) => Promise<
          { brandId: string | null; _count: { _all: number } }[]
        >
      )({
        by: ["brandId"],
        where: { AND: [buildCatalogWhere({}), { brandId: { not: null } }] },
        _count: { _all: true },
      }).catch(
        () => [] as { brandId: string | null; _count: { _all: number } }[]
      ),
    ]);
    const countByBrandId = new Map<string, number>(
      counts
        .filter((row) => row.brandId)
        .map((row) => [row.brandId as string, row._count?._all ?? 0])
    );
    return serialize<Brand[]>(
      brands.map((brand) => ({
        ...brand,
        productCount: countByBrandId.get(brand.id) ?? 0,
      }))
    );
  } catch {
    return [];
  }
}
const getBrandsCached = unstable_cache(getBrandsServerUncached, ["catalog-brands"], {
  revalidate: 3600,
  tags: [CATALOG_CACHE_TAG],
});
export const getBrandsServer = cache(
  async (): Promise<Brand[]> => getBrandsCached()
);

/** Shop-filter brands: enabled with >=1 visible product, chip-shaped. */
export const getFilterableBrandsServer = cache(
  async (): Promise<{ name: string; slug: string; productCount: number }[]> => {
    const { filterableBrands } = await import("@/lib/brands");
    const brands = await getBrandsServer().catch(() => []);
    return filterableBrands(
      brands.map((b) => ({ ...b, productCount: b.productCount ?? 0 }))
    ).map((b) => ({ name: b.name, slug: b.slug, productCount: b.productCount }));
  }
);

/** One enabled brand by slug (brand page + metadata), or null. */
export const getBrandBySlugServer = cache(
  async (slug: string): Promise<Brand | null> => {
    let clean = slug;
    try {
      clean = decodeURIComponent(slug);
    } catch {
      // Already-decoded slugs pass through untouched.
    }
    const brands = await getBrandsServer();
    return brands.find((brand) => brand.slug === clean) ?? null;
  }
);

/** Billboards oldest-first (hero slide order), same as apiCalls sorted. */
async function getBillboardsServerUncached(): Promise<BillboardRecord[]> {
  const rows = await db.billboard.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: { id: true, billboard: true, imageURL: true, subtitle: true, ctaLabel: true, ctaHref: true, sortOrder: true, enabled: true, showInHero: true, createdAt: true, updatedAt: true },
  });
  return serialize<BillboardRecord[]>(rows);
}
const getBillboardsCached = unstable_cache(getBillboardsServerUncached, ["catalog-billboards"], { revalidate: 3600, tags: [CATALOG_CACHE_TAG] });
export const getBillboardsServer = cache(async (): Promise<BillboardRecord[]> => getBillboardsCached());
/** Enabled hero slides in admin order; current hero is the fallback. */
export const getHeroSlidesServer = cache(async (): Promise<HeroSlide[]> => normalizeHeroSlides(await getBillboardsServer()));

/**
 * Admin-configured free-shipping threshold (0 = no free shipping).
 * Same parsing as GET /api/shipping; failures degrade to 0 so the
 * topbar/shipping page simply omit the promise instead of breaking.
 */
/**
 * Shipping-upgrade phase: admin-entered delivery estimates per zone
 * (only zones where the admin actually wrote one — empty estimates
 * are hidden, never invented). Failures degrade to no estimates.
 */
async function getShippingEstimatesServerUncached(): Promise<
  { zoneName: string; estimate: string; governorates: string[] }[]
> {
  try {
    const config = await getShippingConfigServer();
    return config.zones
      .filter((zone) => zone.deliveryEstimate)
      .map((zone) => ({
        zoneName: zone.name,
        estimate: zone.deliveryEstimate,
        governorates: zone.governorates,
      }));
  } catch {
    return [];
  }
}
export const getShippingEstimatesServer = cache(getShippingEstimatesServerUncached);

async function getFreeShippingThresholdServerUncached(): Promise<number> {
  // Perf phase 1: aggregated cached settings map, no own query.
  const { getFreeShippingThresholdSettingServer } = await import(
    "@/lib/store-settings-server"
  );
  return getFreeShippingThresholdSettingServer();
}
export const getFreeShippingThresholdServer = cache(getFreeShippingThresholdServerUncached);

/**
 * Complete-look phase: ONE complementary suggestion for the cart.
 * Cart lines arrive from the browser, so only their ids are trusted —
 * title/category are re-read from the DB before classifying, and the
 * suggestion itself is a real catalog row ranked by real sales.
 * Returns null when nothing honestly complements the cart.
 */
export async function getCartLookSuggestionServer(
  cartProductIds: string[]
): Promise<{ product: Product; freeShippingThreshold: number } | null> {
  const ids = Array.from(
    new Set(cartProductIds.filter((id) => typeof id === "string" && id))
  ).slice(0, 20);
  if (ids.length === 0) return null;
  try {
    const [cartRows, candidates, freeShippingThreshold] = await Promise.all([
      db.product.findMany({
        where: { id: { in: ids } },
        select: {
          id: true,
          title: true,
          category: true,
          ageMinMonths: true,
          ageMaxMonths: true,
          gender: true,
        },
      }),
      db.product.findMany({
        where: {
          AND: [{ id: { notIn: ids } }, buildCatalogWhere({})],
        } as never,
        select: productListSelect as never,
        orderBy: [{ inStock: "desc" }, { soldCount: "desc" }] as never,
        take: 80,
      }),
      getFreeShippingThresholdServer(),
    ]);
    // Keep the shopper's add order (last added = strongest intent).
    type CartRow = {
      id: string;
      title: string;
      category: string;
      ageMinMonths?: number | null;
      ageMaxMonths?: number | null;
      gender?: string | null;
    };
    const rowById = new Map(
      (cartRows as CartRow[]).map((row) => [row.id, row])
    );
    const cartLines = ids
      .map((id) => rowById.get(id))
      .filter((row): row is CartRow => Boolean(row))
      .filter((row) => !isAdultCategoryProduct(row))
      .reverse();
    if (cartLines.length === 0) return null;
    const ranked = attachListExtras(serialize<Product[]>(candidates));
    const suggestion = selectCartSuggestion(cartLines, ranked);
    if (!suggestion) return null;
    // Brand calibration rides along so the cart picker can default to
    // the fit-engine recommended size, same as the product page.
    const fitCalibration = await getBrandCalibrationServer();
    return {
      product: { ...suggestion, fitCalibration },
      freeShippingThreshold,
    };
  } catch {
    return null;
  }
}

/** Sitemap source rows: product/category ids + real lastModified.
 *  Cached 1h under the sitemap tag (invalidated by every catalog
 *  mutation) so crawlers never trigger a catalog scan per hit. The
 *  select is two narrow fields; at 50k URLs the sitemap would need
 *  splitting into an index (Google's per-file limit) — far beyond
 *  the current catalog scale. */
async function getSitemapDataUncached(): Promise<{
  products: { id: string; updatedAt: Date }[];
  categories: { category: string; updatedAt: Date }[];
  brands: { slug: string; updatedAt: Date }[];
}> {
  const [products, categories] = await Promise.all([
    db.product.findMany({
      where: buildCatalogWhere({}) as never,
      select: { id: true, updatedAt: true, category: true },
      orderBy: { updatedAt: "desc" },
    }),
    db.category.findMany({
      select: { category: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
    }),
  ]);
  // Brands phase: only enabled brands with visible products enter
  // the sitemap (an empty brand page is a thin page for crawlers).
  const brands = (await getBrandsServer().catch(() => []))
    .filter((brand) => (brand.productCount ?? 0) > 0)
    .map((brand) => ({
      slug: brand.slug,
      updatedAt: new Date(brand.updatedAt ?? Date.now()),
    }));
  // ZOMA-only: adult categories/products never enter the sitemap.
  return {
    brands,
    products: (products as { id: string; updatedAt: Date; category?: string }[])
      .filter((product) => !isAdultCategoryProduct(product)),
    categories: (categories as { category: string; updatedAt: Date }[]).filter(
      (category) => !isAdultCategoryName(category.category)
    ),
  };
}
const getSitemapDataCached = unstable_cache(
  getSitemapDataUncached,
  ["catalog-sitemap"],
  { revalidate: 3600, tags: [SITEMAP_CACHE_TAG] }
);
export const getSitemapDataServer = cache(
  async (): Promise<{
    products: { id: string; updatedAt: Date }[];
    categories: { category: string; updatedAt: Date }[];
    brands: { slug: string; updatedAt: Date }[];
  }> => getSitemapDataCached()
);
