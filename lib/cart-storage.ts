// Cart persistence guard + ZOMA-ready sanitize.
//
// The cart lives in localStorage (zustand persist, key
// "cart-storage"). Old/foreign shapes must never crash the store or
// resurrect junk lines: anything that is not a recognizable cart is
// ignored (empty cart), and every recognizable line is sanitized —
// a line with a missing product (no id/title/category), no valid
// image (the old `undefined` image hole), a non-finite price, or an
// adult-category product (deleted from the ZOMA storefront) is
// DROPPED gracefully and the shopper gets one Arabic notice instead
// of a crash. Prices in the cart are display-only — checkout always
// recomputes from the DB.

// Adult-category check mirrors lib/kids-theme ADULT_CATEGORY_NAMES
// (inlined so this module stays dependency-free for its test loader).
const ADULT_CATEGORY_SET = new Set([
  "تيشيرتات", "تيشرتات", "قمصان", "بناطيل", "بنطلونات", "بكسرات",
  "بوكسرات", "سويت شيرتات", "سويتشرتات", "هوديز", "ملابس رجالي",
  "ملابس شبابي", "ملابس حريمي", "رجالي", "شبابي", "حريمي",
  "t-shirts", "tshirts", "shirts", "pants", "boxers", "sweatshirts",
  "hoodies", "men", "women",
]);

function isAdultCategoryName(name: string): boolean {
  const normalized = name
    .trim()
    .toLowerCase()
    .replace(/[ً-ٰٟ]/g, "")
    .replace(/ـ/g, "")
    .replace(/[إأآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ");
  return ADULT_CATEGORY_SET.has(normalized);
}

export const CART_STORAGE_VERSION = 4;

export const CART_SANITIZE_NOTICE =
  "شيلنا من سلتك منتجات مبقتش متاحة في متجر ZOMA، عشان تكمّلي تسوّقك من غير مشاكل.";

export interface StoredCartState {
  items: unknown[];
  governorate: string;
  checkoutAttempt: { key: string; fingerprint: string; uncertain: boolean } | null;
  /** Arabic notice when sanitize dropped at least one line. */
  sanitizedNotice: string | null;
}

/** Same validity rule as lib/images isValidStoredImagePath, inlined
 *  so this module stays dependency-light for the unit-test loader. */
function isValidImagePath(raw: unknown): raw is string {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed || /\s/.test(trimmed)) return false;
  const segments = trimmed.split(/[/?#]/).filter(Boolean);
  if (segments.length === 0) return false;
  return !segments.some((segment) => {
    const lower = segment.toLowerCase();
    return lower === "undefined" || lower === "null";
  });
}

function textValue(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return textValue(record.name ?? record.category ?? record.title);
  }
  return "";
}

function stringList(value: unknown): string[] {
  const raw = Array.isArray(value) ? value : typeof value === "string" ? [value] : [];
  return Array.from(new Set(raw.map(textValue).filter(Boolean)));
}

function safeVariants(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const variant = entry as Record<string, unknown>;
    const stock = Number(variant.stock);
    const price = Number(variant.price);
    return [{
      ...variant,
      color: textValue(variant.color),
      sizeId: textValue(variant.sizeId),
      stock: Number.isFinite(stock) ? Math.max(0, Math.floor(stock)) : 0,
      price: Number.isFinite(price) && price >= 0 ? price : null,
    }];
  });
}

/** Valid image paths carried by a cart line (either representation). */
export function cartLineImages(line: Record<string, unknown>): string[] {
  const fromUrls = stringList(line.imageURLs).filter(isValidImagePath);
  const fromImages = Array.isArray(line.images)
    ? line.images
        .map((img) =>
          img && typeof img === "object"
            ? (img as { url?: unknown }).url
            : null
        )
        .filter(isValidImagePath)
    : [];
  return Array.from(new Set([...fromUrls, ...fromImages]));
}

/**
 * Sanitize one persisted cart line. Returns the cleaned line, or
 * null when the line must be dropped (missing product, adult
 * category, no valid image, unusable price).
 */
export function sanitizeCartLine(
  value: unknown
): Record<string, unknown> | null {
  if (!value || typeof value !== "object") return null;
  const line = value as Record<string, unknown>;
  const id = textValue(line.id ?? line.productId);
  const title = textValue(line.title ?? line.name);
  const category = textValue(line.category);
  if (!id || !title || !category) return null;
  // Deleted/adult product from the old storefront: never resurrect it
  // in ZOMA — drop the line, the notice explains why.
  if (isAdultCategoryName(category)) return null;
  const price = Number(line.price);
  if (!Number.isFinite(price) || price < 0) return null;
  const images = cartLineImages(line);
  if (images.length === 0) return null;
  const quantity = Math.min(
    99,
    Math.max(1, Math.floor(Number(line.quantity)) || 1)
  );
  const finalPrice = Number(line.finalPrice);
  const unitPrice =
    Number.isFinite(finalPrice) && finalPrice > 0 && finalPrice < price
      ? finalPrice
      : price;
  const embedded = Array.isArray(line.images)
    ? line.images.filter(
        (img) =>
          img &&
          typeof img === "object" &&
          isValidImagePath((img as { url?: unknown }).url)
      )
    : [];
  const stock = Number(line.stock);
  const discount = Number(line.discount);
  return {
    id,
    title,
    category,
    description: textValue(line.description),
    price,
    finalPrice:
      Number.isFinite(finalPrice) && finalPrice > 0 && finalPrice < price
        ? finalPrice
        : null,
    discount: Number.isFinite(discount) && discount > 0 ? discount : null,
    featured: line.featured === true,
    imageURLs: images,
    images: embedded.map((img) => ({
      url: (img as { url: string }).url,
      color: textValue((img as { color?: unknown }).color) || null,
    })),
    colors: stringList(line.colors),
    variants: safeVariants(line.variants),
    productSizes: Array.isArray(line.productSizes)
      ? line.productSizes.filter(
          (entry) => entry && typeof entry === "object"
        )
      : [],
    size: textValue(line.size),
    color: textValue(line.color),
    variantId: textValue(line.variantId) || undefined,
    stock:
      Number.isFinite(stock) && stock >= 0 ? Math.floor(stock) : undefined,
    categoryId: textValue(line.categoryId) || undefined,
    ageMinMonths:
      Number.isFinite(Number(line.ageMinMonths)) && line.ageMinMonths != null
        ? Number(line.ageMinMonths)
        : null,
    ageMaxMonths:
      Number.isFinite(Number(line.ageMaxMonths)) && line.ageMaxMonths != null
        ? Number(line.ageMaxMonths)
        : null,
    gender: textValue(line.gender) || null,
    quantity,
    totalPrice: Math.round(unitPrice * quantity * 100) / 100,
  };
}

/** Sanitize a whole persisted line list; counts what was dropped. */
export function sanitizeCartItems(rawItems: unknown): {
  items: Record<string, unknown>[];
  droppedCount: number;
} {
  if (!Array.isArray(rawItems)) return { items: [], droppedCount: 0 };
  const items: Record<string, unknown>[] = [];
  let droppedCount = 0;
  for (const raw of rawItems) {
    const clean = sanitizeCartLine(raw);
    if (clean) items.push(clean);
    else droppedCount += 1;
  }
  return { items, droppedCount };
}

/**
 * Migrate/normalize a persisted cart payload of any vintage:
 * - current shape { items, governorate } (any known version): kept,
 *   lines sanitized (invalid/adult/imageless dropped + notice);
 * - bare array of lines (pre-zustand shape): adopted as items;
 * - anything else / newer unknown version: ignored (empty cart)
 *   rather than guessed at.
 */
export function migrateCartState(
  persisted: unknown,
  version: number
): StoredCartState {
  const empty: StoredCartState = {
    items: [], governorate: "", checkoutAttempt: null, sanitizedNotice: null,
  };
  if (version > CART_STORAGE_VERSION) return empty;
  const rawItems = Array.isArray(persisted)
    ? persisted
    : persisted && typeof persisted === "object"
      ? (persisted as { items?: unknown }).items
      : null;
  if (!Array.isArray(rawItems)) return empty;
  const { items, droppedCount } = sanitizeCartItems(rawItems);
  const governorate =
    persisted && typeof persisted === "object" && !Array.isArray(persisted)
      ? (persisted as { governorate?: unknown }).governorate
      : "";
  const rawAttempt = persisted && typeof persisted === "object" && !Array.isArray(persisted) ? (persisted as {checkoutAttempt?:unknown}).checkoutAttempt : null;
  const attempt = rawAttempt && typeof rawAttempt === "object" ? rawAttempt as Record<string,unknown> : null;
  const checkoutAttempt = attempt && typeof attempt.key === "string" && /^[A-Za-z0-9_-]{16,128}$/.test(attempt.key) && typeof attempt.fingerprint === "string" ? {key:attempt.key,fingerprint:attempt.fingerprint,uncertain:attempt.uncertain===true} : null;
  return { items, governorate: typeof governorate === "string" ? governorate : "", checkoutAttempt: items.length ? checkoutAttempt : null, sanitizedNotice: droppedCount > 0 ? CART_SANITIZE_NOTICE : null };
}
