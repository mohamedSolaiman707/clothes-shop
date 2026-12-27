import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { awsS3BucketName, s3Client } from "@/lib/s3";
import { requireAdmin } from "@/lib/admin";
import { cleanBrandInput } from "@/lib/brands";
import { refreshProductsScaleFields } from "@/lib/catalog-counters-server";
import { revalidateCatalog } from "@/lib/revalidate-catalog";

// Brands phase: edit/delete one brand. Admin-only. The slug never
// changes on rename (shared/SEO links stay alive). Deleting a
// brand that still has products is refused with the count — the
// admin unassigns or disables it instead, so no product silently
// loses its brand. A rename refreshes its products' searchText so
// searching the new name finds them.

type BrandDb = {
  brand: {
    findUnique: (a: unknown) => Promise<Record<string, unknown> | null>;
    update: (a: unknown) => Promise<Record<string, unknown>>;
    delete: (a: unknown) => Promise<Record<string, unknown>>;
  };
};

async function uploadLogoToS3(file: File): Promise<string> {
  const buffer = Buffer.from(await file.arrayBuffer());
  const randomSuffix = Math.random().toString(36).substring(7);
  const safeName = file.name.replace(/[^\w.-]+/g, "-").slice(-60) || "logo";
  const key = `brands/${safeName}-${randomSuffix}`;
  await s3Client.send(
    new PutObjectCommand({
      Bucket: awsS3BucketName(),
      Key: key,
      Body: buffer,
      ContentType: file.type || "image/png",
    })
  );
  return `/${key}`;
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  const { id } = await params;
  try {
    const brandDb = (db as never as BrandDb).brand;
    const existing = await brandDb.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "البراند غير موجود" }, { status: 404 });
    }
    const formData = await req.formData();
    const raw = JSON.parse(String(formData.get("brand") ?? "{}")) as Record<
      string,
      unknown
    >;
    const cleaned = cleanBrandInput(raw);
    if (!cleaned.ok) {
      return NextResponse.json({ error: cleaned.error }, { status: 400 });
    }
    const file = formData.get("file");
    let logoUrl = cleaned.brand.logoUrl;
    if (file instanceof File && file.size > 0) {
      logoUrl = await uploadLogoToS3(file);
    }
    const brand = await brandDb.update({
      where: { id },
      // Slug deliberately untouched: rename-stable public address.
      data: { ...cleaned.brand, logoUrl },
    });
    if (existing.name !== cleaned.brand.name) {
      const products = await db.product.findMany({
        where: { brandId: id } as never,
        select: { id: true },
        take: 100,
      });
      await refreshProductsScaleFields(
        (products as { id: string }[]).map((p) => p.id)
      );
    }
    revalidateCatalog();
    return NextResponse.json({ msg: "Successful edit brand", brand });
  } catch {
    return NextResponse.json({ error: "Error updating brand" }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  const { id } = await params;
  try {
    const brandDb = (db as never as BrandDb).brand;
    const existing = await brandDb.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "البراند غير موجود" }, { status: 404 });
    }
    const assigned = await db.product.count({
      where: { brandId: id } as never,
    });
    if (assigned > 0) {
      return NextResponse.json(
        {
          error: `البراند مربوط بـ ${assigned} منتج — شيل البراند من المنتجات دي الأول أو عطّله بدل الحذف`,
          assigned,
        },
        { status: 409 }
      );
    }
    await brandDb.delete({ where: { id } });
    revalidateCatalog();
    return NextResponse.json({ msg: "Successful delete brand" });
  } catch {
    return NextResponse.json({ error: "Error deleting brand" }, { status: 500 });
  }
}
