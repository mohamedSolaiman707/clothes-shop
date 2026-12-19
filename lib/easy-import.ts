// Easy-import phase: pure parsing/matching logic for the Excel + ZIP
// bulk import (admin «استيراد منتجات»). Kept dependency-free and
// side-effect-free so it can be unit-checked in Node; the API route
// (app/api/products/import/easy) owns DB + S3 work.
//
// Sheet format: ONE ROW PER PRODUCT with Arabic headers (English
// aliases accepted):
//   الكود | اسم المنتج | السعر | الخصم % | التصنيف | الألوان |
//   المقاسات | المخزون | الوصف
// Colors/sizes are separated inside one cell (، or , or ; or |).
// Stock is either one number applied to every variant, or per-size
// pairs like «M:20، L:15». The code (SKU) is the update key: importing
// the same code again updates that product instead of duplicating it.
//
// ZIP format: a folder per product code (TS-BLK/1.jpg — first image is
// the main one) OR flat files named CODE-1.jpg / CODE_1.jpg, with an
// optional color suffix (CODE-أسود-1.jpg). Matching is
// case-insensitive on the code.

import { cleanSizeName, normalizeSizeName } from "./sizes";
import {
  cleanAgeRange,
  genderFromImportValue,
  type ProductGender,
} from "./kids-theme";
import {
  validateGarmentMeasurements,
  type FabricStretch,
  type GarmentFitType,
  type GarmentMeasurement,
} from "./fit-engine";

export const EASY_IMPORT_MAX_PRODUCTS = 500;
export const EASY_IMPORT_MAX_IMAGES_PER_PRODUCT = 12;
/** S3 prefix for the temporary images ZIP (direct browser upload). */
export const EASY_IMPORT_TMP_PREFIX = "products/import-tmp/";
export const EASY_IMPORT_MAX_ZIP_BYTES = 150 * 1024 * 1024;
export const EASY_IMPORT_MAX_IMAGE_BYTES = 10 * 1024 * 1024;

export type EasyImportRowError = { row: number; reason: string };

export type EasyImportProduct = {
  rowNumber: number;
  /** Code as written in the sheet (display form). */
  code: string;
  /** Uppercase code — the stored update key (Product.importCode). */
  codeKey: string;
  name: string;
  price: number;
  discount: number;
  category: string;
  colors: string[];
  /** Size display names, de-duplicated by normalized name. */
  sizes: string[];
  /** Stock applied to every variant unless stockBySize overrides. */
  defaultStock: number;
  /** normalized size name -> stock (per-size format). */
  stockBySize: Record<string, number>;
  description: string;
  // Fit Engine phase (optional columns): undefined = column absent or
  // cell empty — an update then leaves stored fit data untouched.
  fitType?: GarmentFitType;
  fabricStretch?: FabricStretch;
  garmentMeasurements?: GarmentMeasurement[];
  // Kids theme (optional columns): age range in months.
  ageMinMonths?: number;
  ageMaxMonths?: number;
  // Kids-fixes (optional «النوع» column): undefined = absent/empty, an
  // update then leaves the stored gender untouched (same as age).
  gender?: ProductGender;
};

export type EasyImportParseResult = {
  products: EasyImportProduct[];
  errors: EasyImportRowError[];
  /** Set when the file itself is unusable (missing columns etc.). */
  fatal?: string;
};

/** Convert Arabic-Indic / Persian digits and strip % signs. */
export function normalizeDigits(raw: string): string {
  return raw
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[%٪]/g, "")
    .trim();
}

function parseNumber(raw: string): number {
  const cleaned = normalizeDigits(raw).replace(/٬/g, "").replace(/\s/g, "");
  if (!cleaned) return NaN;
  // Accept a decimal comma only when there is no decimal point.
  const normalized = cleaned.includes(".")
    ? cleaned.replace(/,/g, "")
    : cleaned.replace(",", ".");
  return Number(normalized);
}

/** Split a colors/sizes cell on Arabic or Latin separators. */
export function splitListCell(raw: string): string[] {
  return raw
    .split(/[,،;؛|/]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

const HEADER_ALIASES: Record<string, string[]> = {
  code: ["الكود", "كود", "كود المنتج", "code", "sku", "product_code"],
  name: ["اسم المنتج", "الاسم", "المنتج", "name", "product_name", "title"],
  price: ["السعر", "سعر", "price"],
  discount: ["الخصم", "الخصم %", "نسبة الخصم", "discount"],
  category: ["التصنيف", "القسم", "category"],
  colors: ["الألوان", "الالوان", "اللون", "colors", "color"],
  sizes: ["المقاسات", "المقاس", "sizes", "size"],
  stock: ["المخزون", "الكمية", "stock", "quantity"],
  description: ["الوصف", "description"],
  // Fit Engine phase: optional «مساعد المقاس» columns.
  fitType: ["نوع القصة", "نوع القصّة", "القصّة", "القصة", "fit_type", "fit"],
  fabricStretch: ["مطاطية القماش", "المطاطية", "مطاطية", "stretch"],
  garmentMeasurements: [
    "قياسات المقاسات",
    "قياسات القطعة",
    "القياسات",
    "measurements",
  ],
  // Kids theme «حضن الأم» optional age columns (months).
  ageMinMonths: ["العمر من (شهر)", "العمر من", "age_min_months", "age_min"],
  ageMaxMonths: ["العمر إلى (شهر)", "العمر إلى", "العمر لحد", "age_max_months", "age_max"],
  // Kids-fixes optional gender column (بناتي/ولادي/للجميع).
  gender: ["النوع", "نوع", "الجنس", "gender"],
};

function normalizeHeader(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, " ");
}

const REQUIRED_FIELDS = ["code", "name", "price", "category", "sizes"];
const FIELD_LABELS: Record<string, string> = {
  code: "الكود",
  name: "اسم المنتج",
  price: "السعر",
  category: "التصنيف",
  sizes: "المقاسات",
};

const CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9-_]*$/;

/** Canonical display for a size (2XL is stored/shown as XXL). */
export function canonicalSizeDisplay(name: string): string {
  const cleaned = cleanSizeName(name);
  const key = normalizeSizeName(cleaned);
  const aliases: Record<string, string> = {
    xxl: "XXL",
    xxxl: "XXXL",
    xxxxl: "XXXXL",
    xxs: "XXS",
  };
  if (aliases[key] && /^[0-9]/.test(cleaned)) return aliases[key];
  // Letter sizes display uppercase (m -> M, xl -> XL); numeric as-is.
  if (/^[a-zA-Z]+$/.test(cleaned)) return cleaned.toUpperCase();
  return cleaned;
}

function parseStock(
  raw: string,
  sizes: string[]
): { defaultStock: number; stockBySize: Record<string, number> } | { error: string } {
  const cell = raw.trim();
  if (!cell) return { defaultStock: 0, stockBySize: {} };

  // Per-size format: «M:20، L:15» (also = instead of :).
  if (/[:=]/.test(cell)) {
    const stockBySize: Record<string, number> = {};
    const known = new Set(sizes.map((s) => normalizeSizeName(s)));
    for (const part of splitListCell(cell)) {
      const match = part.match(/^(.+?)\s*[:=]\s*(.+)$/);
      if (!match) {
        return { error: `صيغة المخزون «${part}» غير مفهومة — اكتبها مثل M:20` };
      }
      const sizeKey = normalizeSizeName(match[1]);
      if (!known.has(sizeKey)) {
        return {
          error: `المقاس «${match[1].trim()}» في عمود المخزون مش موجود في عمود المقاسات`,
        };
      }
      const qty = parseNumber(match[2]);
      if (!Number.isInteger(qty) || qty < 0) {
        return { error: `كمية المخزون للمقاس «${match[1].trim()}» غير صالحة` };
      }
      stockBySize[sizeKey] = qty;
    }
    return { defaultStock: 0, stockBySize };
  }

  const qty = parseNumber(cell);
  if (!Number.isInteger(qty) || qty < 0) {
    return {
      error: "المخزون غير صالح — اكتب رقمًا واحدًا أو بصيغة M:20، L:15",
    };
  }
  return { defaultStock: qty, stockBySize: {} };
}

const FIT_TYPE_ALIASES: Record<string, GarmentFitType> = {
  "سليم": "slim",
  slim: "slim",
  "عادية": "regular",
  "عادي": "regular",
  regular: "regular",
  "أوفرسايز": "oversize",
  "اوفرسايز": "oversize",
  oversize: "oversize",
};

const STRETCH_ALIASES: Record<string, FabricStretch> = {
  "بدون": "none",
  "لا يوجد": "none",
  "من غير مطاطية": "none",
  none: "none",
  "خفيفة": "low",
  "مطاطية خفيفة": "low",
  low: "low",
  "عالية": "high",
  "مطاطية عالية": "high",
  high: "high",
};

/**
 * Fit Engine measurements cell: «M:50/42/70، L:53//72» —
 * size:عرض الصدر/عرض الوسط/الطول (flat widths, cm; waist/length may be
 * left empty). Split on Arabic/Latin list separators but NOT on "/",
 * which separates the three numbers inside one size.
 */
function parseMeasurementsCell(
  raw: string,
  sizes: string[]
): { measurements: GarmentMeasurement[] } | { error: string } {
  const rows: GarmentMeasurement[] = [];
  for (const part of raw.split(/[,،;؛|]+/).map((p) => p.trim()).filter(Boolean)) {
    const match = part.match(/^(.+?)\s*[:=]\s*(.+)$/);
    if (!match) {
      return {
        error: `صيغة القياسات «${part}» غير مفهومة — اكتبها مثل M:50/42/70`,
      };
    }
    const sizeName = canonicalSizeDisplay(match[1].trim());
    const numbers = match[2].split("/").map((n) => n.trim());
    if (numbers.length > 3) {
      return {
        error: `قياسات مقاس ${sizeName} فيها أرقام زيادة — الصيغة: صدر/وسط/طول`,
      };
    }
    const value = (index: number): number | null => {
      const cell = numbers[index];
      if (!cell) return null;
      const parsed = parseNumber(cell);
      return Number.isNaN(parsed) ? NaN : parsed;
    };
    rows.push({
      size: sizeName,
      chestCm: value(0),
      waistCm: value(1),
      lengthCm: value(2),
    });
  }
  const checked = validateGarmentMeasurements(rows, sizes);
  if (!checked.ok) return { error: checked.error };
  return { measurements: checked.measurements };
}

/**
 * Parse sheet rows (header first) into products + per-row Arabic
 * errors. Valid rows always survive; bad rows are reported, never
 * silently dropped.
 */
export function parseEasyImportSheet(rows: string[][]): EasyImportParseResult {
  const nonEmpty = rows.filter((r) => r.some((c) => String(c ?? "").trim() !== ""));
  if (nonEmpty.length === 0) {
    return { products: [], errors: [], fatal: "الملف فارغ" };
  }

  const header = nonEmpty[0].map((h) => normalizeHeader(String(h ?? "")));
  const colIndex = new Map<string, number>();
  for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
    const idx = header.findIndex((h) => aliases.includes(h));
    if (idx !== -1) colIndex.set(field, idx);
  }
  const missing = REQUIRED_FIELDS.filter((f) => !colIndex.has(f));
  if (missing.length > 0) {
    return {
      products: [],
      errors: [],
      fatal: `أعمدة مطلوبة مفقودة من الملف: ${missing
        .map((f) => FIELD_LABELS[f])
        .join("، ")} — نزّل القالب الجاهز وعبّيه`,
    };
  }

  const get = (cells: string[], field: string): string => {
    const i = colIndex.get(field);
    return i === undefined ? "" : String(cells[i] ?? "").trim();
  };

  const dataRows = nonEmpty.slice(1);
  if (dataRows.length === 0) {
    return { products: [], errors: [], fatal: "لا توجد صفوف بيانات في الملف" };
  }
  if (dataRows.length > EASY_IMPORT_MAX_PRODUCTS) {
    return {
      products: [],
      errors: [],
      fatal: `الملف فيه ${dataRows.length} منتج والحد الأقصى ${EASY_IMPORT_MAX_PRODUCTS} منتج في المرة الواحدة — قسّم الملف`,
    };
  }

  const products: EasyImportProduct[] = [];
  const errors: EasyImportRowError[] = [];
  const seenCodes = new Map<string, number>();

  dataRows.forEach((cells, i) => {
    const rowNumber = i + 2; // header is row 1, as in a spreadsheet
    const reasons: string[] = [];

    const code = get(cells, "code");
    if (!code) {
      reasons.push("الكود مطلوب — هو مفتاح تحديث المنتج بعد كده");
    } else if (code.length > 40 || !CODE_PATTERN.test(code)) {
      reasons.push(
        "الكود لازم يكون حروف إنجليزية وأرقام وشرطات بس (مثل TS-BLK) عشان يطابق أسماء الصور"
      );
    }
    const codeKey = code.toUpperCase();
    if (code && seenCodes.has(codeKey)) {
      reasons.push(
        `الكود «${code}» مكرر — ظهر قبل كده في صف ${seenCodes.get(codeKey)}`
      );
    }

    const name = get(cells, "name");
    if (name.length < 4) reasons.push("اسم المنتج قصير جدًا (4 أحرف على الأقل)");

    const price = parseNumber(get(cells, "price"));
    if (Number.isNaN(price) || price <= 0) reasons.push("السعر غير صالح");

    let discount = 0;
    const discountRaw = get(cells, "discount");
    if (discountRaw) {
      discount = parseNumber(discountRaw);
      if (Number.isNaN(discount) || discount < 0 || discount > 100) {
        reasons.push("نسبة الخصم غير صالحة (من 0 إلى 100)");
      }
    }

    const category = get(cells, "category");
    if (!category) reasons.push("التصنيف مطلوب");

    const colors = Array.from(
      new Map(
        splitListCell(get(cells, "colors")).map(
          (c) => [c.toLowerCase(), c] as const
        )
      ).values()
    );

    const sizesRaw = splitListCell(get(cells, "sizes"));
    const sizes = Array.from(
      new Map(
        sizesRaw.map(
          (s) =>
            [normalizeSizeName(s), canonicalSizeDisplay(s)] as const
        )
      ).values()
    );
    if (sizes.length === 0) reasons.push("المقاسات مطلوبة — اكتبها مثل M، L، XL");

    const stock = parseStock(get(cells, "stock"), sizes);
    if ("error" in stock) reasons.push(stock.error);

    const description = get(cells, "description") || name;
    if (description.length < 4) {
      reasons.push("وصف المنتج قصير جدًا (4 أحرف على الأقل)");
    }

    // Fit Engine optional columns: empty cell = leave stored fit data
    // untouched on update; a filled cell must be valid or the row fails
    // with an Arabic reason (never silently dropped).
    let fitType: GarmentFitType | undefined;
    const fitTypeRaw = get(cells, "fitType");
    if (fitTypeRaw) {
      fitType = FIT_TYPE_ALIASES[fitTypeRaw.trim().toLowerCase()];
      if (!fitType)
        reasons.push("نوع القصّة غير مفهوم — اكتب: سليم أو عادية أو أوفرسايز");
    }
    let fabricStretch: FabricStretch | undefined;
    const stretchRaw = get(cells, "fabricStretch");
    if (stretchRaw) {
      fabricStretch = STRETCH_ALIASES[stretchRaw.trim().toLowerCase()];
      if (!fabricStretch)
        reasons.push("مطاطية القماش غير مفهومة — اكتب: بدون أو خفيفة أو عالية");
    }
    let garmentMeasurements: GarmentMeasurement[] | undefined;
    const measurementsRaw = get(cells, "garmentMeasurements");
    if (measurementsRaw) {
      const parsed = parseMeasurementsCell(measurementsRaw, sizes);
      if ("error" in parsed) reasons.push(parsed.error);
      else garmentMeasurements = parsed.measurements;
    }

    let ageMinMonths: number | undefined;
    let ageMaxMonths: number | undefined;
    const ageMinRaw = get(cells, "ageMinMonths");
    const ageMaxRaw = get(cells, "ageMaxMonths");
    if (ageMinRaw || ageMaxRaw) {
      const cleaned = cleanAgeRange(
        ageMinRaw ? parseNumber(ageMinRaw) : null,
        ageMaxRaw ? parseNumber(ageMaxRaw) : null
      );
      if (cleaned.ageMinMonths == null || cleaned.ageMaxMonths == null) {
        reasons.push("العمر غير صالح — اكتب العمر من وإلى بالشهور، مثل 0 و 3");
      } else {
        ageMinMonths = cleaned.ageMinMonths;
        ageMaxMonths = cleaned.ageMaxMonths;
      }
    }

    let gender: ProductGender | undefined;
    const genderRaw = get(cells, "gender");
    if (genderRaw) {
      const parsedGender = genderFromImportValue(genderRaw);
      if (!parsedGender) {
        reasons.push(
          "النوع غير مفهوم — اكتب: بناتي أو ولادي أو للجميع"
        );
      } else {
        gender = parsedGender;
      }
    }

    if (reasons.length > 0 || "error" in stock) {
      errors.push({ row: rowNumber, reason: reasons.join("؛ ") });
      return;
    }

    seenCodes.set(codeKey, rowNumber);
    products.push({
      rowNumber,
      code,
      codeKey,
      name,
      price,
      discount,
      category,
      colors,
      sizes,
      defaultStock: stock.defaultStock,
      stockBySize: stock.stockBySize,
      description,
      fitType,
      fabricStretch,
      garmentMeasurements,
      ageMinMonths,
      ageMaxMonths,
      gender,
    });
  });

  return { products, errors };
}

/** Stock for one variant size of a parsed product. */
export function stockForSize(product: EasyImportProduct, sizeName: string): number {
  const bySize = product.stockBySize[normalizeSizeName(sizeName)];
  return bySize === undefined ? product.defaultStock : bySize;
}

// ---------------------------------------------------------------------
// ZIP image matching
// ---------------------------------------------------------------------

export type ZipImageEntry = { path: string; size: number };

export type MatchedImage = {
  path: string;
  fileName: string;
  /** Color from the filename suffix, when present and meaningful. */
  color: string | null;
  /** Sort position inside the product gallery (first = main image). */
  sortKey: number;
};

export type ImageMatchResult = {
  /** codeKey -> matched images, gallery order. */
  byCode: Map<string, MatchedImage[]>;
  /** Image paths that match no product code in the sheet. */
  orphans: string[];
  /** Non-image / hidden / system entries that were skipped. */
  ignored: string[];
  /** Matched images dropped for exceeding the per-product cap. */
  overCap: string[];
};

const IMAGE_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp"]);
// Filename suffixes that describe a view, not a color.
const VIEW_WORDS = new Set([
  "front", "back", "side", "main", "cover", "أمامي", "امامي", "خلفي",
  "جانبي", "رئيسي", "رئيسية",
]);

export function imageExtension(path: string): string {
  const match = path.toLowerCase().match(/\.([a-z0-9]+)$/);
  return match ? match[1] : "";
}

function trailingNumber(stem: string): number {
  const match = stem.match(/(\d+)\s*$/);
  return match ? parseInt(match[1], 10) : 0;
}

/**
 * Match ZIP entries to product codes. Folder form (CODE/1.jpg, also
 * nested under a wrapper folder) and flat form (CODE-1.jpg,
 * CODE_أسود_2.jpg) are both accepted; the longest matching code wins
 * so TS-BLK-2 is never claimed by code TS.
 */
export function matchZipImages(
  entries: ZipImageEntry[],
  codeKeys: string[]
): ImageMatchResult {
  const byCode = new Map<string, MatchedImage[]>();
  const orphans: string[] = [];
  const ignored: string[] = [];
  const overCap: string[] = [];

  const sortedCodes = [...codeKeys].sort((a, b) => b.length - a.length);

  for (const entry of entries) {
    const path = entry.path.replace(/\\/g, "/");
    const parts = path.split("/").filter(Boolean);
    const fileName = parts[parts.length - 1] ?? "";
    if (
      path.includes("__MACOSX") ||
      fileName.startsWith(".") ||
      parts.some((p) => p.startsWith("."))
    ) {
      ignored.push(path);
      continue;
    }
    if (!IMAGE_EXTENSIONS.has(imageExtension(fileName))) {
      ignored.push(path);
      continue;
    }

    const stem = fileName.replace(/\.[^.]*$/, "");
    let matchedCode: string | null = null;
    let color: string | null = null;
    let sortKey = trailingNumber(stem);

    // Folder form: any parent folder named exactly like a code.
    const folderParts = parts.slice(0, -1);
    for (const folder of folderParts) {
      const hit = sortedCodes.find(
        (c) => c.toLowerCase() === folder.toLowerCase()
      );
      if (hit) {
        matchedCode = hit;
        break;
      }
    }

    if (matchedCode) {
      // Inside the folder, a stem like «أسود-1» carries the color.
      const colorPart = stem.replace(/[-_]?\d+\s*$/, "").trim();
      if (colorPart && !VIEW_WORDS.has(colorPart.toLowerCase())) {
        color = colorPart;
      }
      if (!sortKey) sortKey = 1;
    } else {
      // Flat form: CODE, CODE-1, CODE_1, CODE-أسود-1, CODE-أسود.
      for (const code of sortedCodes) {
        const lowerStem = stem.toLowerCase();
        const lowerCode = code.toLowerCase();
        if (lowerStem === lowerCode) {
          matchedCode = code;
          sortKey = 1;
          break;
        }
        if (
          lowerStem.startsWith(lowerCode + "-") ||
          lowerStem.startsWith(lowerCode + "_")
        ) {
          matchedCode = code;
          const rest = stem.slice(code.length + 1);
          const colorPart = rest.replace(/[-_]?\d+\s*$/, "").trim();
          if (
            colorPart &&
            !/^\d+$/.test(colorPart) &&
            !VIEW_WORDS.has(colorPart.toLowerCase())
          ) {
            color = colorPart;
          }
          if (!sortKey) sortKey = 1;
          break;
        }
      }
    }

    if (!matchedCode) {
      orphans.push(path);
      continue;
    }

    const list = byCode.get(matchedCode) ?? [];
    list.push({ path, fileName, color, sortKey });
    byCode.set(matchedCode, list);
  }

  byCode.forEach((list, code) => {
    list.sort(
      (a, b) => a.sortKey - b.sortKey || a.fileName.localeCompare(b.fileName)
    );
    if (list.length > EASY_IMPORT_MAX_IMAGES_PER_PRODUCT) {
      overCap.push(
        ...list
          .slice(EASY_IMPORT_MAX_IMAGES_PER_PRODUCT)
          .map((img) => img.path)
      );
      byCode.set(code, list.slice(0, EASY_IMPORT_MAX_IMAGES_PER_PRODUCT));
    }
  });

  return { byCode, orphans, ignored, overCap };
}

/**
 * Colors a product ends up with: sheet colors plus any color named in
 * its image filenames (auto-created, reported in the preview).
 */
export function mergeProductColors(
  sheetColors: string[],
  images: MatchedImage[]
): { colors: string[]; addedFromImages: string[] } {
  const colors = [...sheetColors];
  const addedFromImages: string[] = [];
  for (const img of images) {
    if (!img.color) continue;
    const existing = colors.find(
      (c) => c.toLowerCase() === img.color!.toLowerCase()
    );
    if (existing) {
      img.color = existing; // canonical sheet spelling
    } else if (
      !addedFromImages.some(
        (c) => c.toLowerCase() === img.color!.toLowerCase()
      )
    ) {
      addedFromImages.push(img.color);
      colors.push(img.color);
    }
  }
  return { colors, addedFromImages };
}

// ---------------------------------------------------------------------
// Kids-demo repair: image URL/key validation + idempotent merge
// ---------------------------------------------------------------------
// Live defect (2026-12-19): the 12 kids products imported with EMPTY
// image lists and the card rendered `…amazonaws.comundefined`. The
// commit path silently skipped images (no ZIP/entry) and saved the
// product imageless with no report line. These pure helpers are the
// guard: a key/URL is validated before upload/persist, broken stored
// entries are purged on re-import, and merging is deduped so
// re-importing the same Excel+ZIP repairs images with no duplicates.

/** Deterministic S3 key for one imported image (repair = overwrite). */
export function importImageKey(codeKey: string, fileName: string): string {
  const safe = fileName
    .replace(/[^A-Za-z0-9\u0600-\u06FF._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `products/import/${codeKey}/${safe}`;
}

/**
 * A key/URL may be persisted only when it is a real path: non-empty,
 * no whitespace, an image extension, and no literal "undefined"/"null"
 * segment (the stringified JS hole behind the live broken images).
 */
export function isValidImportImageKey(key: unknown): key is string {
  if (typeof key !== "string") return false;
  const trimmed = key.trim();
  if (!trimmed || /\s/.test(trimmed)) return false;
  const segments = trimmed.split("/").filter(Boolean);
  if (segments.length < 2) return false;
  if (
    segments.some((s) => {
      const lower = s.toLowerCase();
      return lower === "undefined" || lower === "null";
    })
  ) {
    return false;
  }
  return IMAGE_EXTENSIONS.has(imageExtension(trimmed));
}

/** Stored image entry validity (path or full URL form). */
export function isValidStoredImportImage(url: unknown): url is string {
  if (typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed || /\s/.test(trimmed)) return false;
  const segments = trimmed.split(/[/?#]/).filter(Boolean);
  if (segments.length === 0) return false;
  return !segments.some((s) => {
    const lower = s.toLowerCase();
    return lower === "undefined" || lower === "null";
  });
}

export type ImportImageEntry = { url: string; color: string | null };

/**
 * Merge existing + freshly uploaded images for an update/repair:
 * broken stored entries (empty/"undefined") are dropped so a
 * re-import replaces them, duplicates collapse by URL (first wins,
 * existing gallery order first), invalid new entries never persist.
 */
export function mergeImportedImages(
  existing: ImportImageEntry[],
  fresh: ImportImageEntry[]
): ImportImageEntry[] {
  const seen = new Set<string>();
  const merged: ImportImageEntry[] = [];
  for (const entry of [...existing, ...fresh]) {
    if (!isValidStoredImportImage(entry?.url)) continue;
    const url = entry.url.trim();
    if (seen.has(url)) continue;
    seen.add(url);
    merged.push({ url, color: entry.color ?? null });
  }
  return merged;
}
