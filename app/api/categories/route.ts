import { db } from "@/lib/db";
import { auth } from "@clerk/nextjs";
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  const { userId } = auth();

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized", status: 401 });
  }

  try {
    const { category, billboard, billboardId } = await req.json();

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
      },
    });
    return NextResponse.json({
      msg: "Successful create category",
      categoryProduct,
    });
  } catch (error) {
    return NextResponse.json({ error: "Error creating category" });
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
        const firstProduct = await db.product.findFirst({
          where: { categoryId: cat.id },
          orderBy: { createdAt: "asc" },
          select: { imageURLs: true },
        });
        let imageURL: string | null = firstProduct?.imageURLs?.[0] ?? null;
        if (!imageURL && cat.billboardId) {
          const billboard = await db.billboard.findUnique({
            where: { id: cat.billboardId },
            select: { imageURL: true },
          });
          imageURL = billboard?.imageURL ?? null;
        }
        return { ...cat, imageURL };
      })
    );
    return NextResponse.json(withImages);
  } catch (error) {
    return NextResponse.json({ error: "Error getting category.", status: 500 });
  }
}
