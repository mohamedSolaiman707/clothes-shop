import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { cleanSizeName, normalizeSizeName } from "@/lib/sizes";

// Sizes-admin phase: rename + delete for a single Size record.
//
// This lives under /api/sizes/manage/[id] because GET /api/sizes/[id]
// already means "sizes of category [id]" for the product form — reusing
// that path for size-id semantics would be a trap.
//
// Before this phase the edit/delete icons on /admin/sizes were dead
// buttons with no endpoints behind them at all.

async function sizeUsage(sizeId: string) {
  const [variants, productSizes, categorySizes] = await Promise.all([
    db.productVariant.findMany({
      where: { sizeId },
      select: { productId: true },
    }),
    db.productSize.findMany({
      where: { sizeId },
      select: { productId: true },
    }),
    db.categorySize.findMany({
      where: { sizeId },
      select: { categoryId: true },
    }),
  ]);
  const productIds = new Set<string>([
    ...variants.map((v: { productId: string }) => v.productId),
    ...productSizes.map((ps: { productId: string }) => ps.productId),
  ]);
  return { productCount: productIds.size, categoryCount: categorySizes.length };
}

/**
 * Rename a size. Renaming to a name another size already has is NOT a
 * dead end anymore (sizes-usage phase): the 409 carries the conflicting
 * size so the UI can offer merging this size into it instead — the
 * typo-fix flow («XLL» -> «XXL»). The merge itself lives in
 * POST /api/sizes/manage/[id]/merge.
 */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  const { id } = await params;
  try {
    const { name } = await req.json();
    const display = cleanSizeName(String(name ?? ""));
    if (!display) {
      return NextResponse.json(
        { error: "اكتب اسم المقاس" },
        { status: 400 }
      );
    }

    const size = await db.size.findUnique({ where: { id } });
    if (!size) {
      return NextResponse.json(
        { error: "المقاس غير موجود" },
        { status: 404 }
      );
    }

    const key = normalizeSizeName(display);
    if (key !== normalizeSizeName(size.name)) {
      const others = await db.size.findMany({
        where: { id: { not: id } },
        select: { id: true, name: true },
      });
      const conflict = others.find(
        (other: { id: string; name: string }) =>
          normalizeSizeName(other.name) === key
      );
      if (conflict) {
        return NextResponse.json(
          {
            error: `المقاس «${conflict.name}» موجود أصلًا`,
            conflict: { id: conflict.id, name: conflict.name },
          },
          { status: 409 }
        );
      }
    }

    const updated = await db.size.update({
      where: { id },
      data: { name: display },
    });
    // Keep the legacy ProductSize name snapshots in sync; variants
    // reference the size by id, and order items keep their historical
    // string snapshot untouched.
    await db.productSize.updateMany({
      where: { sizeId: id },
      data: { name: display },
    });

    return NextResponse.json({
      message: "تم تعديل المقاس.",
      size: { id: updated.id, name: updated.name },
    });
  } catch (error) {
    console.error("[SIZE_PATCH]", error);
    return NextResponse.json(
      { error: "حدث خطأ أثناء تعديل المقاس" },
      { status: 500 }
    );
  }
}

/**
 * Delete a size. A size that products actually offer can never be
 * deleted (it would silently strip size options/stock rows from those
 * products) — the admin is told how many products use it. A size linked
 * only to categories is deleted together with those links.
 */
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  const { id } = await params;
  try {
    const size = await db.size.findUnique({ where: { id } });
    if (!size) {
      return NextResponse.json(
        { error: "المقاس غير موجود" },
        { status: 404 }
      );
    }

    const { productCount, categoryCount } = await sizeUsage(id);
    if (productCount > 0) {
      return NextResponse.json(
        {
          error: `مينفعش تحذف مقاس «${size.name}» لأنه مستخدم في ${productCount} منتج. شيله من المنتجات دي الأول.`,
          productCount,
        },
        { status: 409 }
      );
    }

    await db.categorySize.deleteMany({ where: { sizeId: id } });
    await db.size.delete({ where: { id } });

    return NextResponse.json({
      message:
        categoryCount > 0
          ? `تم حذف مقاس «${size.name}» وفك ارتباطه بالتصنيفات.`
          : `تم حذف مقاس «${size.name}».`,
    });
  } catch (error) {
    console.error("[SIZE_DELETE]", error);
    return NextResponse.json(
      { error: "حدث خطأ أثناء حذف المقاس" },
      { status: 500 }
    );
  }
}
