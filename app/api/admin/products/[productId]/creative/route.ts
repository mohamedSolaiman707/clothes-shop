import { NextResponse } from "next/server";
import { revalidateProduct } from "@/lib/revalidate-catalog";

import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import {
  cleanCompleteLookIds,
  cleanEditorialBlocks,
  cleanModelInfo,
} from "@/lib/creative-display";

// Creative-display phase: partial save of the product's creative
// fields from the admin panel. Each section saves independently — only
// fields present in the body are touched, so saving «كمّل اللوك» can
// never wipe editorial blocks (and the main product edit form, which
// does not send these fields, can never wipe any of them either).
//
// PUT JSON { modelInfo?, completeLookIds?, editorialBlocks? }

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ productId: string }> }
) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  const { productId } = await params;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "طلب غير صالح" }, { status: 400 });
  }
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "طلب غير صالح" }, { status: 400 });
  }

  const product = await db.product.findUnique({
    where: { id: productId },
    select: { id: true },
  });
  if (!product) {
    return NextResponse.json({ error: "المنتج غير موجود" }, { status: 404 });
  }

  const data: {
    modelInfo?: string | null;
    completeLookIds?: string[];
    editorialBlocks?: ReturnType<typeof cleanEditorialBlocks>;
  } = {};

  if ("modelInfo" in body) {
    data.modelInfo = cleanModelInfo(body.modelInfo);
  }

  if ("completeLookIds" in body) {
    const ids = cleanCompleteLookIds(body.completeLookIds, productId);
    if (ids.length > 0) {
      const found = await db.product.findMany({
        where: { id: { in: ids } },
        select: { id: true },
      });
      const foundIds = new Set(
        (found as { id: string }[]).map((p) => p.id)
      );
      if (ids.some((id) => !foundIds.has(id))) {
        return NextResponse.json(
          {
            error:
              "فيه منتج مختار في «كمّل اللوك» مش موجود — حدّث الصفحة واختار من جديد",
          },
          { status: 400 }
        );
      }
    }
    data.completeLookIds = ids;
  }

  if ("editorialBlocks" in body) {
    // Explicit composite mapping (same pattern as the ProductImage
    // writes in angle-tag/approve): the Prisma composite input gets
    // exactly the schema fields, every key present, nulls explicit —
    // no reliance on the EditorialBlock interface's optional fields
    // lining up with the generated input type.
    data.editorialBlocks = cleanEditorialBlocks(body.editorialBlocks).map(
      (block) => ({
        imageUrl: block.imageUrl ?? null,
        heading: block.heading ?? null,
        text: block.text ?? null,
        sortOrder: block.sortOrder,
      })
    );
  }

  if (Object.keys(data).length === 0) {
    return NextResponse.json(
      { error: "مفيش بيانات للحفظ" },
      { status: 400 }
    );
  }

  const updated = await db.product.update({
    where: { id: productId },
    data,
    select: {
      id: true,
      modelInfo: true,
      completeLookIds: true,
      editorialBlocks: true,
    },
  });
  revalidateProduct(productId);
  return NextResponse.json(updated);
}
