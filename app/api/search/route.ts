import { NextResponse } from "next/server";
import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { NOT_ARCHIVED_WHERE } from "@/lib/hardening";
import { CATALOG_CACHE_TAG } from "@/lib/revalidate-catalog";
import { smartSearch } from "@/lib/smart-search";
import {
  LIVE_SEARCH_LIMIT,
  shouldLiveSearch,
  type LiveSearchItem,
} from "@/lib/live-search";

// ZOMA live search API (speed-first): the catalog slice is cached
// 60s under the same "catalog" tag admin mutations invalidate, the
// Prisma select is narrow (only fields ranking + the dropdown need),
// and the response is capped at 8 tiny items. Arabic normalization
// and Egyptian synonyms come from the existing smart-search engine,
// so «بجامه» finds «بيجامة» exactly like the shop page does.
const getSearchCatalog = unstable_cache(
  async () =>
    db.product.findMany({
      where: NOT_ARCHIVED_WHERE as never,
      orderBy: { createdAt: "desc" },
      take: 500,
      select: {
        id: true,
        title: true,
        category: true,
        description: true,
        colors: true,
        fitType: true,
        price: true,
        finalPrice: true,
        discount: true,
        imageURLs: true,
        variants: { select: { color: true, stock: true } },
      } as never,
    }),
  ["live-search-catalog"],
  { revalidate: 60, tags: [CATALOG_CACHE_TAG] }
);

export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim();
  if (!shouldLiveSearch(q)) {
    return NextResponse.json(
      { items: [] as LiveSearchItem[] },
      { headers: { "cache-control": "public, max-age=60" } }
    );
  }
  try {
    const catalog = (await getSearchCatalog()) as unknown as Array<{
      id: string;
      title: string;
      category: string | null;
      description: string | null;
      colors: string[] | null;
      fitType: string | null;
      price: number;
      finalPrice: number | null;
      discount: number | null;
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
          p.discount && p.discount > 0 && p.finalPrice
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
