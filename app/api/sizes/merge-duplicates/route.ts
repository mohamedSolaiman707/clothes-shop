import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { groupDuplicateSizes } from "@/lib/sizes";

// Sizes-admin phase: one-click cleanup of historical duplicate Size
// records (the live store had XL twice among 14 sizes, created before
// duplicate prevention existed in POST /api/sizes).
//
// For every normalized-name group with more than one record, one
// canonical record survives (most referenced, then oldest) and every
// reference to a duplicate is repointed to it before the duplicate is
// deleted:
// - CategorySize / ProductSize join rows: repointed, or deleted when the
//   canonical is already linked to that category/product.
// - ProductVariant rows: repointed — unless the same product+color
//   already has a canonical-size variant (@@unique [productId, color,
//   sizeId]), in which case the two variants are folded into one: stock
//   is summed (it is the same physical size), a missing price/SKU is
//   inherited from the duplicate, order items pointing at the duplicate
//   variant are repointed to the survivor (so a later cancellation
//   restores stock into the right row), and the duplicate variant is
//   deleted.
// - OrderItem.size is a string snapshot and is never touched.
//
// The steps are sequential and each is safe to redo: if the request dies
// halfway, running the tool again simply finishes the job (idempotent —
// a second run after a successful merge reports 0). No
// createMany/skipDuplicates anywhere (unsupported on MongoDB).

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
      const canonicalId = group.canonical.id;
      mergedNames.push(group.canonical.name);

      for (const duplicate of group.duplicates) {
        // --- Category links -------------------------------------------
        const categoryLinks = await db.categorySize.findMany({
          where: { sizeId: duplicate.id },
        });
        for (const link of categoryLinks) {
          const alreadyLinked = await db.categorySize.findFirst({
            where: { categoryId: link.categoryId, sizeId: canonicalId },
          });
          if (alreadyLinked) {
            await db.categorySize.delete({ where: { id: link.id } });
          } else {
            await db.categorySize.update({
              where: { id: link.id },
              data: { sizeId: canonicalId },
            });
          }
        }

        // --- Legacy product-size links --------------------------------
        const productLinks = await db.productSize.findMany({
          where: { sizeId: duplicate.id },
        });
        for (const link of productLinks) {
          const alreadyLinked = await db.productSize.findFirst({
            where: { productId: link.productId, sizeId: canonicalId },
          });
          if (alreadyLinked) {
            await db.productSize.delete({ where: { id: link.id } });
          } else {
            await db.productSize.update({
              where: { id: link.id },
              data: { sizeId: canonicalId, name: group.canonical.name },
            });
          }
        }

        // --- Variants (color x size stock rows) -----------------------
        const variants = await db.productVariant.findMany({
          where: { sizeId: duplicate.id },
        });
        for (const variant of variants) {
          const survivor = await db.productVariant.findFirst({
            where: {
              productId: variant.productId,
              color: variant.color,
              sizeId: canonicalId,
            },
          });
          if (!survivor) {
            await db.productVariant.update({
              where: { id: variant.id },
              data: { sizeId: canonicalId },
            });
            continue;
          }
          // Same product + color already offers the canonical size: fold
          // the duplicate variant into it.
          await db.productVariant.update({
            where: { id: survivor.id },
            data: {
              stock: { increment: variant.stock },
              ...(survivor.price == null && variant.price != null
                ? { price: variant.price }
                : {}),
              ...(!survivor.sku && variant.sku ? { sku: variant.sku } : {}),
            },
          });
          // Keep order history pointing at a live variant so cancelling
          // an old order restores stock into the surviving row.
          await db.orderItem.updateMany({
            where: { variantId: variant.id },
            data: { variantId: survivor.id },
          });
          await db.productVariant.delete({ where: { id: variant.id } });
          mergedVariants += 1;
        }

        await db.size.delete({ where: { id: duplicate.id } });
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
