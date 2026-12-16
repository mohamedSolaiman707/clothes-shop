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
// use them. Freshness: every page using this layer is
// force-dynamic, so an admin edit (price, stock, photo) is visible
// on the very next storefront request — no stale catalog, ever.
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

const productListInclude = {
  // Same includes as GET /api/product: variant size names + legacy
  // productSizes for card badges and the shop size filter.
  variants: { include: { size: { select: { name: true } } } },
  productSizes: true,
} as const;

/** All products, same shape/order as GET /api/product. */
export async function getAllProductsServer(): Promise<Product[]> {
  const products = await db.product.findMany({
    include: productListInclude,
  });
  return attachListExtras(serialize<Product[]>(products));
}

/** Featured products only (same filter the old apiCalls applied). */
export async function getFeaturedProductsServer(): Promise<Product[]> {
  const products = await getAllProductsServer();
  return products.filter((product) => product.featured);
}

/**
 * Products of one category by category NAME (the /shop/[category]
 * route param), same query as GET /api/product/category/[id].
 */
export async function getCategoryProductsServer(
  category: string
): Promise<Product[]> {
  let name = category;
  try {
    name = decodeURIComponent(category);
  } catch {
    // Already-decoded names pass through untouched.
  }
  const products = await db.product.findMany({
    where: { category: name },
    include: productListInclude,
  });
  return attachListExtras(serialize<Product[]>(products));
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
  category: string;
  categoryId?: string | null;
  completeLookIds?: string[] | null;
}): Promise<{
  completeLook: CompleteLook;
  sizeGuide: SizeGuide | null;
  fitCalibration: BrandCalibrationEntry[];
  fitBias: FitBias;
}> {
  const pickedIds = (product.completeLookIds ?? []).filter(
    (id) => typeof id === "string" && id && id !== product.id
  );

  const [picked, categoryById] = await Promise.all([
    pickedIds.length > 0
      ? db.product.findMany({
          where: { id: { in: pickedIds } },
          include: productListInclude,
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
    .filter((p): p is Product => Boolean(p));

  let completeLook: CompleteLook;
  if (pickedProducts.length > 0) {
    completeLook = { products: pickedProducts, isFallback: false };
  } else {
    const candidates = await db.product.findMany({
      where: { category: product.category, id: { not: product.id } },
      include: productListInclude,
      // A small pool so in-stock-first selection has something to
      // reorder; the section itself shows COMPLETE_LOOK_FALLBACK_COUNT.
      take: 24,
    });
    completeLook = {
      products: selectCompleteLookFallback(
        serialize<Product[]>(candidates),
        product.id
      ),
      isFallback: true,
    };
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

  completeLook = {
    ...completeLook,
    products: await attachRatingSummaries(completeLook.products),
  };
  // Fit-simple: brand calibration (set once in admin settings) +
  // learned bias from real reviews/exchanges. Both degrade to
  // empty/null-direction on any failure — the fit card then honestly
  // falls back to the size guide / general table.
  const [fitCalibration, fitBias] = await Promise.all([
    getBrandCalibrationServer(),
    getProductFitBiasServer(product.id),
  ]);
  return { completeLook, sizeGuide, fitCalibration, fitBias };
}

/**
 * One product with variants+sizes, same shape as GET /api/product/[id],
 * plus the creative-display fields: videoUrl / modelInfo /
 * completeLookIds / editorialBlocks ride on the row itself, and
 * completeLook + sizeGuide are attached resolved (additive only).
 */
export async function getProductServer(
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
  const serialized = serialize<Product>(product);
  const extras = await getProductDisplayExtrasServer(serialized);
  return { ...serialized, ...extras };
}

/**
 * «منتجات مشابهة»: same category, excluding the product itself,
 * first 4 — exactly what the product page used to filter client-side
 * from the full catalog, now one indexed query on the server.
 */
export async function getRelatedProductsServer(
  product: Pick<Product, "id" | "category">
): Promise<Product[]> {
  const products = await db.product.findMany({
    where: { category: product.category, id: { not: product.id } },
    include: productListInclude,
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
export async function getCategoriesServer(): Promise<Category[]> {
  const [categories, firstImages, billboards] = await Promise.all([
    db.category.findMany(),
    db.product.findMany({
      orderBy: { createdAt: "asc" },
      select: { categoryId: true, imageURLs: true },
    }),
    db.billboard.findMany({ select: { id: true, imageURL: true } }),
  ]);

  const imageByCategoryId = new Map<string, string>();
  for (const product of firstImages as any[]) {
    if (!imageByCategoryId.has(product.categoryId) && product.imageURLs?.[0]) {
      imageByCategoryId.set(product.categoryId, product.imageURLs[0]);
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
  }));
  return serialize<Category[]>(withImages);
}

/** One category record by name (for category-page metadata), or null. */
export async function getCategoryByNameServer(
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

/** Billboards oldest-first (hero slide order), same as apiCalls sorted. */
export async function getBillboardsServer(): Promise<BillboardRecord[]> {
  const rows = await db.billboard.findMany({
    orderBy: { createdAt: "asc" },
  });
  return serialize<BillboardRecord[]>(rows);
}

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
export async function getShippingEstimatesServer(): Promise<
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

export async function getFreeShippingThresholdServer(): Promise<number> {
  try {
    const setting = await db.storeSetting.findUnique({
      where: { key: FREE_SHIPPING_THRESHOLD_KEY },
    });
    const parsed = setting ? Number(setting.value) : 0;
    return Number.isNaN(parsed) || parsed < 0 ? 0 : parsed;
  } catch {
    return 0;
  }
}

/** Sitemap source rows: product/category ids + real lastModified. */
export async function getSitemapDataServer(): Promise<{
  products: { id: string; updatedAt: Date }[];
  categories: { category: string; updatedAt: Date }[];
}> {
  const [products, categories] = await Promise.all([
    db.product.findMany({
      select: { id: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
    }),
    db.category.findMany({
      select: { category: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
    }),
  ]);
  return {
    products: products as { id: string; updatedAt: Date }[],
    categories: categories as { category: string; updatedAt: Date }[],
  };
}
