import { NextResponse } from "next/server";

import { getCartLookSuggestionServer } from "@/lib/server-data";

// Complete-look phase: one honest complementary suggestion for the
// cart. The browser sends only cart product ids; everything else
// (classification, ranking by real sales, stock, threshold) is
// resolved server-side from the DB. No suggestion is a valid answer.
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as {
      productIds?: unknown;
    } | null;
    const productIds = Array.isArray(body?.productIds)
      ? body.productIds.filter(
          (id): id is string => typeof id === "string" && id.length > 0
        )
      : [];
    const suggestion = await getCartLookSuggestionServer(productIds);
    return NextResponse.json({ suggestion });
  } catch {
    return NextResponse.json({ suggestion: null });
  }
}
