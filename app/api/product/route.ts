import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { auth } from "@clerk/nextjs";
import { s3Client } from "@/lib/s3";
import { DEFAULT_COLOR } from "@/lib/variants";
import { coerceImageColor } from "@/lib/images";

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

export async function POST(req: Request) {
  const { userId } = auth();

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized", status: 401 });
  }

  try {
    const formData = await req.formData();
    const files = formData.getAll("files");

    const fileNames: string[] = [];
    if (!files) {
      return NextResponse.json({ error: "File is required" }, { status: 400 });
    }

    if (files) {
      for (const file of Array.from(files)) {
        if (file instanceof File) {
          const buffer = Buffer.from(await file.arrayBuffer());
          const fileName = await uploadFileToS3(buffer, file.name);
          fileNames.push(fileName);
        }
      }
    }

    const requestData = formData.get("requestData") as string;
    const productInfo = JSON.parse(requestData);

    const {
      title,
      description,
      price,
      featured,
      category,
      sizes,
      categoryId,
      discount,
      colors,
      variants,
      imageColors,
    } = productInfo;

    if (
      !title ||
      title.length < 4 ||
      !description ||
      description.length < 4 ||
      !price ||
      !fileNames ||
      !category
    ) {
      return NextResponse.json(
        { error: "Missing required fields." },
        { status: 400 }
      );
    }

    // Phase 1: validate colors + variants on the server (never trust the
    // browser). Every variant must reference one of the selected sizes, use
    // one of the product colors (or the implicit default color when the
    // admin entered none), and carry a non-negative integer stock and a
    // positive price override when one is given.
    const cleanColors: string[] = Array.isArray(colors)
      ? colors
          .map((c: any) => String(c).trim())
          .filter((c: string) => c.length > 0)
      : [];
    const allowedColors =
      cleanColors.length > 0 ? cleanColors : [DEFAULT_COLOR];
    const selectedSizeIds = new Set(
      (Array.isArray(sizes) ? sizes : []).map((s: any) => s.id)
    );

    const cleanVariants: {
      color: string;
      sizeId: string;
      sku?: string;
      price?: number;
      stock: number;
    }[] = [];
    if (variants !== undefined && !Array.isArray(variants)) {
      return NextResponse.json(
        { error: "Invalid variants." },
        { status: 400 }
      );
    }
    for (const v of Array.isArray(variants) ? variants : []) {
      const stock = Number(v?.stock);
      const variantPrice =
        v?.price === undefined || v?.price === null || v?.price === ""
          ? undefined
          : Number(v.price);
      if (
        !v ||
        !allowedColors.includes(String(v.color)) ||
        !selectedSizeIds.has(String(v.sizeId)) ||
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
    // One row per (color x size) combination.
    const seenCombos = new Set(
      cleanVariants.map((v) => `${v.color}::${v.sizeId}`)
    );
    if (seenCombos.size !== cleanVariants.length) {
      return NextResponse.json(
        { error: "Duplicate variant combination." },
        { status: 400 }
      );
    }

    // Per-color images: imageColors[i] tags the i-th uploaded file. A tag
    // is kept only when it names one of the product's declared colors —
    // anything else is coerced to null (generic image). Coercion (rather
    // than rejection) is deliberate: the files are already on S3 at this
    // point, and a mistagged photo must never vanish from the gallery.
    const cleanImageColors = fileNames.map((_, i) =>
      coerceImageColor(
        Array.isArray(imageColors) ? imageColors[i] : null,
        cleanColors
      )
    );

    let priceDiscount: number = 0;
    if (discount > 0) {
      const mathDiscount = (discount / 100) * +price;
      priceDiscount = +price - mathDiscount;
    }

    const product = await db?.product.create({
      data: {
        title,
        description,
        price,
        featured,
        imageURLs: fileNames,
        images: fileNames.map((url, i) => ({
          url,
          color: cleanImageColors[i],
        })),
        category,
        categoryId,
        discount,
        finalPrice: priceDiscount,
        colors: cleanColors,
        productSizes: {
          create: sizes.map((size: any) => ({
            size: { connect: { id: size.id } },
            name: size.name,
          })),
        },
        variants: {
          create: cleanVariants.map((v) => ({
            size: { connect: { id: v.sizeId } },
            color: v.color,
            sku: v.sku,
            price: v.price,
            stock: v.stock,
          })),
        },
      },
      include: {
        variants: true,
      },
    });
    return NextResponse.json({ msg: "Successful create product", product });
  } catch (error) {
    return NextResponse.json({ error: "Error uploading file" });
  }
}

export async function GET(req: Request) {
  try {
    // Design phase: include variants (stock per combination) so storefront
    // product cards can render color dots and the sold-out badge. Additive
    // only — existing consumers (admin tables) ignore the extra field.
    const tasks = await db.product.findMany({
      include: {
        variants: true,
      },
    });
    return NextResponse.json(tasks);
  } catch (error) {
    return NextResponse.json({ error: "Error getting products", status: 500 });
  }
}
