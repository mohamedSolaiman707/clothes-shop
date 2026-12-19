// Kids theme «حضن الأم» phase: pure helpers for the switchable store
// theme, product age ranges, and gift wrap. No DB/React imports so the
// unit tests can load this file directly (scripts/test-kids-theme.mjs).
//
// The theme lives in StoreSetting key "store_theme" ("street" default |
// "kids"). Default street means the live ZAYY storefront is unchanged
// until the admin deliberately switches identity in settings.

export const STORE_THEME_KEY = "store_theme";
export const GIFT_WRAP_FEE_KEY = "gift_wrap_fee";

export type StoreTheme = "street" | "kids";

export function parseStoreTheme(value: unknown): StoreTheme {
  return value === "kids" ? "kids" : "street";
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
  category?: string | null;
}): boolean {
  if (product.ageMinMonths != null || product.ageMaxMonths != null)
    return true;
  const category = (product.category ?? "").toLowerCase();
  return KIDS_CATEGORY_HINTS.some((hint) => category.includes(hint));
}
