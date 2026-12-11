import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { groupDuplicateSizes } from "@/lib/sizes";
import { mergeSizeInto } from "@/lib/size-merge";

// Sizes-admin phase: one-click cleanup of historical duplicate Size
// records (the live store had XL twice among 14 sizes, created before
// duplicate prevention existed in POST /api/sizes).
//
// For every normalized-name group with more than one record, one
// canonical record survives (most referenced, then oldest) and each
// duplicate is folded into it via mergeSizeInto (lib/size-merge.ts —
// the same routine the rename-into-existing merge uses): category/
// product links and variant stock rows are repointed or folded, order
// items keep pointing at a live variant, and the duplicate record is
// deleted last, so re-running after a partial failure simply finishes
// the job (idempotent — a second run after success reports 0).

export async function POST() {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  try {
    const sizes = await db.size.findMany({
      include: {
        _count: {
          select: { variants: true, productSizes: true, categorySizes: true },
        },
      },
    });

    const groups = groupDuplicateSizes(
      sizes.map(
        (size: {
          id: string;
          name: string;
          createdAt: Date;
          _count: {
            variants: number;
            productSizes: number;
            categorySizes: number;
          };
        }) => ({
        id: size.id,
        name: size.name,
        createdAt: size.createdAt,
        referenceCount:
          size._count.variants +
          size._count.productSizes +
          size._count.categorySizes,
        })
      )
    );

    let mergedSizes = 0;
    let mergedVariants = 0;
    const mergedNames: string[] = [];

    for (const group of groups) {
      mergedNames.push(group.canonical.name);
      for (const duplicate of group.duplicates) {
        const result = await mergeSizeInto(
          duplicate.id,
          group.canonical.id,
          group.canonical.name
        );
        mergedVariants += result.mergedVariants;
        mergedSizes += 1;
      }
    }

    return NextResponse.json({
      message:
        mergedSizes === 0
          ? "مفيش مقاسات مكررة — كل مقاس موجود مرة واحدة."
          : `تم دمج ${mergedSizes} مقاس مكرر (${mergedNames.join("، ")}) في النسخة الأصلية.`,
      mergedSizes,
      mergedVariants,
      mergedNames,
    });
  } catch (error) {
    console.error("[SIZES_MERGE_DUPLICATES]", error);
    return NextResponse.json(
      { error: "حدث خطأ أثناء دمج المقاسات المكررة" },
      { status: 500 }
    );
  }
}
