import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import {
  cleanSizeName,
  compareSizeNames,
  normalizeSizeName,
} from "@/lib/sizes";

// Sizes-admin phase.
//
// POST is the ONLY size-creation path in the store (admin "add sizes to a
// category" form). It used to create a brand-new Size row on every submit,
// which is how the live store accumulated 14 sizes with XL twice. Now:
// - a size whose normalized name already exists is NEVER duplicated: the
//   existing record is linked to the category instead;
// - a size already linked to this category is skipped, and a submission
//   that adds nothing is rejected with a clear Arabic message
//   («المقاس ده موجود أصلًا»);
// - duplicates inside one submission collapse to one.
// There is no @unique on Size.name yet (existing duplicates would break
// db push); the admin merge tool cleans history first — see lib/sizes.ts.

export async function POST(req: Request) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  try {
    const { categoryId, sizes } = await req.json();

    if (!categoryId || !Array.isArray(sizes)) {
      return NextResponse.json(
        { error: "بيانات غير صالحة" },
        { status: 400 }
      );
    }

    // Clean + dedupe the submission itself ("XL", " xl " -> one XL).
    const submitted = new Map<string, string>(); // normalized -> display
    for (const raw of sizes) {
      const display = cleanSizeName(String(raw ?? ""));
      if (!display) continue;
      const key = normalizeSizeName(display);
      if (!submitted.has(key)) submitted.set(key, display);
    }
    if (submitted.size === 0) {
      return NextResponse.json(
        { error: "يجب إضافة مقاس واحد على الأقل" },
        { status: 400 }
      );
    }

    const category = await db.category.findUnique({
      where: { id: categoryId },
      include: { categorySizes: { include: { size: true } } },
    });
    if (!category) {
      return NextResponse.json(
        { error: "التصنيف غير موجود" },
        { status: 404 }
      );
    }

    const linkedKeys = new Set(
      category.categorySizes.map((cs: { size: { name: string } }) =>
        normalizeSizeName(cs.size.name)
      )
    );

    // Every existing size, keyed by normalized name. If historical
    // duplicates exist, prefer the oldest record as the one to link
    // (the merge tool will fold the rest into the canonical later).
    const existing = await db.size.findMany({
      orderBy: { createdAt: "asc" },
    });
    const existingByKey = new Map<string, (typeof existing)[number]>();
    for (const size of existing) {
      const key = normalizeSizeName(size.name);
      if (!existingByKey.has(key)) existingByKey.set(key, size);
    }

    const created: string[] = [];
    const linked: string[] = [];
    const skipped: string[] = [];

    for (const [key, display] of Array.from(submitted.entries())) {
      if (linkedKeys.has(key)) {
        skipped.push(display);
        continue;
      }
      let size = existingByKey.get(key);
      if (!size) {
        size = await db.size.create({ data: { name: display } });
        existingByKey.set(key, size);
        created.push(display);
      } else {
        linked.push(size.name);
      }
      await db.categorySize.create({
        data: { categoryId, sizeId: size.id },
      });
      linkedKeys.add(key);
    }

    if (created.length === 0 && linked.length === 0) {
      return NextResponse.json(
        {
          error:
            skipped.length === 1
              ? `المقاس «${skipped[0]}» موجود أصلًا في التصنيف ده`
              : "المقاسات دي موجودة أصلًا في التصنيف ده",
          skipped,
        },
        { status: 409 }
      );
    }

    return NextResponse.json({
      message: "تمت إضافة المقاسات للتصنيف.",
      created,
      linked,
      skipped,
    });
  } catch (error) {
    console.error("[SIZES_POST]", error);
    return NextResponse.json(
      { error: "حدث خطأ أثناء إضافة المقاسات" },
      { status: 500 }
    );
  }
}

export async function GET() {
  try {
    const sizes = await db.size.findMany({
      include: {
        variants: { select: { productId: true } },
        productSizes: { select: { productId: true } },
        categorySizes: { select: { categoryId: true } },
      },
    });

    type SizeWithRelations = {
      id: string;
      name: string;
      createdAt: Date;
      variants: { productId: string }[];
      productSizes: { productId: string }[];
      categorySizes: { categoryId: string }[];
    };
    type SizeUsageRow = {
      id: string;
      name: string;
      createdAt: Date;
      productCount: number;
      categoryCount: number;
      referenceCount: number;
    };
    const withUsage: SizeUsageRow[] = sizes.map(
      (size: SizeWithRelations): SizeUsageRow => {
      const productIds = new Set<string>([
        ...size.variants.map((v: { productId: string }) => v.productId),
        ...size.productSizes.map(
          (ps: { productId: string }) => ps.productId
        ),
      ]);
      return {
        id: size.id,
        name: size.name,
        createdAt: size.createdAt,
        // «مستخدم في»: distinct products offering this size (variant rows
        // and/or legacy productSizes rows).
        productCount: productIds.size,
        categoryCount: size.categorySizes.length,
        referenceCount:
          size.variants.length +
          size.productSizes.length +
          size.categorySizes.length,
        };
      }
    );

    withUsage.sort((a, b) => compareSizeNames(a.name, b.name));
    return NextResponse.json(withUsage);
  } catch (error) {
    console.error("[SIZES_GET]", error);
    return NextResponse.json(
      { error: "حدث خطأ أثناء جلب المقاسات" },
      { status: 500 }
    );
  }
}
