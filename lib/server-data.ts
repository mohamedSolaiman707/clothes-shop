import { cache } from "react";
import { NOT_ARCHIVED_WHERE } from "@/lib/hardening";
import { toCardProducts } from "@/lib/card-product";
import { unstable_cache } from "next/cache";

import { CATALOG_CACHE_TAG } from "@/lib/revalidate-catalog";

import { db } from "@/lib/db";
import { getRatingSummariesServer } from "@/lib/reviews-server";
import { getSoldQuantitiesServer } from "@/lib/home-data";
import { weightedRatingScore } from "@/lib/reviews";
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
// Hardening Group C caching (safe subset): page-level ISR is NOT
// usable here — the storefront layout is force-dynamic and the
// navbar reads the signed-in user per request, so HTML can never be
// shared between visitors. Instead the catalog DATA reads (all /
// category products, categories, billboards) are cached with
// unstable_cache (revalidate 60s, tag "catalog") and every admin
// catalog mutation + stock-changing order event calls
// revalidateCatalog(), so admin edits still show on the next
// request; 60s is only the worst-case bound if a path forgets to
// invalidate. Product detail, cart, checkout and auth stay fully
// dynamic — price/stock are re-read from the DB before money moves.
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
 * Reviews phase: attach approved-review summaries to card lists in ONE
 * grouped query. Products without approved reviews keep
 * ratingSummary absent — cards show no stars (never fabricated).
 */
async function attachRatingSummaries(
  products: Product[]
): Promise<Product[]> {
  if (products.length === 0) return products;
  try {
    const summaries = await getRatingSummariesServer(
      products.map((p) => p.id)
    );
    return products.map((p) => {
      const summary = summaries.get(p.id);
      return summary
        ? {
            ...p,
            ratingSummary: {
              average: summary.average,
              count: summary.count,
              // Top-rated phase: Bayesian-weighted score from the exact
              // approved-rating sum (lib/reviews.ts constants).
              score: weightedRatingScore(summary.sum, summary.count),
            },
          }
        : p;
    });
  } catch {
    // Reviews table not pushed yet / transient failure: cards simply
    // show no stars instead of breaking the catalog.
    return products;
  }
}

/**
 * Discovery-nav phase: attach rating summaries AND real sold
 * quantities to a catalog list in parallel (one grouped/bounded query
 * each, no N+1), so shop/category/featured can sort by both
 * «الأعلى تقييمًا» and «الأكثر مبيعًا». Zero-sale products simply keep
 * soldQuantity absent and sort last.
 */
async function attachListExtras(products: Product[]): Promise<Product[]> {
  if (products.length === 0) return products;
  const [rated, soldQuantities] = await Promise.all([
    attachRatingSummaries(products),
    getSoldQuantitiesServer(products.map((p) => p.id)),
  ]);
  if (soldQuantities.size === 0) return rated;
  return rated.map((p) => {
    const soldQuantity = soldQuantities.get(p.id);
    return soldQuantity ? { ...p, soldQuantity } : p;
  });
}

// Perf phase 2: narrow list select. Description stays server-side for
// smart-search ranking; toCardProduct strips it before HTML/RSC.
// Heavy creative/fit/SEO fields never leave the DB for list pages.
const productListSelect = {
  id: true, title: true, description: true, imageURLs: true,
  category: true, categoryId: true, price: true, finalPrice: true,
  discount: true, featured: true, colors: true, createdAt: true,
  ageMinMonths: true, ageMaxMonths: true, gender: true,
  variants: { select: { color: true, sizeId: true, price: true, stock: true, size: { select: { name: true } } } },
  productSizes: { select: { name: true } },
} as const;

/** All products, same shape/order as GET /api/product. */
async function getAllProductsServerUncached(): Promise<Product[]> {
  const products = await db.product.findMany({
    // Hardening: archived products never reach the storefront.
    where: NOT_ARCHIVED_WHERE as never,
    select: productListSelect,
  });
  return attachListExtras(serialize<Product[]>(products));
}
const getAllProductsCached = unstable_cache(getAllProductsServerUncached, ["catalog-all-products"], { revalidate: 60, tags: [CATALOG_CACHE_TAG] });
export const getAllProductsServer = cache(async (): Promise<Product[]> => getAllProductsCached());

/** Featured products only (same filter the old apiCalls applied). */
async function getFeaturedProductsServerUncached(): Promise<Product[]> {
  const products = await getAllProductsServer();
  return products.filter((product) => product.featured);
}
export const getFeaturedProductsServer = cache(getFeaturedProductsServerUncached);

/**
 * Products of one category by category NAME (the /shop/[category]
 * route param), same query as GET /api/product/category/[id].
 */
async function getCategoryProductsServerUncached(
  category: string
): Promise<Product[]> {
  let name = category;
  try {
    name = decodeURIComponent(category);
  } catch {
    // Already-decoded names pass through untouched.
  }
  const products = await db.product.findMany({
    where: { category: name, AND: [NOT_ARCHIVED_WHERE] } as never,
    select: productListSelect,
  });
  return attachListExtras(serialize<Product[]>(products));
}
const getCategoryProductsCached = unstable_cache(getCategoryProductsServerUncached, ["catalog-category-products"], { revalidate: 60, tags: [CATALOG_CACHE_TAG] });
export const getCategoryProductsServer = cache(async (category: string): Promise<Product[]> => {
  let name = category;
  try { name = decodeURIComponent(category); } catch { /* already decoded */ }
  return getCategoryProductsCached(name);
});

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
          select: productListSelect,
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
      where: { id: { not: product.id }, AND: [NOT_ARCHIVED_WHERE] } as never,
      select: productListSelect,
      // Bounded pool for ranking; the section shows at most
      // AUTO_LOOK_MAX (3) items, so 40 candidates is still >13x the
      // slots while halving the rows (and variant includes) read on
      // every product view. The pool was never ordered, so ranking
      // was always within an arbitrary bounded set.
      take: 40,
    });
    const ranked = await attachListExtras(serialize<Product[]>(candidates));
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
      products: await attachRatingSummaries(completeLook.products),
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
    },
  });
  if (!product) return null;
  // Hardening: archived product page is gone (404), like a deleted one.
  if ((product as { archivedAt?: Date | null }).archivedAt) return null;
  return serialize<Product>(product);
}
// Perf phase 2: product shell is ISR (60s) + catalog-tag invalidation
// on every admin/stock mutation; checkout still recomputes from DB.
const getProductCoreCached = unstable_cache(getProductCoreServerUncached, ["catalog-product-core"], { revalidate: 60, tags: [CATALOG_CACHE_TAG] });
export const getProductCoreServer = cache(async (productId: string): Promise<Product | null> => getProductCoreCached(productId));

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
    select: productListSelect,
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
 * as GET /api/categories — but resolved with two bulk queries
 * instead of the API's per-category lookups.
 */
async function getCategoriesServerUncached(): Promise<Category[]> {
  const [categories, firstImages, billboards] = await Promise.all([
    db.category.findMany({ select: { id: true, category: true, billboardId: true } }),
    db.product.findMany({
      where: NOT_ARCHIVED_WHERE as never,
      orderBy: { createdAt: "asc" },
      select: { categoryId: true, imageURLs: true },
    }),
    db.billboard.findMany({ select: { id: true, imageURL: true } }),
  ]);

  const imageByCategoryId = new Map<string, string>();
  const productCountByCategoryId = new Map<string, number>();
  for (const product of firstImages as any[]) {
    productCountByCategoryId.set(
      product.categoryId,
      (productCountByCategoryId.get(product.categoryId) ?? 0) + 1
    );
    // First VALID stored image (kids-demo repair: an imageless/broken
    // first product must not poison the tile with «undefined», and a
    // later product's real photo should win over the billboard).
    if (!imageByCategoryId.has(product.categoryId)) {
      const valid = (product.imageURLs ?? []).find(
        (url: unknown) =>
          typeof url === "string" &&
          url.trim() !== "" &&
          !url.split(/[/?#]/).some((seg: string) => {
            const lower = seg.toLowerCase();
            return lower === "undefined" || lower === "null";
          })
      );
      if (valid) imageByCategoryId.set(product.categoryId, valid);
    }
  }
  const billboardImageById = new Map<string, string>(
    (billboards as any[]).map((b) => [b.id, b.imageURL])
  );

  const withImages = (categories as any[]).map((cat) => ({
    ...cat,
    imageURL:
      imageByCategoryId.get(cat.id) ??
      (cat.billboardId ? billboardImageById.get(cat.billboardId) ?? null : null),
    // Kids-demo repair additives (street rendering unchanged).
    productCount: productCountByCategoryId.get(cat.id) ?? 0,
    productImageURL: imageByCategoryId.get(cat.id) ?? null,
  }));
  return serialize<Category[]>(withImages);
}
const getCategoriesCached = unstable_cache(getCategoriesServerUncached, ["catalog-categories"], { revalidate: 60, tags: [CATALOG_CACHE_TAG] });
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

/** Billboards oldest-first (hero slide order), same as apiCalls sorted. */
async function getBillboardsServerUncached(): Promise<BillboardRecord[]> {
  const rows = await db.billboard.findMany({
    orderBy: { createdAt: "asc" },
    select: { id: true, billboard: true, imageURL: true, createdAt: true, updatedAt: true },
  });
  return serialize<BillboardRecord[]>(rows);
}
const getBillboardsCached = unstable_cache(getBillboardsServerUncached, ["catalog-billboards"], { revalidate: 60, tags: [CATALOG_CACHE_TAG] });
export const getBillboardsServer = cache(async (): Promise<BillboardRecord[]> => getBillboardsCached());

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
        where: { id: { notIn: ids }, AND: [NOT_ARCHIVED_WHERE] } as never,
        select: productListSelect,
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
    const ranked = await attachListExtras(serialize<Product[]>(candidates));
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

/** Sitemap source rows: product/category ids + real lastModified. */
export async function getSitemapDataServer(): Promise<{
  products: { id: string; updatedAt: Date }[];
  categories: { category: string; updatedAt: Date }[];
}> {
  const [products, categories] = await Promise.all([
    db.product.findMany({
      where: NOT_ARCHIVED_WHERE as never,
      select: { id: true, updatedAt: true, category: true },
      orderBy: { updatedAt: "desc" },
    }),
    db.category.findMany({
      select: { category: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
    }),
  ]);
  // ZOMA-only: adult categories/products never enter the sitemap.
  return {
    products: (products as { id: string; updatedAt: Date; category?: string }[])
      .filter((product) => !isAdultCategoryProduct(product)),
    categories: (categories as { category: string; updatedAt: Date }[]).filter(
      (category) => !isAdultCategoryName(category.category)
    ),
  };
}
