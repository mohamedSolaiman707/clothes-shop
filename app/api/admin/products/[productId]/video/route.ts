import { NextResponse } from "next/server";
import { revalidateProduct } from "@/lib/revalidate-catalog";

import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { checkVideoUpload } from "@/lib/creative-display";
import {
  deleteStoredObjectBestEffort,
  uploadCreativeFileToS3,
} from "@/lib/s3-upload";

// Creative-display phase: one product video per product, stored on
// Product.videoUrl as an S3 path. Limits (lib/creative-display.ts):
// mp4/webm/mov, max 50MB, Arabic errors. Replacing/removing deletes
// the old S3 object best-effort (only our /products/… paths).
//
// POST   multipart file  attach/replace
// DELETE                 remove

export async function POST(
  req: Request,
  { params }: { params: Promise<{ productId: string }> }
) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  const { productId } = await params;

  const product = await db.product.findUnique({
    where: { id: productId },
    select: { id: true, videoUrl: true },
  });
  if (!product) {
    return NextResponse.json({ error: "المنتج غير موجود" }, { status: 404 });
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "طلب غير صالح" }, { status: 400 });
  }
  const file = formData.get("file");
  if (!(file instanceof File) || !file.name) {
    return NextResponse.json({ error: "اختر ملف فيديو الأول" }, { status: 400 });
  }
  const check = checkVideoUpload(file);
  if (!check.ok) {
    return NextResponse.json({ error: check.error }, { status: 400 });
  }

  let videoUrl: string;
  try {
    videoUrl = await uploadCreativeFileToS3({
      buffer: Buffer.from(await file.arrayBuffer()),
      folder: "videos",
      baseName: file.name,
      extension: check.extension,
      contentType: check.contentType,
    });
  } catch (error) {
    console.error("[PRODUCT_VIDEO_UPLOAD]", error);
    return NextResponse.json(
      { error: "تعذر رفع الفيديو على التخزين، أعد المحاولة" },
      { status: 502 }
    );
  }

  await db.product.update({
    where: { id: productId },
    data: { videoUrl },
  });
  const previous = (product as { videoUrl?: string | null }).videoUrl;
  if (previous && previous !== videoUrl) {
    await deleteStoredObjectBestEffort(previous);
  }
  revalidateProduct(productId);
  return NextResponse.json({ videoUrl });
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ productId: string }> }
) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  const { productId } = await params;

  const product = await db.product.findUnique({
    where: { id: productId },
    select: { id: true, videoUrl: true },
  });
  if (!product) {
    return NextResponse.json({ error: "المنتج غير موجود" }, { status: 404 });
  }

  await db.product.update({
    where: { id: productId },
    data: { videoUrl: null },
  });
  await deleteStoredObjectBestEffort(
    (product as { videoUrl?: string | null }).videoUrl
  );
  revalidateProduct(productId);
  return NextResponse.json({ videoUrl: null });
}
