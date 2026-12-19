import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import JSZip from "jszip";
import { NextResponse } from "next/server";
import { readSheet } from "read-excel-file/node";

import { requireAdmin } from "@/lib/admin";
import { parseCsv } from "@/lib/csv";
import { db } from "@/lib/db";
import {
  EASY_IMPORT_MAX_IMAGE_BYTES,
  EASY_IMPORT_MAX_ZIP_BYTES,
  EASY_IMPORT_TMP_PREFIX,
  imageExtension,
  importImageKey,
  isValidImportImageKey,
  matchZipImages,
  mergeImportedImages,
  mergeProductColors,
  parseEasyImportSheet,
  stockForSize,
  type EasyImportProduct,
  type MatchedImage,
} from "@/lib/easy-import";
import { awsS3BucketName, s3Client } from "@/lib/s3";
import { toInputJson } from "@/lib/prisma-json";
import { normalizeSizeName } from "@/lib/sizes";
import { DEFAULT_COLOR } from "@/lib/variants";
import { revalidateProduct } from "@/lib/revalidate-catalog";
import { refreshProductsScaleFields } from "@/lib/catalog-counters-server";
import {
  importChunkPlan,
  IMPORT_CHUNK_SIZE,
  type ImportChunkPlan,
} from "@/lib/catalog-query";

// Easy-import phase: Excel (.xlsx/.csv, one row per product) + ZIP of
// images, with a dry-run preview before anything is written.
//
//   POST /api/products/import/easy?mode=preview  -> Arabic report only
//   POST /api/products/import/easy?mode=commit   -> execute the import
//   POST /api/products/import/easy?mode=cancel   -> delete the tmp ZIP
//
// Multipart fields: `sheet` (xlsx/csv file) plus either `zip` (small
// ZIP through the API) or `zipKey` (ZIP already uploaded direct to S3
// via the presigned URL — the normal path, since a real catalog ZIP
// exceeds Vercel's request-body limit). Preview never writes to the DB
// or S3 product folders; commit re-parses the same files and executes,
// so what was previewed is what runs. Update key = product code
// (Product.importCode, uppercase): re-importing a code updates price /
// discount / stock (absolute, not added) / description / category and
// merges images without duplicates. Missing categories/sizes/colors
// are auto-created and listed in the preview. Row errors never block
// valid rows (partial success, like the legacy CSV import, which stays
// available below this one in the admin UI).

const MAX_SHEET_BYTES = 5 * 1024 * 1024;
const MAX_ZIP_ENTRIES = 2000;
const MAX_UNCOMPRESSED_BYTES = 300 * 1024 * 1024;

const CONTENT_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

type PreviewProduct = {
  code: string;
  name: string;
  action: "create" | "update";
  variants: number;
  images: number;
  colors: string[];
  sizes: string[];
};

type ImportContext = {
  products: EasyImportProduct[];
  rowErrors: { row: number; reason: string }[];
  imagesByCode: Map<string, MatchedImage[]>;
  orphans: string[];
  ignoredCount: number;
  overCap: string[];
  oversizedImages: string[];
  zip: JSZip | null;
  existingByCode: Map<string, ExistingProduct>;
  autoCategories: string[];
  autoSizes: string[];
  autoColors: string[];
  duplicateTitleWarnings: string[];
  colorsByCode: Map<string, string[]>;
};

type ExistingProduct = {
  id: string;
  title: string;
  importCode: string | null;
  imageURLs: string[];
  images: { url: string; color: string | null }[];
  colors: string[];
};

function badRequest(error: string) {
  return NextResponse.json({ error }, { status: 400 });
}

async function readSheetRows(file: File): Promise<string[][]> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".csv") || file.type.includes("csv")) {
    return parseCsv(await file.text());
  }
  if (name.endsWith(".xlsx")) {
    const rows = await readSheet(new Uint8Array(await file.arrayBuffer()));
    return rows.map((row) =>
      row.map((cell) => (cell === null || cell === undefined ? "" : String(cell)))
    );
  }
  throw new Error("unsupported-sheet");
}

async function loadZipBuffer(
  formData: FormData
): Promise<{ buffer: Buffer | null; zipKey: string | null }> {
  const zipKeyRaw = formData.get("zipKey");
  const zipKey =
    typeof zipKeyRaw === "string" && zipKeyRaw.startsWith(EASY_IMPORT_TMP_PREFIX)
      ? zipKeyRaw
      : null;
  if (zipKey) {
    const object = await s3Client.send(
      new GetObjectCommand({
        Bucket: awsS3BucketName(),
        Key: zipKey,
      })
    );
    const bytes = await object.Body?.transformToByteArray();
    if (!bytes) throw new Error("zip-read-failed");
    return { buffer: Buffer.from(bytes), zipKey };
  }
  const zipFile = formData.get("zip");
  if (zipFile instanceof File && zipFile.size > 0) {
    if (zipFile.size > EASY_IMPORT_MAX_ZIP_BYTES) throw new Error("zip-too-big");
    return { buffer: Buffer.from(await zipFile.arrayBuffer()), zipKey: null };
  }
  return { buffer: null, zipKey: null };
}

async function buildContext(formData: FormData): Promise<
  { context: ImportContext } | { error: string }
> {
  const sheet = formData.get("sheet");
  if (!(sheet instanceof File)) return { error: "لم يتم إرفاق ملف الإكسيل" };
  if (sheet.size > MAX_SHEET_BYTES) {
    return { error: "ملف الإكسيل أكبر من 5 ميجا — ده مش ملف منتجات عادي" };
  }

  let rows: string[][];
  try {
    rows = await readSheetRows(sheet);
  } catch {
    return {
      error: "تعذر قراءة ملف الإكسيل — ارفع ملف .xlsx أو .csv من القالب الجاهز",
    };
  }

  const parsed = parseEasyImportSheet(rows);
  if (parsed.fatal) return { error: parsed.fatal };

  // ---- ZIP images (optional: products can import without photos) ----
  let zip: JSZip | null = null;
  let imagesByCode = new Map<string, MatchedImage[]>();
  let orphans: string[] = [];
  let ignoredCount = 0;
  let overCap: string[] = [];
  const oversizedImages: string[] = [];

  let zipBuffer: Buffer | null = null;
  try {
    zipBuffer = (await loadZipBuffer(formData)).buffer;
  } catch (error) {
    return {
      error:
        error instanceof Error && error.message === "zip-too-big"
          ? "ملف الصور أكبر من الحد الأقصى — قسّم المنتجات على دفعتين"
          : "تعذر قراءة ملف الصور من التخزين — ارفعه من جديد",
    };
  }

  if (zipBuffer) {
    try {
      zip = await JSZip.loadAsync(new Uint8Array(zipBuffer));
    } catch {
      return { error: "ملف الصور مش ZIP صالح — اضغط فولدر الصور بصيغة ZIP" };
    }
    const entries: { path: string; size: number }[] = [];
    let uncompressed = 0;
    zip.forEach((path, file) => {
      if (file.dir) return;
      // JSZip exposes the uncompressed size on internal data when known.
      const size =
        (file as unknown as { _data?: { uncompressedSize?: number } })._data
          ?.uncompressedSize ?? 0;
      uncompressed += size;
      entries.push({ path, size });
    });
    if (entries.length > MAX_ZIP_ENTRIES) {
      return {
        error: `ملف الصور فيه ${entries.length} ملف والحد الأقصى ${MAX_ZIP_ENTRIES} — قسّم الدفعة`,
      };
    }
    if (uncompressed > MAX_UNCOMPRESSED_BYTES) {
      return { error: "حجم الصور بعد فك الضغط كبير جدًا — قسّم الدفعة" };
    }

    const matched = matchZipImages(
      entries,
      parsed.products.map((p) => p.codeKey)
    );
    imagesByCode = matched.byCode;
    orphans = matched.orphans;
    ignoredCount = matched.ignored.length;
    overCap = matched.overCap;

    const sizeByPath = new Map(entries.map((e) => [e.path, e.size] as const));
    imagesByCode.forEach((images, code) => {
      const kept = images.filter((img) => {
        if ((sizeByPath.get(img.path) ?? 0) > EASY_IMPORT_MAX_IMAGE_BYTES) {
          oversizedImages.push(img.path);
          return false;
        }
        return true;
      });
      imagesByCode.set(code, kept);
    });
  }

  // ---- Existing state: products by code, categories, sizes ----
  const codeKeys = parsed.products.map((p) => p.codeKey);
  const [existingProducts, allCategories, allSizes] = await Promise.all([
    codeKeys.length
      ? db.product.findMany({
          where: { importCode: { in: codeKeys } },
          select: {
            id: true,
            title: true,
            importCode: true,
            imageURLs: true,
            images: true,
            colors: true,
          },
        })
      : Promise.resolve([]),
    db.category.findMany({ select: { id: true, category: true } }),
    db.size.findMany({ select: { id: true, name: true } }),
  ]);

  const existingByCode = new Map<string, ExistingProduct>();
  for (const product of existingProducts as ExistingProduct[]) {
    if (product.importCode) existingByCode.set(product.importCode, product);
  }

  const categoryNames = new Set(
    (allCategories as { category: string }[]).map((c) =>
      c.category.trim().toLowerCase()
    )
  );
  const sizeKeys = new Set(
    (allSizes as { name: string }[]).map((s) => normalizeSizeName(s.name))
  );

  const autoCategories: string[] = [];
  const autoSizes: string[] = [];
  const autoColors: string[] = [];
  const colorsByCode = new Map<string, string[]>();

  for (const product of parsed.products) {
    if (
      !categoryNames.has(product.category.trim().toLowerCase()) &&
      !autoCategories.some(
        (c) => c.toLowerCase() === product.category.toLowerCase()
      )
    ) {
      autoCategories.push(product.category);
    }
    for (const size of product.sizes) {
      if (
        !sizeKeys.has(normalizeSizeName(size)) &&
        !autoSizes.some(
          (s) => normalizeSizeName(s) === normalizeSizeName(size)
        )
      ) {
        autoSizes.push(size);
      }
    }
    const merged = mergeProductColors(
      product.colors,
      imagesByCode.get(product.codeKey) ?? []
    );
    colorsByCode.set(product.codeKey, merged.colors);
    for (const color of merged.addedFromImages) {
      if (!autoColors.some((c) => c.toLowerCase() === color.toLowerCase())) {
        autoColors.push(color);
      }
    }
  }

  // Warn when a NEW code carries the title of a product that has no
  // code yet — likely the same product entered by hand earlier.
  const newProducts = parsed.products.filter(
    (p) => !existingByCode.has(p.codeKey)
  );
  const duplicateTitleWarnings: string[] = [];
  if (newProducts.length) {
    const sameTitles = await db.product.findMany({
      where: { title: { in: newProducts.map((p) => p.name) } },
      select: { title: true, importCode: true },
      take: 100,
    });
    for (const product of newProducts) {
      const clash = (
        sameTitles as { title: string; importCode: string | null }[]
      ).find((t) => t.title === product.name && !t.importCode);
      if (clash) {
        duplicateTitleWarnings.push(
          `«${product.name}» (كود ${product.code}) له نفس اسم منتج موجود من غير كود — هيتنشأ كمنتج جديد، راجع لو ده تكرار`
        );
      }
    }
  }

  return {
    context: {
      products: parsed.products,
      rowErrors: parsed.errors,
      imagesByCode,
      orphans,
      ignoredCount,
      overCap,
      oversizedImages,
      zip,
      existingByCode,
      autoCategories,
      autoSizes,
      autoColors,
      duplicateTitleWarnings,
      colorsByCode,
    },
  };
}

function previewReport(context: ImportContext) {
  const products: PreviewProduct[] = context.products.map((p) => {
    const colors = context.colorsByCode.get(p.codeKey) ?? p.colors;
    return {
      code: p.code,
      name: p.name,
      action: context.existingByCode.has(p.codeKey) ? "update" : "create",
      variants: Math.max(colors.length, 1) * p.sizes.length,
      images: (context.imagesByCode.get(p.codeKey) ?? []).length,
      colors,
      sizes: p.sizes,
    };
  });
  const withoutImages = products
    .filter((p) => p.action === "create" && p.images === 0)
    .map((p) => `${p.name} (${p.code})`);

  return {
    newCount: products.filter((p) => p.action === "create").length,
    updateCount: products.filter((p) => p.action === "update").length,
    // ZOMA scale: preview list capped; commit runs in resumable
    // chunks (see importChunkPlan) so 500+ products never ride one
    // serverless invocation.
    totalProducts: products.length,
    chunkSize: IMPORT_CHUNK_SIZE,
    chunks: Math.max(1, Math.ceil(products.length / IMPORT_CHUNK_SIZE)),
    products: products.slice(0, 100),
    withoutImages: withoutImages.slice(0, 100),
    orphans: context.orphans.slice(0, 50),
    orphanCount: context.orphans.length,
    ignoredCount: context.ignoredCount,
    overCap: context.overCap.slice(0, 50),
    oversizedImages: context.oversizedImages.slice(0, 50),
    autoCategories: context.autoCategories,
    autoSizes: context.autoSizes,
    autoColors: context.autoColors,
    duplicateTitleWarnings: context.duplicateTitleWarnings,
    rowErrors: context.rowErrors,
  };
}

/** Magic-byte check so a renamed non-image never reaches S3. */
function looksLikeImage(buffer: Buffer, extension: string): boolean {
  if (extension === "jpg" || extension === "jpeg") {
    return buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8;
  }
  if (extension === "png") {
    return (
      buffer.length > 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (extension === "webp") {
    return (
      buffer.length > 12 &&
      buffer.toString("ascii", 0, 4) === "RIFF" &&
      buffer.toString("ascii", 8, 12) === "WEBP"
    );
  }
  return false;
}

async function commitImport(
  context: ImportContext,
  plan: ImportChunkPlan
) {
  // Row errors ride only the first chunk (the client aggregates).
  const failures: { row: number; reason: string }[] =
    plan.offset === 0 ? [...context.rowErrors] : [];
  let created = 0;
  let updated = 0;
  let uploadedImages = 0;
  const processedIds: string[] = [];

  // ---- Auto-create categories (billboard fields are required strings;
  // reuse the first billboard so category tiles keep an image) ----
  const firstBillboard = await db.billboard.findFirst({
    select: { id: true, billboard: true },
  });
  const categoryByName = new Map<string, { id: string; category: string }>();
  for (const category of await db.category.findMany()) {
    categoryByName.set(category.category.trim().toLowerCase(), category);
  }
  for (const name of context.autoCategories) {
    const category = await db.category.create({
      data: {
        category: name,
        billboard: firstBillboard?.billboard ?? name,
        billboardId: firstBillboard?.id ?? "",
      },
    });
    categoryByName.set(name.trim().toLowerCase(), category);
  }

  // ---- Auto-create sizes ----
  const sizeByKey = new Map<string, { id: string; name: string }>();
  for (const size of await db.size.findMany()) {
    const key = normalizeSizeName(size.name);
    if (!sizeByKey.has(key)) sizeByKey.set(key, size);
  }
  for (const name of context.autoSizes) {
    const size = await db.size.create({ data: { name } });
    sizeByKey.set(normalizeSizeName(name), size);
  }

  for (const product of context.products.slice(plan.offset, plan.processed)) {
    try {
      const category = categoryByName.get(
        product.category.trim().toLowerCase()
      );
      if (!category) throw new Error("category-missing");

      const sizes = product.sizes.map((name) => {
        const size = sizeByKey.get(normalizeSizeName(name));
        if (!size) throw new Error("size-missing");
        return size;
      });

      // Link sizes to the category so the product form offers them.
      const existingLinks = await db.categorySize.findMany({
        where: { categoryId: category.id },
        select: { sizeId: true },
      });
      const linkedIds = new Set(
        (existingLinks as { sizeId: string }[]).map((l) => l.sizeId)
      );
      for (const size of sizes) {
        if (!linkedIds.has(size.id)) {
          await db.categorySize.create({
            data: { categoryId: category.id, sizeId: size.id },
          });
        }
      }

      const colors = context.colorsByCode.get(product.codeKey) ?? product.colors;
      const variantColors = colors.length ? colors : [DEFAULT_COLOR];
      const existing = context.existingByCode.get(product.codeKey);

      // ---- Images: deterministic keys, merge without duplicates ----
      const matchedImages = context.imagesByCode.get(product.codeKey) ?? [];
      // Legacy products may carry URLs only in imageURLs (no embedded
      // images list yet) — seed from there so an update never drops
      // their existing gallery.
      const existingImages =
        existing?.images && existing.images.length > 0
          ? existing.images
          : (existing?.imageURLs ?? []).map((url) => ({ url, color: null }));
      const newImages: { url: string; color: string | null }[] = [];

      // Kids-demo repair: NEVER skip an image silently. The live kids
      // products were saved imageless (empty imageURLs -> the card
      // rendered «…amazonaws.comundefined») with no report line.
      // Every matched image either uploads to its deterministic key
      // (re-import overwrites the same key = idempotent repair, no
      // duplicates) or produces a clear Arabic failure line; a
      // product that still ends imageless is reported too.
      for (const image of matchedImages) {
        const key = importImageKey(product.codeKey, image.fileName);
        const url = `/${key}`;
        if (!isValidImportImageKey(key)) {
          failures.push({
            row: product.rowNumber,
            reason: `الصورة «${image.fileName}» للمنتج «${product.name}» (${product.code}) مسارها غير صالح — لم تُحفظ، راجع اسم الملف في الـZIP`,
          });
          continue;
        }
        if (!context.zip) {
          failures.push({
            row: product.rowNumber,
            reason: `الصورة «${image.fileName}» للمنتج «${product.name}» (${product.code}) لم تُرفع — ملف الصور ZIP مش مرفق مع التنفيذ`,
          });
          continue;
        }
        const entry = context.zip.file(image.path);
        if (!entry) {
          failures.push({
            row: product.rowNumber,
            reason: `الصورة «${image.fileName}» للمنتج «${product.name}» (${product.code}) مش موجودة جوه الـZIP — لم تُرفع`,
          });
          continue;
        }
        const buffer = await entry.async("nodebuffer");
        const extension = imageExtension(image.fileName);
        if (
          buffer.length > EASY_IMPORT_MAX_IMAGE_BYTES ||
          !looksLikeImage(buffer, extension)
        ) {
          failures.push({
            row: product.rowNumber,
            reason: `الصورة «${image.fileName}» مش صورة صالحة أو أكبر من الحد — اتخطت`,
          });
          continue;
        }
        await s3Client.send(
          new PutObjectCommand({
            Bucket: awsS3BucketName(),
            Key: key,
            Body: buffer,
            ContentType: CONTENT_TYPES[extension] ?? "image/jpeg",
          })
        );
        uploadedImages++;
        newImages.push({ url, color: image.color });
      }

      // Broken stored entries (empty / «undefined») are purged here,
      // so re-importing the same Excel+ZIP repairs a product whose
      // images were lost, without duplicating the valid ones.
      const mergedImages = mergeImportedImages(existingImages, newImages);
      if (mergedImages.length === 0) {
        failures.push({
          row: product.rowNumber,
          reason:
            matchedImages.length > 0
              ? `المنتج «${product.name}» (${product.code}) اتحفظ من غير صور رغم وجود ${matchedImages.length} صورة مطابقة في الـZIP — راجع أسباب الصور اللي فوق وأعد الاستيراد بنفس الملفين`
              : `المنتج «${product.name}» (${product.code}) اتحفظ من غير أي صورة — ارفع ملف الصور ZIP (فولدر باسم الكود ${product.code}) وأعد الاستيراد بنفس الإكسيل عشان الصور تتضاف من غير تكرار`,
        });
      }
      const finalPrice =
        product.discount > 0
          ? product.price - (product.discount / 100) * product.price
          : 0;

      if (!existing) {
        const createdProduct = await db.product.create({
          data: {
            title: product.name,
            description: product.description,
            price: product.price,
            discount: product.discount,
            finalPrice,
            featured: false,
            category: category.category,
            categoryId: category.id,
            importCode: product.codeKey,
            // Fit Engine optional columns (absent = nulls, honest
            // general-table fallback until measurements are entered).
            fitType: product.fitType ?? null,
            fabricStretch: product.fabricStretch ?? null,
            garmentMeasurements: product.garmentMeasurements?.length
              ? toInputJson(product.garmentMeasurements)
              : null,
            ageMinMonths: product.ageMinMonths ?? null,
            ageMaxMonths: product.ageMaxMonths ?? null,
            gender: product.gender ?? null,
            imageURLs: mergedImages.map((i) => i.url),
            images: mergedImages,
            colors,
            productSizes: {
              create: sizes.map((size) => ({
                size: { connect: { id: size.id } },
                name: size.name,
              })),
            },
            variants: {
              create: variantColors.flatMap((color) =>
                sizes.map((size) => ({
                  size: { connect: { id: size.id } },
                  color,
                  sku: `${product.code}-${color}-${size.name}`,
                  stock: stockForSize(product, size.name),
                }))
              ),
            },
          },
        });
        created++;
        processedIds.push(createdProduct.id);
      } else {
        const mergedColors = Array.from(
          new Set([...(existing.colors ?? []), ...colors])
        );
        await db.product.update({
          where: { id: existing.id },
          data: {
            title: product.name,
            description: product.description,
            price: product.price,
            discount: product.discount,
            finalPrice,
            category: category.category,
            categoryId: category.id,
            imageURLs: mergedImages.map((i) => i.url),
            images: mergedImages,
            colors: mergedColors,
            // Fit Engine: undefined = column absent/empty in the sheet,
            // stored fit data stays untouched; filled = replace.
            ...(product.fitType !== undefined
              ? { fitType: product.fitType }
              : {}),
            ...(product.fabricStretch !== undefined
              ? { fabricStretch: product.fabricStretch }
              : {}),
            ...(product.ageMinMonths !== undefined
              ? {
                  ageMinMonths: product.ageMinMonths,
                  ageMaxMonths: product.ageMaxMonths ?? null,
                }
              : {}),
            // Kids-fixes: «النوع» filled = replace, empty = untouched.
            ...(product.gender !== undefined
              ? { gender: product.gender }
              : {}),
            ...(product.garmentMeasurements !== undefined
              ? {
                  garmentMeasurements: product.garmentMeasurements.length
                    ? toInputJson(product.garmentMeasurements)
                    : null,
                }
              : {}),
          },
        });

        // Variants: set stock absolutely for sheet combinations, create
        // missing ones, leave combinations not in the sheet untouched
        // (they may carry order history).
        const existingVariants = await db.productVariant.findMany({
          where: { productId: existing.id },
          select: { id: true, color: true, sizeId: true },
        });
        const variantByCombo = new Map(
          (
            existingVariants as { id: string; color: string; sizeId: string }[]
          ).map((v) => [`${v.color}::${v.sizeId}`, v] as const)
        );
        const existingProductSizes = await db.productSize.findMany({
          where: { productId: existing.id },
          select: { sizeId: true },
        });
        const productSizeIds = new Set(
          (existingProductSizes as { sizeId: string }[]).map((s) => s.sizeId)
        );
        for (const size of sizes) {
          if (!productSizeIds.has(size.id)) {
            await db.productSize.create({
              data: { productId: existing.id, sizeId: size.id, name: size.name },
            });
          }
        }
        for (const color of variantColors) {
          for (const size of sizes) {
            const stock = stockForSize(product, size.name);
            const found = variantByCombo.get(`${color}::${size.id}`);
            if (found) {
              await db.productVariant.update({
                where: { id: found.id },
                data: { stock },
              });
            } else {
              await db.productVariant.create({
                data: {
                  productId: existing.id,
                  sizeId: size.id,
                  color,
                  sku: `${product.code}-${color}-${size.name}`,
                  stock,
                },
              });
            }
          }
        }
        updated++;
        processedIds.push(existing.id);
      }
    } catch (error) {
      console.error("[EASY_IMPORT_PRODUCT]", product.code, error);
      failures.push({
        row: product.rowNumber,
        reason: `تعذر استيراد «${product.name}» (${product.code}) — راجع البيانات وحاول تاني`,
      });
    }
  }

  failures.sort((a, b) => a.row - b.row);
  // ZOMA scale fields for everything this chunk touched.
  await refreshProductsScaleFields(processedIds);
  return {
    created,
    updated,
    uploadedImages,
    failures,
    processedIds,
    total: plan.total,
    processed: plan.processed,
    nextOffset: plan.nextOffset,
    done: plan.done,
  };
}

export async function POST(req: Request) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  const mode = new URL(req.url).searchParams.get("mode") ?? "preview";

  try {
    const formData = await req.formData();

    if (mode === "cancel") {
      const zipKey = formData.get("zipKey");
      if (
        typeof zipKey === "string" &&
        zipKey.startsWith(EASY_IMPORT_TMP_PREFIX)
      ) {
        await s3Client
          .send(
            new DeleteObjectCommand({
              Bucket: awsS3BucketName(),
              Key: zipKey,
            })
          )
          .catch(() => undefined);
      }
      return NextResponse.json({ cancelled: true });
    }

    const built = await buildContext(formData);
    if ("error" in built) return badRequest(built.error);

    if (mode === "preview") {
      return NextResponse.json({ preview: previewReport(built.context) });
    }
    if (mode === "commit") {
      // Resumable chunk: the client loops offset=nextOffset until
      // done; re-running a chunk is safe (importCode update key).
      const url = new URL(req.url);
      const plan = importChunkPlan(
        built.context.products.length,
        url.searchParams.get("offset"),
        url.searchParams.get("limit") ?? undefined
      );
      const result = await commitImport(built.context, plan);
      for (const id of result.processedIds) revalidateProduct(id);
      return NextResponse.json({ result });
    }
    return badRequest("وضع غير معروف");
  } catch (error) {
    console.error("[EASY_IMPORT]", error);
    return NextResponse.json(
      { error: "حدث خطأ أثناء الاستيراد" },
      { status: 500 }
    );
  }
}
