import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { parseCsv } from "@/lib/csv";
import { validateVariantsInput } from "@/lib/variant-validation";
import { DEFAULT_COLOR } from "@/lib/variants";
import { revalidateCatalog } from "@/lib/revalidate-catalog";
import { refreshProductsScaleFields } from "@/lib/catalog-counters-server";

// Phase 4: bulk product import from CSV (admin-only).
//
// Format: ONE ROW PER VARIANT COMBINATION with columns
//   product_name, price, discount, description, category, color, size,
//   stock, variant_price, sku, image_urls
// (image_urls is a comma-separated list inside one quoted cell.)
//
// Rows sharing product_name + category group into one product; the
// product-level fields (price, discount, description) are read from the
// group's first row. ALL rows are validated first; products whose rows
// are valid get imported, and every problem is reported back per row
// (file row number, header = row 1) with an Arabic reason — partial
// success is the expected behavior.
//
// Rules shared with the single-product form (Phase 1): variant
// validation goes through lib/variant-validation (same helper as
// POST /api/product). Colors are free text on the product, so new colors
// are created on the fly; sizes must already exist for the category.

const BUCKET_BASE =
  "https://mo-clothes-shop-images.s3.eu-north-1.amazonaws.com";

const REQUIRED_COLUMNS = ["product_name", "price", "category", "size"];

type RowError = { row: number; reason: string };

type ParsedRow = {
  rowNumber: number;
  productName: string;
  priceRaw: string;
  discountRaw: string;
  description: string;
  category: string;
  color: string;
  size: string;
  stockRaw: string;
  variantPriceRaw: string;
  sku: string;
  imageUrls: string[];
};

/** Bucket URLs are stored as S3 paths (the storefront prefixes the
 * bucket base itself); plain paths are kept as-is. */
function normalizeImageUrl(raw: string): string {
  const url = raw.trim();
  if (!url) return "";
  if (url.startsWith(BUCKET_BASE)) {
    return url.slice(BUCKET_BASE.length) || "/";
  }
  return url.startsWith("/") ? url : `/${url}`;
}

function isForeignAbsoluteUrl(raw: string): boolean {
  const url = raw.trim();
  return (
    (url.startsWith("http://") || url.startsWith("https://")) &&
    !url.startsWith(BUCKET_BASE)
  );
}

export async function POST(req: Request) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "لم يتم إرفاق ملف CSV" },
        { status: 400 }
      );
    }

    const table = parseCsv(await file.text());
    if (table.length === 0) {
      return NextResponse.json({ error: "الملف فارغ" }, { status: 400 });
    }

    const header = table[0].map((h) => h.trim().toLowerCase());
    const colIndex = new Map(header.map((h, i) => [h, i] as const));
    const missing = REQUIRED_COLUMNS.filter((c) => !colIndex.has(c));
    if (missing.length > 0) {
      return NextResponse.json(
        { error: `أعمدة مطلوبة مفقودة من الملف: ${missing.join(", ")}` },
        { status: 400 }
      );
    }

    const get = (cells: string[], col: string): string => {
      const i = colIndex.get(col);
      return i === undefined ? "" : (cells[i] ?? "").trim();
    };

    const parsedRows: ParsedRow[] = [];
    for (let r = 1; r < table.length; r++) {
      const cells = table[r];
      parsedRows.push({
        rowNumber: r + 1, // header is row 1, as in a spreadsheet
        productName: get(cells, "product_name"),
        priceRaw: get(cells, "price"),
        discountRaw: get(cells, "discount"),
        description: get(cells, "description"),
        category: get(cells, "category"),
        color: get(cells, "color"),
        size: get(cells, "size"),
        stockRaw: get(cells, "stock"),
        variantPriceRaw: get(cells, "variant_price"),
        sku: get(cells, "sku"),
        imageUrls: get(cells, "image_urls")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      });
    }

    if (parsedRows.length === 0) {
      return NextResponse.json(
        { error: "لا توجد صفوف بيانات في الملف" },
        { status: 400 }
      );
    }

    const failedRows: RowError[] = [];

    // Group rows into products by (product_name + category).
    const groups = new Map<string, ParsedRow[]>();
    for (const row of parsedRows) {
      const key = `${row.productName}||${row.category}`;
      const list = groups.get(key) ?? [];
      list.push(row);
      groups.set(key, list);
    }

    // ZOMA scale: legacy CSV import is create-only (no importCode
    // resume key), so it is batch-capped per request instead of
    // chunked — big catalogs belong in the easy import, which
    // resumes by code. Split the file or use the easy import above.
    if (groups.size > 100) {
      return NextResponse.json(
        {
          error: `الملف فيه ${groups.size} منتج والحد الأقصى للاستيراد القديم 100 منتج في المرة — قسّم الملف، أو استخدم الاستيراد السهل فوق (بيشتغل على دفعات وبيكمل من مكان ما وقف)`,
        },
        { status: 400 }
      );
    }

    const allCategories = await db.category.findMany();
    const categoryByName = new Map<string, { id: string; category: string }>(
      allCategories.map(
        (c: { id: string; category: string }) =>
          [c.category.trim().toLowerCase(), c] as const
      )
    );

    let importedProducts = 0;
    let importedRows = 0;
    const importedTitles: string[] = [];
    const importedIds: string[] = [];

    for (const rows of Array.from(groups.values())) {
      const first = rows[0];

      // ---- Product-level validation (from the group's first row) ----
      const groupReasons: string[] = [];
      if (first.productName.length < 4) {
        groupReasons.push("اسم المنتج قصير جدًا (4 أحرف على الأقل)");
      }
      const price = Number(first.priceRaw);
      if (!first.priceRaw || Number.isNaN(price) || price <= 0) {
        groupReasons.push("سعر المنتج غير صالح");
      }
      let discount = 0;
      if (first.discountRaw) {
        discount = Number(first.discountRaw);
        if (Number.isNaN(discount) || discount < 0 || discount > 100) {
          groupReasons.push("نسبة الخصم غير صالحة (من 0 إلى 100)");
        }
      }
      const description = first.description || first.productName;
      if (description.length < 4) {
        groupReasons.push("وصف المنتج قصير جدًا (4 أحرف على الأقل)");
      }

      const category = categoryByName.get(first.category.trim().toLowerCase());
      if (!category) {
        groupReasons.push(
          `التصنيف «${first.category}» غير موجود — أنشئه أولًا من صفحة التصنيفات`
        );
      }

      if (groupReasons.length > 0 || !category) {
        const reason = groupReasons.join("؛ ");
        for (const row of rows) {
          failedRows.push({ row: row.rowNumber, reason });
        }
        continue;
      }

      // ---- Sizes available for this category ----
      const categorySizes = await db.categorySize.findMany({
        where: { categoryId: category.id },
        include: { size: true },
      });
      const sizeByName = new Map<string, { id: string; name: string }>(
        categorySizes.map(
          (cs: { size: { id: string; name: string } }) =>
            [cs.size.name.trim().toLowerCase(), cs.size] as const
        )
      );

      // ---- Per-row (variant) validation ----
      type ValidRow = {
        rowNumber: number;
        color: string;
        sizeId: string;
        stock: number;
        price?: number;
        sku?: string;
      };
      const validRows: ValidRow[] = [];
      const seenCombos = new Set<string>();
      const groupColors: string[] = [];
      const usedSizes = new Map<string, string>();

      for (const row of rows) {
        const rowReasons: string[] = [];

        const size = row.size
          ? sizeByName.get(row.size.trim().toLowerCase())
          : undefined;
        if (!row.size) {
          rowReasons.push("المقاس مطلوب في كل صف");
        } else if (!size) {
          rowReasons.push(
            `المقاس «${row.size}» غير موجود في مقاسات التصنيف «${category.category}» — أضفه أولًا من صفحة المقاسات`
          );
        }

        const stock = Number(row.stockRaw);
        if (
          row.stockRaw === "" ||
          !Number.isInteger(stock) ||
          stock < 0
        ) {
          rowReasons.push("كمية المخزون غير صالحة (رقم صحيح أكبر من أو يساوي صفر)");
        }

        let variantPrice: number | undefined;
        if (row.variantPriceRaw) {
          variantPrice = Number(row.variantPriceRaw);
          if (Number.isNaN(variantPrice) || variantPrice <= 0) {
            rowReasons.push("سعر التركيبة (variant_price) غير صالح");
          }
        }

        const color = row.color || DEFAULT_COLOR;
        if (size) {
          const combo = `${color}::${size.id}`;
          if (seenCombos.has(combo)) {
            rowReasons.push("تركيبة مكررة: نفس اللون والمقاس في أكثر من صف");
          } else {
            seenCombos.add(combo);
          }
        }

        if (rowReasons.length > 0) {
          failedRows.push({
            row: row.rowNumber,
            reason: rowReasons.join("؛ "),
          });
          continue;
        }

        validRows.push({
          rowNumber: row.rowNumber,
          color,
          sizeId: size!.id,
          stock,
          price: variantPrice,
          sku: row.sku || undefined,
        });
        if (row.color && !groupColors.includes(row.color)) {
          groupColors.push(row.color);
        }
        usedSizes.set(size!.id, size!.name);
      }

      if (validRows.length === 0) {
        continue; // product skipped — its row errors are already reported
      }

      // ---- Images: union of the group's rows, normalized to S3 paths ----
      const imageSet: string[] = [];
      for (const row of rows) {
        for (const raw of row.imageUrls) {
          if (isForeignAbsoluteUrl(raw)) {
            failedRows.push({
              row: row.rowNumber,
              reason: `رابط الصورة «${raw}» خارج مخزن صور المتجر — استخدم رابط صورة من مخزن المتجر (S3) أو مسارًا يبدأ بـ /`,
            });
            continue;
          }
          const normalized = normalizeImageUrl(raw);
          if (normalized && !imageSet.includes(normalized)) {
            imageSet.push(normalized);
          }
        }
      }

      // ---- Shared Phase 1 validation + creation ----
      const validation = validateVariantsInput({
        colors: groupColors,
        sizeIds: new Set(usedSizes.keys()),
        variants: validRows.map((v) => ({
          color: v.color,
          sizeId: v.sizeId,
          sku: v.sku,
          price: v.price,
          stock: v.stock,
        })),
      });
      if (!validation.ok) {
        for (const v of validRows) {
          failedRows.push({ row: v.rowNumber, reason: validation.error });
        }
        continue;
      }

      let finalPrice = 0;
      if (discount > 0) {
        finalPrice = price - (discount / 100) * price;
      }

      const createdProduct = await db.product.create({
        data: {
          title: first.productName,
          description,
          price,
          discount,
          finalPrice,
          featured: false,
          category: category.category,
          categoryId: category.id,
          imageURLs: imageSet,
          images: imageSet.map((url) => ({ url, color: null })),
          colors: validation.cleanColors,
          productSizes: {
            create: Array.from(usedSizes.entries()).map(([id, name]) => ({
              size: { connect: { id } },
              name,
            })),
          },
          variants: {
            create: validation.cleanVariants.map((v) => ({
              size: { connect: { id: v.sizeId } },
              color: v.color,
              sku: v.sku,
              price: v.price,
              stock: v.stock,
            })),
          },
        },
      });

      importedProducts++;
      importedIds.push(createdProduct.id);
      importedRows += validRows.length;
      importedTitles.push(first.productName);
    }

    failedRows.sort((a, b) => a.row - b.row);

    await refreshProductsScaleFields(importedIds);
    revalidateCatalog();
    return NextResponse.json({
      importedProducts,
      importedRows,
      failedRows,
      importedTitles,
    });
  } catch (error) {
    console.error("Error importing products:", error);
    return NextResponse.json(
      { error: "حدث خطأ أثناء الاستيراد" },
      { status: 500 }
    );
  }
}
