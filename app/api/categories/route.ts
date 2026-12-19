import { db } from "@/lib/db";
import { NOT_ARCHIVED_WHERE } from "@/lib/hardening";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { cleanSizeGuide } from "@/lib/creative-display";
import { toInputJson } from "@/lib/prisma-json";
import { revalidateCatalog } from "@/lib/revalidate-catalog";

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
    const categories = await db.category.findMany();
    // Design-fix: additive `imageURL` per category so storefront tiles can
    // show a representative picture — the first product image of the
    // category, falling back to the category's billboard image when the
    // category has no products yet. Existing fields are unchanged.
    const withImages = await Promise.all(
      categories.map(async (cat: any) => {
        const categoryProducts = await db.product.findMany({
          where: { categoryId: cat.id, AND: [NOT_ARCHIVED_WHERE] } as never,
          orderBy: { createdAt: "asc" },
          select: { imageURLs: true },
          take: 50,
        });
        const productCount = await db.product.count({
          where: { categoryId: cat.id, AND: [NOT_ARCHIVED_WHERE] } as never,
        });
        const productImageURL: string | null =
          categoryProducts.flatMap((prod: any) => prod.imageURLs ?? []).find(
            (url: unknown) =>
              typeof url === "string" &&
              url.trim() !== "" &&
              !url.split(/[/?#]/).some((seg: string) => {
                const lower = seg.toLowerCase();
                return lower === "undefined" || lower === "null";
              })
          ) ?? null;
        let imageURL: string | null = productImageURL;
        if (!imageURL && cat.billboardId) {
          const billboard = await db.billboard.findUnique({
            where: { id: cat.billboardId },
            select: { imageURL: true },
          });
          imageURL = billboard?.imageURL ?? null;
        }
        return { ...cat, imageURL, productCount, productImageURL };
      })
    );
    return NextResponse.json(withImages);
  } catch (error) {
    return NextResponse.json({ error: "Error getting category." }, { status: 500 });
  }
}
