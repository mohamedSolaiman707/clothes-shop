import { db } from "@/lib/db";
import { s3Client } from "@/lib/s3";
import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";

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

    return NextResponse.json(product);
  } catch (error) {
    return NextResponse.json({ error: "Error getting product", status: 500 });
  }
}
