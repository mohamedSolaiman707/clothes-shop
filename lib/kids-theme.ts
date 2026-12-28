// ZOMA-ready phase: pure helpers for the store theme, product age
// ranges, and gift wrap. No DB/React imports so the unit tests can
// load this file directly (scripts/test-kids-theme.mjs).
//
// ZOMA is the default AND only storefront identity: the theme lives
// in StoreSetting key "store_theme", an absent/garbage/legacy
// "street" value all resolve to "zoma", and only an explicit "kids"
// (advanced fallback in admin settings) keeps the generic kids
// identity. There is no street storefront anymore.

export const STORE_THEME_KEY = "store_theme";
export const GIFT_WRAP_FEE_KEY = "gift_wrap_fee";
export const GIFT_WRAP_ENABLED_KEY = "gift_wrap_enabled";
export const GIFT_WRAP_FREE_ABOVE_KEY = "gift_wrap_free_above";

export type StoreTheme = "street" | "kids" | "zoma";

export function parseStoreTheme(value: unknown): StoreTheme {
  // ZOMA-only: absent, garbage, and the legacy stored "street" value
  // all map to ZOMA. Only an explicit "kids" survives (advanced
  // fallback), so the storefront can never flip back by accident.
  return value === "kids" ? "kids" : "zoma";
}

/** Kids features (age/gender, مقاس طفلي, feminine copy) run in the
 *  ZOMA storefront and the generic kids fallback. A stale "street"
 *  value is legacy for ZOMA, so it is kids-like too. */
export function isKidsLikeTheme(theme: StoreTheme): boolean {
  return theme === "kids" || theme === "zoma" || theme === "street";
}

/** Gift wrap fee in EGP. Missing/garbage/negative = 0 (free wrap). */
export function parseGiftWrapFee(value: unknown): number {
  const n = typeof value === "string" ? Number(value) : Number(value as number);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n * 100) / 100;
}

/** Admin input gate: a sane fee between 0 and 1000 EGP. */
export function isValidGiftWrapFee(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 1000
  );
}

/**
 * Gift wrap visibility. DEFAULT HIDDEN: only an explicit stored
 * "true" (or boolean true) enables it. Absent/garbage = hidden, so
 * existing stores stop offering wrap until the admin turns it on —
 * we never promise a service the brand may not actually provide.
 */
export function parseGiftWrapEnabled(value: unknown): boolean {
  return value === true || value === "true";
}

/** Free-above threshold in EGP. Missing/garbage/negative = 0 (none). */
export function parseGiftWrapFreeAbove(value: unknown): number {
  const n = typeof value === "string" ? Number(value) : Number(value as number);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n * 100) / 100;
}

/** Admin input gate: 0 (no threshold) up to a sane order value. */
export function isValidGiftWrapFreeAbove(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 100000
  );
}

export interface GiftWrapSettings {
  enabled: boolean;
  fee: number;
  freeAbove: number;
}

/**
 * The one gift-fee rule, shared by checkout preview and the server:
 * disabled = no wrap at all; subtotal at/above the free-above
 * threshold (when set) = free; otherwise the admin fee.
 */
export function resolveGiftWrapFee(
  settings: GiftWrapSettings,
  subtotal: number
): number {
  if (!settings.enabled) return 0;
  if (settings.freeAbove > 0 && subtotal >= settings.freeAbove) return 0;
  return Math.max(0, settings.fee);
}

/**
 * Server truth for a submitted order: a gift flag from the browser
 * counts ONLY when the admin enabled wrap. Disabled + flag sent =
 * ignored completely (no wrap, no fee, no message snapshot).
 */
export function resolveGiftWrapSelection(input: {
  requested: unknown;
  settings: GiftWrapSettings;
  subtotal: number;
}): { giftWrap: boolean; giftWrapFee: number } {
  const giftWrap = input.requested === true && input.settings.enabled;
  return {
    giftWrap,
    giftWrapFee: giftWrap
      ? resolveGiftWrapFee(input.settings, input.subtotal)
      : 0,
  };
}

export const GIFT_MESSAGE_MAX_LENGTH = 200;

/** Trim + cap the gift card message; empty becomes null. */
export function cleanGiftMessage(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().slice(0, GIFT_MESSAGE_MAX_LENGTH);
  return trimmed ? trimmed : null;
}

// --- Age ranges -------------------------------------------------------
// Mothers shop by age, not size. One preset select in admin writes
// ageMinMonths/ageMaxMonths on the product; the shop age chips filter
// by overlap. Products without age data never match an age chip
// (honest: we do not guess a child's age range from the title).

export interface AgePreset {
  id: string;
  label: string;
  minMonths: number;
  maxMonths: number;
}

export const AGE_PRESETS: AgePreset[] = [
  { id: "newborn", label: "حديثي ولادة", minMonths: 0, maxMonths: 3 },
  { id: "3-6m", label: "3-6 شهور", minMonths: 3, maxMonths: 6 },
  { id: "6-12m", label: "6-12 شهر", minMonths: 6, maxMonths: 12 },
  { id: "1-2y", label: "سنة-سنتين", minMonths: 12, maxMonths: 24 },
  { id: "2-4y", label: "2-4 سنين", minMonths: 24, maxMonths: 48 },
  { id: "4-8y", label: "4-8 سنين", minMonths: 48, maxMonths: 96 },
];

export function agePresetById(id: unknown): AgePreset | null {
  if (typeof id !== "string") return null;
  return AGE_PRESETS.find((p) => p.id === id) ?? null;
}

/** The preset whose exact range a product carries (admin select value). */
export function agePresetIdForRange(
  minMonths: number | null | undefined,
  maxMonths: number | null | undefined
): string {
  if (minMonths == null || maxMonths == null) return "";
  return (
    AGE_PRESETS.find(
      (p) => p.minMonths === minMonths && p.maxMonths === maxMonths
    )?.id ?? ""
  );
}

export interface AgeRangeLike {
  ageMinMonths?: number | null;
  ageMaxMonths?: number | null;
}

/** Overlap test: product [min,max] intersects preset [min,max]. */
export function productMatchesAgePreset(
  product: AgeRangeLike,
  preset: AgePreset
): boolean {
  const min = product.ageMinMonths;
  const max = product.ageMaxMonths;
  if (min == null || max == null) return false;
  return min < preset.maxMonths && max > preset.minMonths ||
    (min === preset.minMonths && max === preset.maxMonths);
}

/** Validate an admin/import age range; returns clean pair or nulls. */
export function cleanAgeRange(
  minMonths: unknown,
  maxMonths: unknown
): { ageMinMonths: number | null; ageMaxMonths: number | null } {
  const min = Number(minMonths);
  const max = Number(maxMonths);
  if (
    minMonths == null ||
    maxMonths == null ||
    minMonths === "" ||
    maxMonths === "" ||
    !Number.isFinite(min) ||
    !Number.isFinite(max) ||
    min < 0 ||
    max <= min ||
    max > 216
  ) {
    return { ageMinMonths: null, ageMaxMonths: null };
  }
  return {
    ageMinMonths: Math.round(min),
    ageMaxMonths: Math.round(max),
  };
}

/** Arabic age label for a product card/page, or null when unknown. */
export function ageRangeLabel(product: AgeRangeLike): string | null {
  const presetId = agePresetIdForRange(
    product.ageMinMonths,
    product.ageMaxMonths
  );
  if (presetId) return agePresetById(presetId)?.label ?? null;
  if (product.ageMinMonths == null || product.ageMaxMonths == null)
    return null;
  const fmt = (m: number) =>
    m < 12 ? `${m} شهر` : m === 12 ? "سنة" : m === 24 ? "سنتين" : `${m / 12} سنين`;
  return `${fmt(product.ageMinMonths)} - ${fmt(product.ageMaxMonths)}`;
}

const KIDS_CATEGORY_HINTS = [
  "أطفال",
  "اطفال",
  "بيبي",
  "مواليد",
  "حديثي",
  "kids",
  "baby",
  "newborn",
];

/**
 * Is this a kids product? Age data wins; otherwise a kids category
 * name. Drives the fit-finder default tab (kids first) in any theme.
 */
export function isKidsProduct(product: {
  ageMinMonths?: number | null;
  ageMaxMonths?: number | null;
  gender?: string | null;
  category?: string | null;
}): boolean {
  if (product.ageMinMonths != null || product.ageMaxMonths != null)
    return true;
  if (parseProductGender(product.gender)) return true;
  const category = (product.category ?? "").toLowerCase();
  return KIDS_CATEGORY_HINTS.some((hint) => category.includes(hint));
}

// --- Gender facet -----------------------------------------------------
// Kids-fixes phase: بناتي/ولادي used to be a text search over the adult
// catalog. Product.gender is now a real facet: "girls" | "boys" |
// "unisex" (null/absent = unset, e.g. adult/street products). A gender
// filter matches that gender PLUS unisex, and never unset products —
// guessing an adult piece into بناتي/ولادي is exactly the bug.

export type ProductGender = "girls" | "boys" | "unisex";

export const GENDER_OPTIONS: { id: ProductGender; label: string }[] = [
  { id: "girls", label: "بناتي" },
  { id: "boys", label: "ولادي" },
  { id: "unisex", label: "للجميع" },
];

export function genderLabel(gender: unknown): string | null {
  return GENDER_OPTIONS.find((o) => o.id === gender)?.label ?? null;
}

/** Strict stored-value parse (admin API / URL param). */
export function parseProductGender(value: unknown): ProductGender | null {
  return value === "girls" || value === "boys" || value === "unisex"
    ? value
    : null;
}

const GENDER_IMPORT_ALIASES: Record<string, ProductGender> = {
  "بناتي": "girls",
  "بنات": "girls",
  "للبنات": "girls",
  girls: "girls",
  girl: "girls",
  "ولادي": "boys",
  "أولادي": "boys",
  "اولادي": "boys",
  "للولاد": "boys",
  boys: "boys",
  boy: "boys",
  "للجميع": "unisex",
  "مشترك": "unisex",
  "يونيسكس": "unisex",
  unisex: "unisex",
};

/**
 * Easy-import «النوع» cell: Arabic or English, case/diacritic tolerant.
 * Returns null for a filled-but-unknown value (caller raises the Arabic
 * row error); empty cells are the caller's "leave untouched" signal.
 */
export function genderFromImportValue(raw: string): ProductGender | null {
  const key = String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/[ً-ٰٟ]/g, "")
    .replace(/ـ/g, "");
  return GENDER_IMPORT_ALIASES[key] ?? null;
}

export interface GenderLike {
  gender?: string | null;
}

/** gender=girls matches girls + unisex only; unset never matches. */
export function productMatchesGender(
  product: GenderLike,
  gender: ProductGender | null | undefined
): boolean {
  if (!gender) return true;
  return product.gender === gender || product.gender === "unisex";
}

const GIRLS_SEARCH_TERMS = ["بناتي", "للبنات", "girls", "girl"];
const BOYS_SEARCH_TERMS = ["ولادي", "أولادي", "اولادي", "للولاد", "boys", "boy"];

/**
 * Dialect search: a بناتي/ولادي word in the query means the gender
 * facet (kids mode), not adult women/men text matches. Returns the
 * detected gender plus the query with those words removed, so the
 * remaining words («طقم بناتي قطن» -> «طقم قطن») still search normally.
 */
export function detectGenderSearchTerm(query: string): {
  gender: "girls" | "boys" | null;
  rest: string;
} {
  const tokens = String(query ?? "")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);
  let gender: "girls" | "boys" | null = null;
  const rest: string[] = [];
  for (const token of tokens) {
    const key = token.toLowerCase().replace(/[ً-ٰٟ]/g, "");
    if (GIRLS_SEARCH_TERMS.includes(key)) {
      if (!gender) gender = "girls";
      continue;
    }
    if (BOYS_SEARCH_TERMS.includes(key)) {
      if (!gender) gender = "boys";
      continue;
    }
    rest.push(token);
  }
  return { gender, rest: rest.join(" ") };
}

// --- Kids size by age (+ height) --------------------------------------
// «مقاس طفلي»: mothers know age/height, not size labels. Bands mirror
// AGE_PRESETS; height only ever bumps UP one band (a tall baby needs
// the next size; a short one still grows into the age size).

export interface KidsSizeBand {
  presetId: string;
  /** Size label as written on kids clothes, e.g. «0-3 شهور». */
  label: string;
  minMonths: number;
  maxMonths: number;
  /** Typical height ceiling (cm) for the band — above it, size up. */
  typicalMaxHeightCm: number;
}

export const KIDS_SIZE_BANDS: KidsSizeBand[] = [
  { presetId: "newborn", label: "0-3 شهور", minMonths: 0, maxMonths: 3, typicalMaxHeightCm: 62 },
  { presetId: "3-6m", label: "3-6 شهور", minMonths: 3, maxMonths: 6, typicalMaxHeightCm: 68 },
  { presetId: "6-12m", label: "6-12 شهر", minMonths: 6, maxMonths: 12, typicalMaxHeightCm: 80 },
  { presetId: "1-2y", label: "1-2 سنة", minMonths: 12, maxMonths: 24, typicalMaxHeightCm: 92 },
  { presetId: "2-4y", label: "2-4 سنين", minMonths: 24, maxMonths: 48, typicalMaxHeightCm: 104 },
  { presetId: "4-8y", label: "4-8 سنين", minMonths: 48, maxMonths: 96, typicalMaxHeightCm: 128 },
];

export interface KidsSizeRecommendation {
  label: string;
  presetId: string;
  /** True when height pushed the recommendation one band up. */
  sizedUpForHeight: boolean;
  /** Honest approximate note shown with the recommendation. */
  note: string;
}

const KIDS_SIZE_NOTE =
  "ده ترشيح تقريبي بالعمر والطول — كل طفل بيكبر بمعدل مختلف، ولو بين مقاسين اختيار الأكبر أأمن عشان يكفيه وهو بيكبر.";

/** Band containing an age in months (boundary age = next band up). */
export function kidsSizeBandForAgeMonths(
  ageMonths: number
): KidsSizeBand | null {
  if (!Number.isFinite(ageMonths) || ageMonths < 0) return null;
  return (
    KIDS_SIZE_BANDS.find(
      (b) => ageMonths >= b.minMonths && ageMonths < b.maxMonths
    ) ??
    (ageMonths >= 96 ? KIDS_SIZE_BANDS[KIDS_SIZE_BANDS.length - 1] : null)
  );
}

/** Shop ?age= preset id matching an entered age (hero mini-form). */
export function agePresetIdForAgeMonths(ageMonths: number): string | null {
  return kidsSizeBandForAgeMonths(ageMonths)?.presetId ?? null;
}

export function kidsSizeForAge(
  ageMonths: number,
  heightCm?: number | null
): KidsSizeRecommendation | null {
  const band = kidsSizeBandForAgeMonths(ageMonths);
  if (!band) return null;
  let chosen = band;
  let sizedUpForHeight = false;
  if (
    heightCm != null &&
    Number.isFinite(heightCm) &&
    heightCm > band.typicalMaxHeightCm
  ) {
    const idx = KIDS_SIZE_BANDS.indexOf(band);
    if (idx >= 0 && idx < KIDS_SIZE_BANDS.length - 1) {
      chosen = KIDS_SIZE_BANDS[idx + 1];
      sizedUpForHeight = true;
    }
  }
  return {
    label: chosen.label,
    presetId: chosen.presetId,
    sizedUpForHeight,
    note: KIDS_SIZE_NOTE,
  };
}

// --- Theme-aware copy --------------------------------------------------
// Kids mode speaks to the mother (feminine); street copy is unchanged.
// One helper so every surface picks the same wording.

export interface ThemeCopy {
  isKids: boolean;
  /** Wordmark/copyright name for the theme (ZOMA / حضن الأم fallback). */
  storeName: string;
  storeTitle: string;
  tagline: string;
  searchPlaceholder: string;
  emptyFilters: string;
  chooseSizeFirst: string;
  completeLook: string;
  askQuestion: string;
  firstReview: string;
  forYouTitle: string;
}

export function themeCopy(theme: StoreTheme): ThemeCopy {
  const isKidsFallback = theme === "kids";
  return {
    isKids: true,
    storeName: isKidsFallback ? "حضن الأم" : "ZOMA",
    storeTitle: isKidsFallback
      ? "حضن الأم | ملابس أطفال وبيبي"
      : "ZOMA | New Baby..New Life",
    tagline: isKidsFallback
      ? "ملابس أطفال وبيبي بحب… لحد باب بيتك"
      : "New Baby..New Life",
    searchPlaceholder: "بحث بالعامية… طقم بيبي قطن",
    emptyFilters: "لا توجد منتجات مطابقة — جرّبي تعديل الفلاتر",
    chooseSizeFirst: "اختاري المقاس أولًا",
    completeLook: "كمّلي الطقم",
    askQuestion: "ابعتي سؤالك",
    firstReview: "كوني أول من يقيّم",
    forYouTitle: "على ذوق طفلك",
  };
}

/**
 * Adult (streetwear) category names that must NEVER surface in the
 * ZOMA/kids storefront — nav, homepage, shop filters, sidebar,
 * drawer — even while their DB rows (and products) still exist.
 * Exact-name match after normalization, so a kids category like
 * «بناطيل أطفال» is NOT hidden; only the bare adult names are.
 */
export const ADULT_CATEGORY_NAMES = [
  "تيشيرتات",
  "تيشرتات",
  "قمصان",
  "بناطيل",
  "بنطلونات",
  "بكسرات",
  "بوكسرات",
  "سويت شيرتات",
  "سويتشرتات",
  "هوديز",
  "ملابس رجالي",
  "ملابس شبابي",
  "ملابس حريمي",
  "رجالي",
  "شبابي",
  "حريمي",
  "t-shirts",
  "tshirts",
  "shirts",
  "pants",
  "boxers",
  "sweatshirts",
  "hoodies",
  "men",
  "women",
] as const;

function normalizeCategoryName(name: unknown): string {
  return String(name ?? "")
    .trim()
    .toLowerCase()
    .replace(/[ً-ٰٟ]/g, "")
    .replace(/ـ/g, "")
    .replace(/[إأآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ");
}

const ADULT_CATEGORY_SET = new Set(
  ADULT_CATEGORY_NAMES.map((name) => normalizeCategoryName(name))
);

/** True for a bare adult category name (تيشيرتات/قمصان/بناطيل/…). */
export function isAdultCategoryName(name: unknown): boolean {
  return ADULT_CATEGORY_SET.has(normalizeCategoryName(name));
}

/** True when a product belongs to a bare adult category. */
export function isAdultCategoryProduct(product: {
  category?: string | null;
}): boolean {
  return isAdultCategoryName(product?.category);
}

/**
 * Visible-category rule for the ZOMA/kids storefront: a category
 * shows only when it is not an adult category AND has at least one
 * visible (non-archived) product, so adult categories never leak
 * into the demo even if their rows/products remain in the DB.
 * Pure — unit-checked.
 */
export function visibleCategoriesForTheme<
  T extends { productCount?: number | null; category?: string | null },
>(categories: T[], theme: StoreTheme): T[] {
  void theme; // ZOMA-only: every theme value follows the same rule.
  return (categories ?? []).filter(
    (c) => !isAdultCategoryName(c.category) && (c.productCount ?? 0) > 0
  );
}
