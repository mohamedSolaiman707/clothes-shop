import { db } from "@/lib/db";
import { s3Client } from "@/lib/s3";
import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { getProductDisplayExtrasServer } from "@/lib/server-data";
import { deleteStoredObjectBestEffort } from "@/lib/s3-upload";

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  // Phase 4: deleting products is admin-only (publicMetadata check).
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  try {
    const productSizes = await db.productSize.findMany({
      where: {
        productId: id,
      },
    });

    // Phase 1: remove the product's variants together with its sizes.
    await db.productVariant.deleteMany({
      where: {
        productId: id,
      },
    });

    const orderItems = await db.orderItem.findMany({
      where: {
        productId: id,
      },
    });

    await Promise.all(
      orderItems.map(async (orderItem) => {
        await db.orderItem.delete({
          where: {
            id: orderItem.id,
          },
        });
      })
    );

    await Promise.all(
      productSizes.map(async (productSize) => {
        await db.productSize.delete({
          where: {
            id: productSize.id,
          },
        });
      })
    );

    const product = await db.product.findUnique({
      where: {
        id,
      },
    });

    const imageKey = product?.imageURLs;
    // Creative-display phase: the video + editorial images are this
    // product's own S3 objects too — collect them before the row goes.
    // (completeLookIds pointing AT this product from other products are
    // dropped at read time; editorial blocks are embedded and die with
    // the row.)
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

    const task = await db.product.delete({
      where: {
        id,
      },
    });

    const bucketName = process.env.NEXT_PUBLIC_AWS_S3_BUCKET_NAME;

    if (imageKey) {
      for (const image of Array.from(imageKey)) {
        const s3Key = image.slice(1);

        const deleteCommand = new DeleteObjectCommand({
          Bucket: bucketName,
          Key: s3Key,
        });
        await s3Client.send(deleteCommand);
      }
    }

    for (const path of creativePaths) {
      await deleteStoredObjectBestEffort(path);
    }

    return NextResponse.json({});
  } catch (error) {
    return NextResponse.json({ error: "Error deleting task", status: 500 });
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

    if (!product) return NextResponse.json(product);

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
    return NextResponse.json({ error: "Error getting product", status: 500 });
  }
}
