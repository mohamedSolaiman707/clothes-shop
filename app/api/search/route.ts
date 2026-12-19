import { NextResponse } from "next/server";
import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { CATALOG_CACHE_TAG } from "@/lib/revalidate-catalog";
import { smartSearch } from "@/lib/smart-search";
import {
  buildSearchWhere,
  buildTitleSearchWhere,
  SEARCH_CANDIDATE_LIMIT,
  SEARCH_TITLE_POOL_LIMIT,
} from "@/lib/catalog-query";
import {
  LIVE_SEARCH_LIMIT,
  shouldLiveSearch,
  type LiveSearchItem,
} from "@/lib/live-search";
import {
  checkRateLimit,
  clientIpFromRequest,
  RATE_LIMIT_MESSAGE,
} from "@/lib/rate-limit-server";

// ZOMA live search (speed + scale): candidates are retrieved from
// MongoDB by normalized searchText — the WHOLE catalog is searched,
// so product #501+ is findable (the old newest-500 in-memory catalog
// hid everything older). Exact-title matches merge first, then the
// smart-search engine ranks the bounded candidate pool with the
// same Arabic synonyms as the shop. Per-query results cache 60s
// under the catalog tag; responses carry CDN cache headers and the
// endpoint is rate-limited per IP.
const searchSelect = {
  id: true,
  title: true,
  category: true,
  description: true,
  colors: true,
  fitType: true,
  price: true,
  finalPrice: true,
  discount: true,
  displayPrice: true,
  imageURLs: true,
  variants: { select: { color: true, stock: true } },
} as const;

const getSearchCandidates = unstable_cache(
  async (q: string) => {
    const orderBy = [
      { inStock: "desc" },
      { soldCount: "desc" },
      { createdAt: "desc" },
    ];
    const [titlePool, generalPool] = await Promise.all([
      db.product.findMany({
        where: buildTitleSearchWhere(q) as never,
        orderBy: orderBy as never,
        take: SEARCH_TITLE_POOL_LIMIT,
        select: searchSelect as never,
      }),
      db.product.findMany({
        where: buildSearchWhere(q) as never,
        orderBy: orderBy as never,
        take: SEARCH_CANDIDATE_LIMIT,
        select: searchSelect as never,
      }),
    ]);
    const byId = new Map<string, unknown>();
    for (const row of [...titlePool, ...generalPool] as { id: string }[]) {
      if (!byId.has(row.id)) byId.set(row.id, row);
    }
    return Array.from(byId.values());
  },
  ["live-search-candidates"],
  { revalidate: 60, tags: [CATALOG_CACHE_TAG] }
);

export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 80);
  if (!shouldLiveSearch(q)) {
    return NextResponse.json(
      { items: [] as LiveSearchItem[] },
      { headers: { "cache-control": "public, max-age=60" } }
    );
  }
  const allowed = await checkRateLimit("searchPerIp", clientIpFromRequest(req));
  if (!allowed) {
    return NextResponse.json(
      { items: [] as LiveSearchItem[], error: RATE_LIMIT_MESSAGE },
      { status: 429, headers: { "retry-after": "60" } }
    );
  }
  try {
    const catalog = (await getSearchCandidates(q)) as unknown as Array<{
      id: string;
      title: string;
      category: string | null;
      description: string | null;
      colors: string[] | null;
      fitType: string | null;
      price: number;
      finalPrice: number | null;
      discount: number | null;
      displayPrice: number | null;
      imageURLs: string[] | null;
      variants: { color: string; stock: number }[] | null;
    }>;
    const { results } = smartSearch(catalog, q);
    const items: LiveSearchItem[] = results
      .slice(0, LIVE_SEARCH_LIMIT)
      .map((p) => ({
        id: p.id,
        title: p.title,
        category: p.category ?? null,
        price:
          p.displayPrice && p.displayPrice > 0
            ? p.displayPrice
            : p.discount && p.discount > 0 && p.finalPrice
              ? p.finalPrice
              : p.price,
        image: p.imageURLs?.find((u) => u && !u.endsWith("undefined")) ?? null,
      }));
    return NextResponse.json(
      { items },
      {
        headers: {
          "cache-control":
            "public, max-age=60, s-maxage=60, stale-while-revalidate=120",
        },
      }
    );
  } catch {
    return NextResponse.json({ items: [] as LiveSearchItem[] });
  }
}
