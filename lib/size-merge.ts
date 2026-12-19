import { db } from "@/lib/db";
import { refreshProductsScaleFields } from "@/lib/catalog-counters-server";
import { revalidateProduct } from "@/lib/revalidate-catalog";

// Sizes-usage phase: the single safe "fold one Size record into another"
// routine, shared by:
// - POST /api/sizes/merge-duplicates (historical duplicate cleanup), and
// - POST /api/sizes/manage/[id]/merge (rename-into-existing: e.g. the
//   typo size «XLL» renamed to «XXL» merges into the real XXL instead of
//   hitting a dead-end duplicate rejection).
//
// Every reference to the source size is repointed to the target before
// the source record is deleted:
// - CategorySize / ProductSize join rows: repointed, or deleted when the
//   target is already linked to that category/product (ProductSize name
//   snapshots are updated to the target name).
// - ProductVariant rows: repointed — unless the same product+color
//   already has a target-size variant (@@unique [productId, color,
//   sizeId]), in which case the two variants fold into one: stock is
//   summed (same physical size), a missing price/SKU is inherited from
//   the source variant, order items pointing at the source variant are
//   repointed to the survivor (so cancelling an old order restores stock
//   into the right row), and the source variant is deleted.
// - OrderItem.size is a string snapshot and is never touched.
//
// Steps are sequential and each is safe to redo: if a request dies
// halfway, running the merge again simply finishes the job (the source
// record is deleted last). No createMany/skipDuplicates anywhere
// (unsupported on MongoDB).

export type SizeMergeResult = {
  /** Variant rows folded into an existing target variant. */
  mergedVariants: number;
};

/**
 * Merge `sourceId` into `targetId` and delete the source Size record.
 * `targetName` is the surviving size's display name, used to refresh the
 * legacy ProductSize name snapshots. Caller must have verified both
 * records exist and are different.
 */
export async function mergeSizeInto(
  sourceId: string,
  targetId: string,
  targetName: string
): Promise<SizeMergeResult> {
  let mergedVariants = 0;

  // --- Category links ---------------------------------------------------
  const categoryLinks = await db.categorySize.findMany({
    where: { sizeId: sourceId },
  });
  for (const link of categoryLinks) {
    const alreadyLinked = await db.categorySize.findFirst({
      where: { categoryId: link.categoryId, sizeId: targetId },
    });
    if (alreadyLinked) {
      await db.categorySize.delete({ where: { id: link.id } });
    } else {
      await db.categorySize.update({
        where: { id: link.id },
        data: { sizeId: targetId },
      });
    }
  }

  // --- Legacy product-size links ----------------------------------------
  const productLinks = await db.productSize.findMany({
    where: { sizeId: sourceId },
  });
  for (const link of productLinks) {
    const alreadyLinked = await db.productSize.findFirst({
      where: { productId: link.productId, sizeId: targetId },
    });
    if (alreadyLinked) {
      await db.productSize.delete({ where: { id: link.id } });
    } else {
      await db.productSize.update({
        where: { id: link.id },
        data: { sizeId: targetId, name: targetName },
      });
    }
  }

  // --- Variants (color x size stock rows) -------------------------------
  const variants = await db.productVariant.findMany({
    where: { sizeId: sourceId },
  });
  for (const variant of variants) {
    const survivor = await db.productVariant.findFirst({
      where: {
        productId: variant.productId,
        color: variant.color,
        sizeId: targetId,
      },
    });
    if (!survivor) {
      await db.productVariant.update({
        where: { id: variant.id },
        data: { sizeId: targetId },
      });
      continue;
    }
    // Same product + color already offers the target size: fold the
    // source variant into it.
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
    // Keep order history pointing at a live variant so cancelling an
    // old order restores stock into the surviving row.
    await db.orderItem.updateMany({
      where: { variantId: variant.id },
      data: { variantId: survivor.id },
    });
    await db.productVariant.delete({ where: { id: variant.id } });
    mergedVariants += 1;
  }

  await db.size.delete({ where: { id: sourceId } });

  // ZOMA scale: affected products get fresh displayPrice/inStock
  // and precise cache invalidation (size names ride the core read).
  const affectedIds = Array.from(
    new Set([
      ...productLinks.map((link: { productId: string }) => link.productId),
      ...variants.map((variant: { productId: string }) => variant.productId),
    ])
  );
  await refreshProductsScaleFields(affectedIds);
  for (const productId of affectedIds) revalidateProduct(productId);

  return { mergedVariants };
}
