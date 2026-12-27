import { db } from "@/lib/db";

import { NextResponse } from "next/server";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { awsS3BucketName, s3Client } from "@/lib/s3";
import { DEFAULT_COLOR } from "@/lib/variants";
import { coerceImageColor } from "@/lib/images";
import { requireAdmin } from "@/lib/admin";
import { planVariantDiff } from "@/lib/hardening";
import { revalidateProduct } from "@/lib/revalidate-catalog";
import { refreshProductScaleFields } from "@/lib/catalog-counters-server";
import {
  BRACKET_PLACEHOLDER_ERROR,
  hasBracketPlaceholder,
} from "@/lib/auto-copy";

async function uploadFileToS3(file: any, fileName: any) {
  const fileBuffer = file;

  const randomSuffix = Math.random().toString(36).substring(7);

  const params = {
    Bucket: awsS3BucketName(),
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
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  // Phase 4: the edit-form data endpoint is admin-only (the public
  // storefront read is /api/product/[id]).
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  try {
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

    if (!product) {
      return NextResponse.json(
        { error: "المنتج غير موجود" },
        { status: 404 }
      );
    }
    return NextResponse.json(product);
  } catch (error) {
    return NextResponse.json({ error: "Error getting product" }, { status: 500 });
  }
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  // Phase 4: editing products is admin-only (publicMetadata check).
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  try {
    const formData = await req.formData();

    const title = formData.get("name") as string;
    const price = formData.get("price") as string;
    const description = formData.get("description") as string;
    if (hasBracketPlaceholder(description)) {
      return NextResponse.json(
        { error: BRACKET_PLACEHOLDER_ERROR },
        { status: 400 }
      );
    }
    const category = formData.get("category") as string;
    // Brands phase: brandId field present ("" = unbranded) updates
    // the assignment; absent (older form) leaves it untouched.
    const brandIdRaw = formData.get("brandId") as string | null;
    let cleanBrandId: string | null | undefined = undefined;
    if (brandIdRaw !== null) {
      if (!brandIdRaw.trim()) {
        cleanBrandId = null;
      } else {
        const brand = await (db as never as {
          brand: { findUnique: (a: unknown) => Promise<{ id: string } | null> };
        }).brand.findUnique({
          where: { id: brandIdRaw.trim() },
          select: { id: true },
        });
        if (!brand) {
          return NextResponse.json(
            { error: "البراند المختار غير موجود" },
            { status: 400 }
          );
        }
        cleanBrandId = brand.id;
      }
    }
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

    // Per-color images: the form submits the images it wants to KEEP as
    // existingImages ([{ url, color }], in display order) plus one color
    // tag per newly uploaded file (newImageColors, aligned with the valid
    // files in submission order). Both fields are optional — when absent
    // (older form), the legacy behavior below applies.
    const existingImagesRaw = formData.get("existingImages") as string | null;
    const newImageColorsRaw = formData.get("newImageColors") as
      | string
      | null;
    const submittedExistingImages: { url: string; color?: string | null }[] | null =
      existingImagesRaw !== null ? JSON.parse(existingImagesRaw) : null;
    const submittedNewImageColors: (string | null)[] | null =
      newImageColorsRaw !== null ? JSON.parse(newImageColorsRaw) : null;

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
      brandId?: string | null;
      finalPrice: number;
      discount?: number;
      imageURLs?: string[];
      images?: { url: string; color: string | null; isAiGenerated?: boolean | null; angle?: string | null; spinOrder?: number | null }[];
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
    if (cleanBrandId !== undefined) {
      updateData.brandId = cleanBrandId;
    }

    if (discount !== null && discount > 0) {
      updateData.discount = +discount;
    }

    // Per-color images: upload the new files first (in submission order),
    // pairing each with its submitted color tag.
    const uploadedImages: { url: string; color: string | null; isAiGenerated?: boolean | null; angle?: string | null; spinOrder?: number | null }[] = [];
    if (files) {
      // Image tags are validated against the colors the product will have
      // after this edit: the submitted list when provided, else the
      // colors already stored on the product.
      const currentProduct = await db.product.findUnique({
        where: { id },
        select: { colors: true, imageURLs: true, images: true },
      });
      const imageAllowedColors =
        submittedColors !== null
          ? submittedColors
          : ((currentProduct?.colors ?? []) as string[]);
      const currentImageURLs = new Set<string>(
        (currentProduct?.imageURLs ?? []) as string[]
      );

      let uploadIndex = 0;
      for (const file of Array.from(files)) {
        if (file instanceof File && file.name) {
          const buffer = Buffer.from(await file.arrayBuffer());
          const fileName = await uploadFileToS3(buffer, file.name);
          fileNames.push(fileName);
          uploadedImages.push({
            url: fileName,
            color: coerceImageColor(
              submittedNewImageColors?.[uploadIndex] ?? null,
              imageAllowedColors
            ),
          });
          uploadIndex++;
        }
      }

      if (submittedExistingImages !== null) {
        // New form: the final gallery is exactly the kept existing images
        // (only URLs that already belong to this product are honored)
        // followed by the newly uploaded ones.
        // AI model-photo phase: kept images retain their stored AI
        // tags (isAiGenerated/angle/spinOrder) by URL — the form only
        // submits url+color, and dropping the tags here would silently
        // break the spin viewer on the next ordinary product edit.
        const storedImageMeta = new Map(
          ((currentProduct?.images ?? []) as {
            url: string;
            isAiGenerated?: boolean | null;
            angle?: string | null;
            spinOrder?: number | null;
          }[]).map((img) => [img.url, img])
        );
        const keptImages = submittedExistingImages
          .filter((img) => img && currentImageURLs.has(String(img.url)))
          .map((img) => {
            const meta = storedImageMeta.get(String(img.url));
            return {
              url: String(img.url),
              color: coerceImageColor(img.color ?? null, imageAllowedColors),
              isAiGenerated: meta?.isAiGenerated ?? null,
              angle: meta?.angle ?? null,
              spinOrder: meta?.spinOrder ?? null,
            };
          });
        const finalImages = [...keptImages, ...uploadedImages];
        updateData.imageURLs = finalImages.map((img) => img.url);
        updateData.images = finalImages;
      } else if (uploadedImages.length > 0) {
        // Legacy form (no existingImages field): uploading files replaces
        // the whole gallery, exactly as before this phase; the replaced
        // images carry no color tags beyond what was submitted.
        updateData.imageURLs = uploadedImages.map((img) => img.url);
        updateData.images = uploadedImages;
      }
      // No kept list and no uploads: imageURLs/images stay untouched.
    }

    const product = await db.product.update({
      where: {
        id: id,
      },
      data: updateData,
    });

    // Hardening: diff-update variants in place, preserving variant
    // IDs (order items / stock alerts / reservations reference
    // variantId — the old delete-all-recreate broke those links on
    // every edit). Matching (color, size) rows update; genuinely new
    // combinations create; removed combinations delete.
    if (cleanVariants !== null) {
      const existingVariants = await db.productVariant.findMany({
        where: { productId: id },
        select: { id: true, color: true, sizeId: true },
      });
      const plan = planVariantDiff(
        existingVariants as Array<{ id: string; color: string; sizeId: string }>,
        cleanVariants
      );
      for (const update of plan.updates) {
        const v = cleanVariants[update.submittedIndex];
        await db.productVariant.update({
          where: { id: update.id },
          data: {
            sku: v.sku ?? null,
            price: v.price ?? null,
            stock: v.stock,
          },
        });
      }
      for (const index of plan.creates) {
        const v = cleanVariants[index];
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
      if (plan.deleteIds.length > 0) {
        await db.productVariant.deleteMany({
          where: { id: { in: plan.deleteIds } },
        });
      }
    }

    await refreshProductScaleFields(id);
    revalidateProduct(id);
    return NextResponse.json({ product, msg: "Successful edit product" });
  } catch (error) {
    return NextResponse.json({ error: "Error updating task" }, { status: 500 });
  }
}
