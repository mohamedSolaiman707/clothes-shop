import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { mergeSizeInto } from "@/lib/size-merge";

// Sizes-usage phase: merge ONE size into another — the rename-into-
// existing flow. Renaming the typo size «XLL» to «XXL» used to hit a
// dead-end duplicate rejection; now the UI offers a merge and this
// endpoint folds XLL into the real XXL with the exact same safe routine
// as the merge-duplicates tool (lib/size-merge.ts): category/product
// links repointed, variant rows folded with stock summed on collision,
// price/SKU inherited, order items repointed, source record deleted
// last — so a retry after a partial failure finishes the job, and a
// retry after success finds the source gone and says so instead of
// erroring cryptically.
//
// The two sizes deliberately do NOT need the same normalized name:
// XLL and XXL are different names, that is the whole point. This is an
// explicit, admin-confirmed action, guarded like every sizes mutation.
// No createMany/skipDuplicates (unsupported on MongoDB).

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  const { id: sourceId } = await params;
  try {
    const { targetId } = await req.json();
    if (!targetId || typeof targetId !== "string") {
      return NextResponse.json(
        { error: "بيانات غير صالحة" },
        { status: 400 }
      );
    }
    if (targetId === sourceId) {
      return NextResponse.json(
        { error: "مينفعش تدمج المقاس في نفسه" },
        { status: 400 }
      );
    }

    const [source, target] = await Promise.all([
      db.size.findUnique({ where: { id: sourceId } }),
      db.size.findUnique({ where: { id: targetId } }),
    ]);
    if (!source) {
      return NextResponse.json(
        { error: "المقاس غير موجود — يمكن اتدمج أو اتحذف قبل كده" },
        { status: 404 }
      );
    }
    if (!target) {
      return NextResponse.json(
        { error: "المقاس اللي هتدمج فيه غير موجود" },
        { status: 404 }
      );
    }

    const { mergedVariants } = await mergeSizeInto(
      source.id,
      target.id,
      target.name
    );

    return NextResponse.json({
      message: `تم دمج مقاس «${source.name}» في «${target.name}» — المنتجات والمخزون اتنقلوا و«${source.name}» اتمسح.`,
      mergedVariants,
      size: { id: target.id, name: target.name },
    });
  } catch (error) {
    console.error("[SIZE_MERGE]", error);
    return NextResponse.json(
      { error: "حدث خطأ أثناء دمج المقاس" },
      { status: 500 }
    );
  }
}
