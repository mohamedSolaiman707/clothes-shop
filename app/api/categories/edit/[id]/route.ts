import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { cleanSizeGuide } from "@/lib/creative-display";

// Phase 4: this whole route is admin surface (the category edit form).
// The public storefront reads categories via GET /api/categories.
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  try {
    const category = await db.category.findUnique({
      where: {
        id,
      },
    });

    return NextResponse.json(category);
  } catch (error) {
    return NextResponse.json({ error: "Error getting category", status: 500 });
  }
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  try {
    const body = await req.json();
    const { category, billboard, billboardId } = body;

    const formData: {
      category: string;
      billboard: string;
      billboardId?: string;
      sizeGuide?: ReturnType<typeof cleanSizeGuide>;
    } = { category, billboard };
    // Incidental fix (creative-display phase): the edit form always
    // sent billboardId but this route dropped it, so changing the
    // billboard updated its name while the id (used for the category
    // image fallback) stayed stale.
    if (typeof billboardId === "string" && billboardId) {
      formData.billboardId = billboardId;
    }
    // Creative-display phase: size-guide table, only when the form
    // sends it (older payloads leave the stored guide untouched).
    // cleanSizeGuide stores null for an empty/half-filled table.
    if ("sizeGuide" in body) {
      formData.sizeGuide = cleanSizeGuide(body.sizeGuide);
    }
    const categoryProduct = await db.category.update({
      where: {
        id: id,
      },
      data: formData,
    });

    return NextResponse.json({
      msg: "Successful edit category",
      categoryProduct,
    });
  } catch (error) {
    return NextResponse.json({ error: "Error updating category", status: 500 });
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  try {
    const productSizes = await db.categorySize.findMany({
      where: {
        categoryId: id,
      },
    });

    await Promise.all(
      productSizes.map(async (productSize) => {
        await db.categorySize.delete({
          where: {
            id: productSize.id,
          },
        });
      })
    );

    const task = await db.category.delete({
      where: {
        id,
      },
    });

    return NextResponse.json(task);
  } catch (error) {
    return NextResponse.json({ error: "Error deleting task", status: 500 });
  }
}
