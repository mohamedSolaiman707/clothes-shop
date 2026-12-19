import { NextResponse } from "next/server";
import { revalidateProduct } from "@/lib/revalidate-catalog";

import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { coerceImageColor, normalizeProductImages } from "@/lib/images";
import { isAiAngle } from "@/lib/ai-model-shared";
import {
  applyAngleTag,
  checkCreativeImageUpload,
  removeAngleTag,
} from "@/lib/creative-display";
import { uploadCreativeFileToS3 } from "@/lib/s3-upload";
import type { ProductImage } from "@/types";

// Creative-display phase: MANUAL angle tagging. The owner produces
// model photos himself (free credits elsewhere, or real photos) and
// tags each with its angle + whether it is AI-generated. Tags write
// the exact same ProductImage fields as an API-approved FASHN frame
// (angle/spinOrder/isAiGenerated), one frame per angle: tagging a new
// image for an angle untags the previous frame (its image stays in
// the gallery). >= 3 tagged angles activate «اسحب للتدوير».
//
// POST   JSON      { imageUrl, angle, isAiGenerated }  tag existing image
// POST   multipart file + angle + isAiGenerated + color?  upload + tag
// DELETE JSON      { imageUrl, isAiGenerated? }  untag (image kept)

async function loadProduct(productId: string) {
  return db.product.findUnique({
    where: { id: productId },
    select: { id: true, colors: true, imageURLs: true, images: true },
  });
}

async function saveImages(productId: string, images: ProductImage[]) {
  await db.product.update({
    where: { id: productId },
    data: {
      images: images.map((img) => ({
        url: img.url,
        color: img.color ?? null,
        isAiGenerated: img.isAiGenerated ?? null,
        angle: img.angle ?? null,
        spinOrder: img.spinOrder ?? null,
      })),
      imageURLs: images.map((img) => img.url),
    },
  });
  revalidateProduct(productId);
  return NextResponse.json({
    images,
    imageURLs: images.map((img) => img.url),
  });
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ productId: string }> }
) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  const { productId } = await params;

  const product = await loadProduct(productId);
  if (!product) {
    return NextResponse.json({ error: "المنتج غير موجود" }, { status: 404 });
  }
  const current = normalizeProductImages(
    product as { imageURLs?: string[]; images?: ProductImage[] }
  );

  const contentType = req.headers.get("content-type") ?? "";

  if (contentType.includes("multipart/form-data")) {
    // Upload a fresh photo, append it to the gallery, tag it.
    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      return NextResponse.json({ error: "طلب غير صالح" }, { status: 400 });
    }
    const file = formData.get("file");
    const angle = formData.get("angle");
    const isAiGenerated = formData.get("isAiGenerated") === "true";
    if (!(file instanceof File) || !file.name) {
      return NextResponse.json(
        { error: "اختر صورة الأول" },
        { status: 400 }
      );
    }
    if (!isAiAngle(angle)) {
      return NextResponse.json({ error: "اختر زاوية صحيحة" }, { status: 400 });
    }
    const check = checkCreativeImageUpload(file);
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: 400 });
    }
    const color = coerceImageColor(
      formData.get("color"),
      (product.colors ?? []) as string[]
    );

    let url: string;
    try {
      url = await uploadCreativeFileToS3({
        buffer: Buffer.from(await file.arrayBuffer()),
        folder: "manual-model",
        baseName: file.name,
        extension: check.extension,
        contentType: check.contentType,
      });
    } catch (error) {
      console.error("[ANGLE_TAG_UPLOAD]", error);
      return NextResponse.json(
        { error: "تعذر رفع الصورة على التخزين، أعد المحاولة" },
        { status: 502 }
      );
    }

    const withNew = [...current, { url, color }];
    const tagged = applyAngleTag(withNew, url, angle, isAiGenerated);
    // tagged cannot be null: the url was just appended.
    return saveImages(productId, tagged ?? withNew);
  }

  // Tag an image already in this product's gallery.
  let body: { imageUrl?: unknown; angle?: unknown; isAiGenerated?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "طلب غير صالح" }, { status: 400 });
  }
  const imageUrl = typeof body.imageUrl === "string" ? body.imageUrl : "";
  if (!isAiAngle(body.angle)) {
    return NextResponse.json({ error: "اختر زاوية صحيحة" }, { status: 400 });
  }
  const tagged = applyAngleTag(
    current,
    imageUrl,
    body.angle,
    body.isAiGenerated === true
  );
  if (!tagged) {
    return NextResponse.json(
      { error: "الصورة دي مش من صور المنتج" },
      { status: 400 }
    );
  }
  return saveImages(productId, tagged);
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ productId: string }> }
) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  const { productId } = await params;

  const product = await loadProduct(productId);
  if (!product) {
    return NextResponse.json({ error: "المنتج غير موجود" }, { status: 404 });
  }

  let body: { imageUrl?: unknown; isAiGenerated?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "طلب غير صالح" }, { status: 400 });
  }
  const imageUrl = typeof body.imageUrl === "string" ? body.imageUrl : "";
  const current = normalizeProductImages(
    product as { imageURLs?: string[]; images?: ProductImage[] }
  );
  const untagged = removeAngleTag(
    current,
    imageUrl,
    typeof body.isAiGenerated === "boolean" ? body.isAiGenerated : undefined
  );
  if (!untagged) {
    return NextResponse.json(
      { error: "الصورة دي مش من صور المنتج" },
      { status: 400 }
    );
  }
  return saveImages(productId, untagged);
}
