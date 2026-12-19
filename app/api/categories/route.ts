import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { cleanSizeGuide } from "@/lib/creative-display";
import { toInputJson } from "@/lib/prisma-json";
import { revalidateCatalog } from "@/lib/revalidate-catalog";
import { getCategoriesServer } from "@/lib/server-data";

export async function POST(req: Request) {
  // Phase 4: creating categories is admin-only (publicMetadata check).
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  try {
    const { category, billboard, billboardId, sizeGuide } = await req.json();

    if (!category || category.length < 2) {
      return NextResponse.json(
        { error: "Missing required fields." },
        { status: 400 }
      );
    }

    const categoryCase = category.toLowerCase();

    const categoryProduct = await db?.category.create({
      data: {
        category: categoryCase,
        billboard,
        billboardId,
        // Creative-display phase: optional size guide from day one
        // (cleaned; empty/half-filled tables store null).
        sizeGuide: toInputJson(cleanSizeGuide(sizeGuide)),
      },
    });
    revalidateCatalog();
    return NextResponse.json({
      msg: "Successful create category",
      categoryProduct,
    });
  } catch (error) {
    return NextResponse.json({ error: "Error creating category" }, { status: 500 });
  }
}

export async function GET(req: Request) {
  try {
    // ZOMA scale: shared cached read (counts grouped in DB,
    // representative images bounded, 1h catalog-tag cache) instead
    // of per-category product scans on every drawer open.
    const categories = await getCategoriesServer();
    return NextResponse.json(categories, {
      headers: {
        "cache-control":
          "public, max-age=300, s-maxage=300, stale-while-revalidate=600",
      },
    });
  } catch (error) {
    return NextResponse.json({ error: "Error getting category." }, { status: 500 });
  }
}
