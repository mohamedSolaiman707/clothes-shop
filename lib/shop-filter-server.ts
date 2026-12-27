import { unstable_cache } from "next/cache";
import { getCatalogPageServer, getCategoriesServer } from "@/lib/server-data";
import { CATALOG_CACHE_TAG } from "@/lib/revalidate-catalog";
import { toCardProducts } from "@/lib/card-product";
import { isAdultCategoryName, type StoreTheme } from "@/lib/kids-theme";
import {
  normalizeShopParams,
  shopCacheKey,
  type ShopParams,
} from "@/lib/shop-query";
import type { CatalogScope } from "@/lib/catalog-query";

// ZOMA scale: the shop/category/featured list is ONE paginated
// MongoDB query (lib/server-data getCatalogPageServer — facets,
// sort and page all resolve in the DB via indexes), cached per
// normalized filter key under the catalog tag and invalidated
// instantly by admin/stock/review edits; 60s safety TTL. No catalog
// download, no in-memory filtering of thousands of rows.
async function compute(paramsJson: string, scopeJson: string) {
  const scope = JSON.parse(scopeJson) as CatalogScope;
  const params = (JSON.parse(paramsJson) as { params: ShopParams }).params;
  const [result, categories] = await Promise.all([
    getCatalogPageServer(params, scope),
    getCategoriesServer().catch(() => []),
  ]);
  return {
    cards: toCardProducts(result.products),
    total: result.total,
    pages: result.pages,
    page: result.page,
    // Empty-state suggestions are ONLY real, visible categories.
    suggestions: categories
      .filter(
        (cat) =>
          !isAdultCategoryName(cat.category) && (cat.productCount ?? 0) > 0
      )
      .slice(0, 5)
      .map((cat) => cat.category),
    detectedGender: result.detectedGender,
    detectedRest: result.detectedRest,
    concepts: result.concepts,
    correction: result.correction,
    relaxed: result.relaxed,
  };
}
const cached = unstable_cache(compute, ["shop-filtered"], {
  revalidate:60,
  tags: [CATALOG_CACHE_TAG],
});
export async function getShopFilteredServer(
  raw: Record<string, string | string[] | undefined>,
  theme: StoreTheme,
  scope: CatalogScope = {}
) {
  const params = normalizeShopParams(raw);
  const scopeKey = `${scope.category ?? ""}|${scope.featuredOnly ? "featured" : ""}|${scope.brandId ?? ""}`;
  return {
    params,
    // shopCacheKey normalizes equivalent URLs to one cache entry;
    // it rides inside paramsJson so the cache key stays exact.
    result: await cached(
      JSON.stringify({ key: `${shopCacheKey(params, theme)}|${scopeKey}`, params }),
      JSON.stringify(scope)
    ),
  };
}
