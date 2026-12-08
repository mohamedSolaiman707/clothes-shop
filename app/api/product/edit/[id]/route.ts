import { db } from "@/lib/db";

import { NextResponse } from "next/server";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { auth } from "@clerk/nextjs";
import { s3Client } from "@/lib/s3";
import { DEFAULT_COLOR } from "@/lib/variants";

async function uploadFileToS3(file: any, fileName: any) {
  const fileBuffer = file;

  const randomSuffix = Math.random().toString(36).substring(7);

  const params = {
    Bucket: process.env.NEXT_PUBLIC_AWS_S3_BUCKET_NAME,
    Key: `products/${fileName}-${randomSuffix}`,
    Body: fileBuffer,
    ContentType: "image/jpg",
  };

  const command = new PutObjectCommand(params);
  await s3Client.send(command);

  return `/products/${fileName}-${randomSuffix}`;
}

export async function GET(
  req: Request,
  { params }: { params: { id: string } }
) {
  const { id } = params;
  const { userId } = auth();

  try {
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized", status: 401 });
    }

    const product = await db.product.findUnique({
      where: {
        id,
      },
      include: {
        productSizes: true,
        // Phase 1: the edit form needs the current variants to prefill
        // the (color x size) stock table.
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

export async function PUT(
  req: Request,
  { params }: { params: { id: string } }
) {
  const { id } = params;
  const { userId } = auth();

  try {
    const formData = await req.formData();

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized", status: 401 });
    }

    const title = formData.get("name") as string;
    const price = formData.get("price") as string;
    const description = formData.get("description") as string;
    const category = formData.get("category") as string;
    const featured = formData.get("isFeatured");
    const discount = formData.get("discount") as number | null;
    const isFeaturedBoolean = featured === "on";
    const files = formData.getAll("image");
    const fileNames: string[] = [];

    if (!files) {
      return NextResponse.json({ error: "File is required" }, { status: 400 });
    }

    const sizes = JSON.parse(formData.get("productSizes") as string) as {
      sizeId: string;
      name: string;
    }[];

    // Phase 1: colors + variants are optional in the payload — when they
    // are absent (older form), existing colors/variants are left untouched.
    const colorsRaw = formData.get("colors") as string | null;
    const variantsRaw = formData.get("variants") as string | null;
    const submittedColors: string[] | null =
      colorsRaw !== null
        ? (JSON.parse(colorsRaw) as string[])
            .map((c) => String(c).trim())
            .filter((c) => c.length > 0)
        : null;
    const submittedVariants: {
      color: string;
      sizeId: string;
      sku?: string;
      price?: number;
      stock: number;
    }[] | null = variantsRaw !== null ? JSON.parse(variantsRaw) : null;

    const convPirce = +price;

    // Phase 1 fix (within the edit flow): sync product sizes properly.
    // The previous code re-created a ProductSize row for every submitted
    // size on every edit, duplicating rows. Now: delete rows for sizes
    // that were deselected, create rows only for newly selected sizes.
    const existingProductSizes = await db.productSize.findMany({
      where: {
        productId: id,
      },
      select: {
        id: true,
        sizeId: true,
      },
    });
    const submittedSizeIds = new Set(sizes.map((s) => s.sizeId));
    const existingSizeIds = new Set(
      existingProductSizes.map((s) => s.sizeId)
    );

    const sizesToDelete = existingProductSizes.filter(
      (s) => !submittedSizeIds.has(s.sizeId)
    );
    if (sizesToDelete.length > 0) {
      await db.productSize.deleteMany({
        where: {
          id: { in: sizesToDelete.map((s) => s.id) },
        },
      });
    }
    const sizesToCreate = sizes.filter((s) => !existingSizeIds.has(s.sizeId));

    // Phase 1: validate variants on the server before touching the DB.
    let cleanVariants: {
      color: string;
      sizeId: string;
      sku?: string;
      price?: number;
      stock: number;
    }[] | null = null;
    if (submittedVariants !== null) {
      const allowedColors =
        submittedColors && submittedColors.length > 0
          ? submittedColors
          : [DEFAULT_COLOR];
      cleanVariants = [];
      for (const v of submittedVariants) {
        const stock = Number(v?.stock);
        const variantPrice =
          v?.price === undefined || v?.price === null
            ? undefined
            : Number(v.price);
        if (
          !v ||
          !allowedColors.includes(String(v.color)) ||
          !submittedSizeIds.has(String(v.sizeId)) ||
          !Number.isInteger(stock) ||
          stock < 0 ||
          (variantPrice !== undefined &&
            (Number.isNaN(variantPrice) || variantPrice <= 0))
        ) {
          return NextResponse.json(
            { error: "Invalid variant data." },
            { status: 400 }
          );
        }
        cleanVariants.push({
          color: String(v.color),
          sizeId: String(v.sizeId),
          sku: v.sku ? String(v.sku).trim() || undefined : undefined,
          price: variantPrice,
          stock,
        });
      }
    }

    let priceDiscount: number = 0;

    if (discount !== null && discount > 0) {
      const mathDiscount = (discount / 100) * +price;
      priceDiscount = +price - mathDiscount;
    }

    const updateData: {
      title: string;
      price: number;
      description: string;
      featured: boolean;
      category: string;
      finalPrice: number;
      discount?: number;
      imageURLs?: string[];
      colors?: string[];

      productSizes?: {
        create: {
          size: { connect: { id: string } };
          name: string;
        }[];
      };
    } = {
      featured: isFeaturedBoolean,
      title,
      price: convPirce,
      description,
      category,
      finalPrice: priceDiscount,
      productSizes: {
        create: sizesToCreate.map((size: any) => ({
          size: { connect: { id: size.sizeId } },
          name: size.name,
        })),
      },
    };

    if (submittedColors !== null) {
      updateData.colors = submittedColors;
    }

    if (discount !== null && discount > 0) {
      updateData.discount = +discount;
    }

    if (files) {
      for (const file of Array.from(files)) {
        if (file instanceof File && file.name) {
          const buffer = Buffer.from(await file.arrayBuffer());
          const fileName = await uploadFileToS3(buffer, file.name);
          updateData.imageURLs = fileNames;
          fileNames.push(fileName);
        }
      }
    }

    const product = await db.product.update({
      where: {
        id: id,
      },
      data: updateData,
    });

    // Phase 1: replace the variant set with the submitted one (the form
    // always submits the full combination table for the product).
    if (cleanVariants !== null) {
      await db.productVariant.deleteMany({
        where: {
          productId: id,
        },
      });
      for (const v of cleanVariants) {
        await db.productVariant.create({
          data: {
            product: { connect: { id } },
            size: { connect: { id: v.sizeId } },
            color: v.color,
            sku: v.sku,
            price: v.price,
            stock: v.stock,
          },
        });
      }
    }

    return NextResponse.json({ product, msg: "Successful edit product" });
  } catch (error) {
    return NextResponse.json({ error: "Error updating task", status: 500 });
  }
}
