import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { getProductDisplayExtrasServer } from "@/lib/server-data";
import { deleteStoredObjectBestEffort } from "@/lib/s3-upload";
import { shouldArchiveProduct } from "@/lib/hardening";
import { revalidateProduct } from "@/lib/revalidate-catalog";

// Hardening phase: deleting a product that has order items or reviews
// ARCHIVES it instead of hard-deleting — order/review history must
// never be destroyed (the old flow deleted the order items too).
// Archived products vanish from the storefront/search/sitemap and
// their page 404s; the admin list shows them with a restore action.
// Only a never-sold, never-reviewed product is hard-deleted.
export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  // Phase 4: deleting products is admin-only (publicMetadata check).
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  try {
    const product = await db.product.findUnique({ where: { id } });
    if (!product) {
      return NextResponse.json(
        { error: "المنتج غير موجود" },
        { status: 404 }
      );
    }

    const [orderItemCount, reviewCount] = await Promise.all([
      db.orderItem.count({ where: { productId: id } }),
      (db as unknown as {
        review: { count: (args: unknown) => Promise<number> };
      }).review
        .count({ where: { productId: id } })
        .catch(() => 0),
    ]);

    if (shouldArchiveProduct({ orderItems: orderItemCount, reviews: reviewCount })) {
      const alreadyArchived = Boolean(
        (product as { archivedAt?: Date | null }).archivedAt
      );
      if (!alreadyArchived) {
        await db.product.update({
          where: { id },
          data: { archivedAt: new Date() } as never,
        });
      }
      revalidateProduct(id);
      return NextResponse.json({
        archived: true,
        alreadyArchived,
        id,
        message:
          "المنتج ده اتباع أو عليه تقييمات قبل كده، فاتأرشف بدل ما يتمسح نهائيًا عشان سجل الطلبات يفضل سليم. تقدر ترجّعه من قائمة المنتجات.",
      });
    }

    // Never sold / never reviewed: hard delete is safe. Creative
    // paths (video + editorial images) are this product's own S3
    // objects — collect them before the row goes.
    const creativePaths: string[] = [
      ...(((product as any)?.videoUrl
        ? [(product as any).videoUrl]
        : []) as string[]),
      ...((((product as any)?.editorialBlocks ?? []) as {
        imageUrl?: string | null;
      }[])
        .map((block) => block.imageUrl)
        .filter(Boolean) as string[]),
    ];
    const imagePaths: string[] = (product.imageURLs ?? []) as string[];

    await db.productVariant.deleteMany({ where: { productId: id } });
    await db.productSize.deleteMany({ where: { productId: id } });
    await db.product.delete({ where: { id } });

    // Best-effort S3 cleanup of OUR stored objects only
    // ("/products/…" paths) — external/legacy URLs are never touched.
    for (const path of [...imagePaths, ...creativePaths]) {
      await deleteStoredObjectBestEffort(path);
    }

    revalidateProduct(id);
    return NextResponse.json({ archived: false, deleted: true, id });
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "product_delete_failed",
        productId: id,
        error: error instanceof Error ? error.message : String(error),
      })
    );
    return NextResponse.json(
      { error: "حدث خطأ أثناء حذف المنتج." },
      { status: 500 }
    );
  }
}

// Hardening phase: restore an archived product (admin-only).
// PATCH { action: "restore" } clears archivedAt.
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  const body = await req.json().catch(() => null);
  if (body?.action !== "restore") {
    return NextResponse.json({ error: "إجراء غير صالح" }, { status: 400 });
  }
  try {
    const product = await db.product.update({
      where: { id },
      data: { archivedAt: null } as never,
    });
    revalidateProduct(id);
    return NextResponse.json({ restored: true, id: product.id });
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "product_restore_failed",
        productId: id,
        error: error instanceof Error ? error.message : String(error),
      })
    );
    return NextResponse.json(
      { error: "حدث خطأ أثناء استرجاع المنتج." },
      { status: 500 }
    );
  }
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const product = await db.product.findUnique({
      where: {
        id,
      },
      include: {
        productSizes: true,
        // Phase 1: variants with their size, so the storefront can offer
        // color x size selection with per-combination stock. Legacy
        // products simply return an empty variants list here.
        variants: {
          include: {
            size: true,
          },
        },
      },
    });

    if (!product) {
      return NextResponse.json(
        { error: "المنتج غير موجود" },
        { status: 404 }
      );
    }
    // Hardening: archived products are gone from the public API.
    if ((product as { archivedAt?: Date | null }).archivedAt) {
      return NextResponse.json(
        { error: "المنتج غير متاح" },
        { status: 404 }
      );
    }

    // Creative-display phase: same resolved extras as getProductServer
    // (completeLook + sizeGuide), additive on the existing shape.
    // videoUrl/modelInfo/completeLookIds/editorialBlocks already ride
    // on the row.
    const extras = await getProductDisplayExtrasServer(
      product as unknown as {
        id: string;
        title?: string;
        category: string;
        categoryId?: string | null;
        completeLookIds?: string[] | null;
      }
    );
    return NextResponse.json({ ...product, ...extras });
  } catch (error) {
    return NextResponse.json({ error: "Error getting product" }, { status: 500 });
  }
}
