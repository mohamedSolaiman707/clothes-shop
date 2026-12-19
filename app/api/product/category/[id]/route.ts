import { NextResponse } from "next/server";
import { getCatalogPageServer } from "@/lib/server-data";
import { toCardProducts } from "@/lib/card-product";
import { normalizeShopParams } from "@/lib/shop-query";
import {
  checkRateLimit,
  clientIpFromRequest,
  RATE_LIMIT_MESSAGE,
} from "@/lib/rate-limit-server";

// ZOMA scale: category products are one paginated, card-shaped,
// rate-limited DB query (48/page max) — never the whole category
// with variants. Filters mirror the shop page.
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const allowed = await checkRateLimit(
      "catalogApiPerIp",
      clientIpFromRequest(req)
    );
    if (!allowed) {
      return NextResponse.json(
        { error: RATE_LIMIT_MESSAGE },
        { status: 429, headers: { "retry-after": "60" } }
      );
    }
    const { searchParams } = new URL(req.url);
    const shopParams = normalizeShopParams(
      Object.fromEntries(searchParams.entries())
    );
    let category = id;
    try {
      category = decodeURIComponent(id);
    } catch {
      // Already-decoded names pass through untouched.
    }
    const result = await getCatalogPageServer(shopParams, { category });
    return NextResponse.json(
      {
        items: toCardProducts(result.products),
        total: result.total,
        page: result.page,
        pages: result.pages,
      },
      {
        headers: {
          "cache-control":
            "public, max-age=60, s-maxage=60, stale-while-revalidate=300",
        },
      }
    );
  } catch (error) {
    return NextResponse.json({ error: "Error getting product" }, { status: 500 });
  }
}
