import { NextResponse } from "next/server";

import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { checkCreativeImageUpload } from "@/lib/creative-display";
import { uploadCreativeFileToS3 } from "@/lib/s3-upload";

// Creative-display phase: upload one editorial-block image. Returns the
// stored S3 path; the block itself is attached on the next
// PUT …/creative save (cleanEditorialBlocks only accepts /products/…
// paths, i.e. exactly what this route returns). An upload whose block
// is never saved leaves an unreferenced S3 object — same trade-off as
// the existing product-image uploads.

export async function POST(
  req: Request,
  { params }: { params: Promise<{ productId: string }> }
) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  const { productId } = await params;

  const product = await db.product.findUnique({
    where: { id: productId },
    select: { id: true },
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
    return NextResponse.json({ error: "اختر صورة الأول" }, { status: 400 });
  }
  const check = checkCreativeImageUpload(file);
  if (!check.ok) {
    return NextResponse.json({ error: check.error }, { status: 400 });
  }

  try {
    const url = await uploadCreativeFileToS3({
      buffer: Buffer.from(await file.arrayBuffer()),
      folder: "editorial",
      baseName: file.name,
      extension: check.extension,
      contentType: check.contentType,
    });
    return NextResponse.json({ url });
  } catch (error) {
    console.error("[EDITORIAL_IMAGE_UPLOAD]", error);
    return NextResponse.json(
      { error: "تعذر رفع الصورة على التخزين، أعد المحاولة" },
      { status: 502 }
    );
  }
}
