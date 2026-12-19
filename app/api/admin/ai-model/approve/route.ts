import { NextResponse } from "next/server";
import { revalidateProduct } from "@/lib/revalidate-catalog";
import { PutObjectCommand } from "@aws-sdk/client-s3";

import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { awsS3BucketName, s3Client } from "@/lib/s3";
import { coerceImageColor, normalizeProductImages } from "@/lib/images";
import { isFashnOutputUrl } from "@/lib/fashn";
import { aiAngleSpinOrder, isAiAngle } from "@/lib/ai-model-shared";
import type { ProductImage } from "@/types";

// AI model-photo phase: owner approval — the ONLY path by which a
// generated image reaches the gallery. The FASHN CDN URL expires in
// three days, so the approved image is copied to our S3 bucket first,
// then appended (or swapped in for the same angle+color) tagged as
// AI-generated with its spin order. Original images are untouched.

export async function POST(req: Request) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  let body: {
    productId?: unknown;
    angle?: unknown;
    imageUrl?: unknown;
    color?: unknown;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "طلب غير صالح" }, { status: 400 });
  }

  const productId = typeof body.productId === "string" ? body.productId : "";
  const angle = isAiAngle(body.angle) ? body.angle : null;
  const imageUrl = typeof body.imageUrl === "string" ? body.imageUrl : "";
  if (!productId || !angle || !imageUrl) {
    return NextResponse.json({ error: "بيانات الاعتماد ناقصة" }, { status: 400 });
  }
  if (!isFashnOutputUrl(imageUrl)) {
    return NextResponse.json(
      { error: "رابط الصورة المولّدة غير صالح" },
      { status: 400 }
    );
  }

  const product = await db.product.findUnique({
    where: { id: productId },
    select: { id: true, colors: true, imageURLs: true, images: true },
  });
  if (!product) {
    return NextResponse.json({ error: "المنتج غير موجود" }, { status: 404 });
  }
  const color = coerceImageColor(
    typeof body.color === "string" ? body.color : null,
    (product.colors ?? []) as string[]
  );

  // Download from FASHN (their domains only, checked above).
  let buffer: Buffer;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30_000);
    const res = await fetch(imageUrl, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`download ${res.status}`);
    const arrayBuffer = await res.arrayBuffer();
    if (arrayBuffer.byteLength > 15_000_000) {
      return NextResponse.json(
        { error: "الصورة المولّدة كبيرة جدًا" },
        { status: 400 }
      );
    }
    buffer = Buffer.from(arrayBuffer);
  } catch (error) {
    console.error("[AI_MODEL_APPROVE_DOWNLOAD]", error);
    return NextResponse.json(
      {
        error:
          "تعذر تنزيل الصورة المولّدة (روابط FASHN تنتهي بعد 3 أيام). أعد التوليد ثم اعتمد النتيجة.",
      },
      { status: 502 }
    );
  }

  const randomSuffix = Math.random().toString(36).substring(2, 10);
  const key = `products/ai-model-${angle}-${randomSuffix}.jpg`;
  try {
    await s3Client.send(
      new PutObjectCommand({
        Bucket: awsS3BucketName(),
        Key: key,
        Body: buffer,
        ContentType: "image/jpeg",
      })
    );
  } catch (error) {
    console.error("[AI_MODEL_APPROVE_S3]", error);
    return NextResponse.json(
      { error: "تعذر حفظ الصورة على التخزين، أعد المحاولة" },
      { status: 502 }
    );
  }

  const approved: ProductImage = {
    url: `/${key}`,
    color,
    isAiGenerated: true,
    angle,
    spinOrder: aiAngleSpinOrder(angle),
  };

  const current = normalizeProductImages(
    product as { imageURLs?: string[]; images?: ProductImage[] }
  );
  // Regenerating an angle replaces the previous approved frame for the
  // same angle+color instead of piling duplicates into the gallery.
  const existingIndex = current.findIndex(
    (img) =>
      img.isAiGenerated && img.angle === angle && (img.color ?? null) === color
  );
  const nextImages =
    existingIndex >= 0
      ? current.map((img, i) => (i === existingIndex ? approved : img))
      : [...current, approved];

  await db.product.update({
    where: { id: productId },
    data: {
      images: nextImages.map((img) => ({
        url: img.url,
        color: img.color ?? null,
        isAiGenerated: img.isAiGenerated ?? null,
        angle: img.angle ?? null,
        spinOrder: img.spinOrder ?? null,
      })),
      imageURLs: nextImages.map((img) => img.url),
    },
  });

  revalidateProduct(productId);
  return NextResponse.json({ image: approved, images: nextImages });
}
