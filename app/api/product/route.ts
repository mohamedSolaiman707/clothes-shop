import { db } from "@/lib/db";
import { NOT_ARCHIVED_WHERE } from "@/lib/hardening";
import { NextResponse } from "next/server";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { awsS3BucketName, s3Client } from "@/lib/s3";
import { coerceImageColor } from "@/lib/images";
import { requireAdmin } from "@/lib/admin";
import { validateVariantsInput } from "@/lib/variant-validation";
import { revalidateProduct } from "@/lib/revalidate-catalog";
import { refreshProductScaleFields } from "@/lib/catalog-counters-server";
import {
  getCatalogPageServer,
  getProductsByIdsServer,
} from "@/lib/server-data";
import { toCardProducts } from "@/lib/card-product";
import { normalizeShopParams } from "@/lib/shop-query";
import {
  checkRateLimit,
  clientIpFromRequest,
  RATE_LIMIT_MESSAGE,
} from "@/lib/rate-limit-server";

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

export async function POST(req: Request) {
  // Phase 4: creating products is admin-only (publicMetadata check).
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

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
      brandId,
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
    // browser). Phase 4: the rules live in lib/variant-validation so the
    // CSV import applies exactly the same validation.
    const selectedSizeIds = new Set(
      (Array.isArray(sizes) ? sizes : []).map((s: any) => s.id)
    );
    const validation = validateVariantsInput({
      colors,
      sizeIds: selectedSizeIds,
      variants,
    });
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }
    const { cleanColors, cleanVariants } = validation;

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

    // Brands phase: optional brand, validated server-side — an
    // unknown id is rejected, never stored dangling.
    let cleanBrandId: string | null = null;
    if (brandId) {
      const brand = await (db as never as {
        brand: { findUnique: (a: unknown) => Promise<{ id: string } | null> };
      }).brand.findUnique({
        where: { id: String(brandId) },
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
        brandId: cleanBrandId,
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
    // ZOMA scale: denormalized search/price/stock fields from birth.
    await refreshProductScaleFields(product.id);
    revalidateProduct(product.id);
    return NextResponse.json({ msg: "Successful create product", product });
  } catch (error) {
    return NextResponse.json({ error: "Error uploading file" }, { status: 500 });
  }
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const view = searchParams.get("view");

    // Admin-products-fix: the admin table used to download EVERY
    // product with all variants/productSizes/descriptions and paginate
    // 5-per-page in the browser — the page got heavier with every
    // product added. view=admin is admin-only, server-paginated,
    // searchable, and selects only the columns the table renders.
    if (view === "admin") {
      const unauthorized = await requireAdmin();
      if (unauthorized) return unauthorized;
      const page = Math.max(1, Number(searchParams.get("page")) || 1);
      const pageSize = Math.min(
        50,
        Math.max(1, Number(searchParams.get("pageSize")) || 10)
      );
      const search = (searchParams.get("search") ?? "").trim();
      const where = search
        ? { title: { contains: search, mode: "insensitive" as const } }
        : undefined;
      const [total, items] = await Promise.all([
        db.product.count({ where }),
        db.product.findMany({
          where,
          orderBy: { createdAt: "desc" },
          skip: (page - 1) * pageSize,
          take: pageSize,
          select: {
            id: true,
            title: true,
            description: true,
            price: true,
            featured: true,
            imageURLs: true,
            category: true,
            createdAt: true,
            // Hardening: admin list shows the archived badge + restore.
            archivedAt: true,
          } as never,
        }),
      ]);
      return NextResponse.json({ items, total, page, pageSize });
    }

    // Complete-the-look picker (admin-only): id/title/images only,
    // bounded, searchable in the DB so product #501+ is pickable.
    if (view === "picker") {
      const unauthorized = await requireAdmin();
      if (unauthorized) return unauthorized;
      const search = (searchParams.get("search") ?? "").trim().slice(0, 80);
      const items = await db.product.findMany({
        where: {
          AND: [
            NOT_ARCHIVED_WHERE,
            ...(search
              ? [{ title: { contains: search, mode: "insensitive" } }]
              : []),
          ],
        } as never,
        orderBy: { createdAt: "desc" },
        take: 100,
        select: { id: true, title: true, imageURLs: true },
      });
      return NextResponse.json(items);
    }

    // ZOMA scale: the public list is paginated, card-shaped,
    // rate-limited and CDN-cacheable — it can never dump the whole
    // catalog (the old unbounded findMany with variants) to a
    // scraper. Filters mirror the shop (?q/?age/?gender/?price/
    // ?size/?rating/?sort/?page); ?ids=a,b,c fetches bounded cards
    // for the favorites page.
    const allowed = await checkRateLimit(
      "catalogApiPerIp",
      clientIpFromRequest(req)
    );
    if (!allowed) {
      return NextResponse.json(
        { error: RATE_LIMIT_MESSAGE },
        { status: 429, headers: { "retry-after": "60" } }
      );
    }
    const cacheHeaders = {
      "cache-control": "public, max-age=60, s-maxage=60, stale-while-revalidate=300",
    };
    const idsParam = searchParams.get("ids");
    if (idsParam) {
      const ids = idsParam.split(",").slice(0, 100);
      const products = await getProductsByIdsServer(ids);
      return NextResponse.json(
        { items: toCardProducts(products) },
        { headers: cacheHeaders }
      );
    }
    const params = normalizeShopParams(
      Object.fromEntries(searchParams.entries())
    );
    const category = (searchParams.get("category") ?? "").trim().slice(0, 80);
    const result = await getCatalogPageServer(params, {
      category: category || null,
      featuredOnly: searchParams.get("featured") === "1",
    });
    return NextResponse.json(
      {
        items: toCardProducts(result.products),
        total: result.total,
        page: result.page,
        pages: result.pages,
      },
      { headers: cacheHeaders }
    );
  } catch (error) {
    return NextResponse.json({ error: "Error getting products" }, { status: 500 });
  }
}
