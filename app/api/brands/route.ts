import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { awsS3BucketName, s3Client } from "@/lib/s3";
import { requireAdmin } from "@/lib/admin";
import {
  cleanBrandInput,
  fallbackBrandSlug,
  slugifyBrandName,
  uniqueBrandSlug,
} from "@/lib/brands";
import { revalidateCatalog } from "@/lib/revalidate-catalog";
import { getBrandsServer } from "@/lib/server-data";

// Brands phase: brand CRUD. Reads are public for enabled brands
// (same cached server read the storefront uses); ?view=admin is
// admin-only and includes disabled brands + total assigned counts
// for the management table. Every mutation is admin-only
// (requireAdmin) and validated server-side (lib/brands).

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

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    if (searchParams.get("view") === "admin") {
      const unauthorized = await requireAdmin();
      if (unauthorized) return unauthorized;
      const brandDb = (db as never as {
        brand: { findMany: (a: unknown) => Promise<Record<string, unknown>[]> };
      }).brand;
      const [brands, counts] = await Promise.all([
        brandDb.findMany({
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        }),
        (
          db.product.groupBy as unknown as (args: unknown) => Promise<
            { brandId: string | null; _count: { _all: number } }[]
          >
        )({
          by: ["brandId"],
          where: { brandId: { not: null } },
          _count: { _all: true },
        }).catch(
          () => [] as { brandId: string | null; _count: { _all: number } }[]
        ),
      ]);
      const countByBrandId = new Map(
        counts
          .filter((row) => row.brandId)
          .map((row) => [row.brandId as string, row._count?._all ?? 0])
      );
      return NextResponse.json(
        brands.map((brand) => ({
          ...brand,
          productCount: countByBrandId.get(String(brand.id)) ?? 0,
        }))
      );
    }
    const brands = await getBrandsServer();
    return NextResponse.json(brands, {
      headers: {
        "cache-control":
          "public, max-age=300, s-maxage=300, stale-while-revalidate=600",
      },
    });
  } catch {
    return NextResponse.json({ error: "Error getting brands" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  try {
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

    const brandDb = (db as never as {
      brand: {
        findMany: (a: unknown) => Promise<{ slug: string }[]>;
        create: (a: unknown) => Promise<Record<string, unknown>>;
      };
    }).brand;
    const existing = await brandDb.findMany({ select: { slug: true } });
    const taken = new Set(existing.map((b) => b.slug));
    const base =
      slugifyBrandName(cleaned.brand.name) ||
      fallbackBrandSlug(
        `${cleaned.brand.name}${Date.now().toString(36)}`
      );
    const slug = uniqueBrandSlug(base, taken);

    const brand = await brandDb.create({
      data: { ...cleaned.brand, logoUrl, slug },
    });
    revalidateCatalog();
    return NextResponse.json({ msg: "Successful create brand", brand });
  } catch {
    return NextResponse.json({ error: "Error creating brand" }, { status: 500 });
  }
}
