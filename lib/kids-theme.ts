// Kids theme «حضن الأم» phase: pure helpers for the switchable store
// theme, product age ranges, and gift wrap. No DB/React imports so the
// unit tests can load this file directly (scripts/test-kids-theme.mjs).
//
// The theme lives in StoreSetting key "store_theme" ("street" default |
// "kids" | "zoma"). Default street means the live ZAYY storefront is
// unchanged until the admin deliberately switches identity in settings.
// "zoma" is a brand-demo preset (lib/zoma-preset.ts): it inherits every
// kids feature (age/gender facets, مقاس طفلي, gift wrap) and adds the
// ZOMA identity + a demo banner + blocked checkout.

export const STORE_THEME_KEY = "store_theme";
export const GIFT_WRAP_FEE_KEY = "gift_wrap_fee";

export type StoreTheme = "street" | "kids" | "zoma";

export function parseStoreTheme(value: unknown): StoreTheme {
  return value === "kids" || value === "zoma" ? value : "street";
}

/** Kids features (age/gender, مقاس طفلي, feminine copy) run in both
 *  the generic kids theme and the ZOMA brand-demo preset. */
export function isKidsLikeTheme(theme: StoreTheme): boolean {
  return theme === "kids" || theme === "zoma";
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
  /** Wordmark/copyright name for the theme (زيّ / حضن الأم / ZOMA). */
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
  if (isKidsLikeTheme(theme)) {
    const isZoma = theme === "zoma";
    return {
      isKids: true,
      storeName: isZoma ? "ZOMA" : "حضن الأم",
      storeTitle: isZoma
        ? "ZOMA | New Baby..New Life"
        : "حضن الأم | ملابس أطفال وبيبي",
      tagline: isZoma
        ? "New Baby..New Life"
        : "ملابس أطفال وبيبي بحب… لحد باب بيتك",
      searchPlaceholder: "بحث بالعامية… طقم بيبي قطن",
      emptyFilters: "لا توجد منتجات مطابقة — جرّبي تعديل الفلاتر",
      chooseSizeFirst: "اختاري المقاس أولًا",
      completeLook: "كمّلي الطقم",
      askQuestion: "ابعتي سؤالك",
      firstReview: "كوني أول من يقيّم",
      forYouTitle: "على ذوق طفلك",
    };
  }
  return {
    isKids: false,
    storeName: "زيّ",
    storeTitle: "",
    tagline: "",
    searchPlaceholder: "بحث بالعامية… تيشيرت اسود واسع",
    emptyFilters: "لا توجد منتجات مطابقة — جرّب تعديل الفلاتر",
    chooseSizeFirst: "اختر المقاس أولًا",
    completeLook: "كمّل اللوك",
    askQuestion: "ابعت السؤال",
    firstReview: "كن أول من يقيّم",
    forYouTitle: "على ذوقك",
  };
}

/**
 * Kids-demo repair: visible-category rule for kids/ZOMA themes — a
 * category shows only when it has at least one visible (non-archived)
 * product, so adult categories emptied by archiving (تيشيرتات/قمصان/…)
 * never leak into a kids demo. Street theme shows every category
 * (unchanged behaviour). Pure — unit-checked.
 */
export function visibleCategoriesForTheme<
  T extends { productCount?: number | null },
>(categories: T[], theme: StoreTheme): T[] {
  if (!isKidsLikeTheme(theme)) return categories;
  return categories.filter((c) => (c.productCount ?? 0) > 0);
}
