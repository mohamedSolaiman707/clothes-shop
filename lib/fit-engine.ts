// Fit Engine phase («مساعد المقاس»): pure, client-safe size
// recommendation logic. No DB, no network, no paid API — the same code
// runs in the browser (instant recommendation) and is re-validated on
// the server when a profile is saved (app/api/fit-profile).
//
// HONESTY RULES (never fabricate precision):
// - When the admin entered real garment measurements for THIS product,
//   the recommendation compares the shopper's estimated body against
//   those measurements and confidence can be high (source "garment").
// - Without them it uses the brand calibration the owner set ONCE
//   («كل مقاس بيلبس لحد كام كيلو» — source "calibration"), then the
//   category size guide (source "size_guide"), then a general size
//   table (source "general") — each step caps confidence lower and
//   the UI says plainly which basis was used. The admin never has to
//   measure a garment: one weight ceiling per size, set once, plus a
//   one-tap per-model deviation (تلبيسه صغير/مظبوط/واسع).
// - Real customer outcomes (approved-review fit answers + approved
//   size exchanges) can add a small learned bias per product, shown
//   only past a real-data threshold — never invented.
// - Body measurements are ESTIMATES from height/weight (or a body-shape
//   pick), never presented as exact. Confidence is capped below 100.
//
// Garment measurement convention (admin panel says this in Arabic):
// chest/waist are the FLAT width of the garment laid out (armpit to
// armpit), so the full circumference is flat × 2. Length is as-is.

import type { SizeGuide } from "@/types";

export type FitPreference = "exact" | "loose"; // مظبوط / واسع
export type UsualFit = "exact" | "loose" | "tight"; // مظبوط / واسع / ضيق
export type BodyShape = "slim" | "balanced" | "curvy" | "full";
export type FitProfileMode =
  | "height_weight"
  | "usual_size"
  | "body_shape"
  | "kids";
export type GarmentFitType = "slim" | "regular" | "oversize";
export type FabricStretch = "none" | "low" | "high";
/** Per-model deviation from the brand's usual sizing (one tap). */
export type FitDeviation = "small" | "true" | "large";

export const FIT_PREFERENCE_LABELS: Record<FitPreference, string> = {
  exact: "مظبوط",
  loose: "واسع",
};
export const USUAL_FIT_LABELS: Record<UsualFit, string> = {
  exact: "مظبوط عليّا",
  loose: "واسع عليّا",
  tight: "ضيق عليّا",
};
// Neutral noun labels (not gendered adjectives): the store sells to
// everyone, so the shape picker never assumes who is shopping.
export const BODY_SHAPE_LABELS: Record<BodyShape, string> = {
  slim: "نحيف",
  balanced: "متوازن",
  curvy: "منحنيات أوضح",
  full: "ممتلئ",
};
export const GARMENT_FIT_TYPE_LABELS: Record<GarmentFitType, string> = {
  slim: "سليم",
  regular: "عادية",
  oversize: "أوفرسايز",
};
export const FABRIC_STRETCH_LABELS: Record<FabricStretch, string> = {
  none: "من غير مطاطية",
  low: "مطاطية خفيفة",
  high: "مطاطية عالية",
};
export const FIT_DEVIATION_LABELS: Record<FitDeviation, string> = {
  small: "تلبيسه صغير",
  true: "مظبوط",
  large: "تلبيسه واسع",
};

/**
 * Brand calibration: ONE row per size label — the max body weight
 * (kg) that size comfortably fits, in the language Egyptian sellers
 * already use («يلبس لحد كام كيلو»). Set once in admin settings,
 * inherited by every product.
 */
export interface BrandCalibrationEntry {
  size: string;
  maxWeightKg: number;
}

/** Sensible Egyptian-market starting point — admin edits to his brand. */
export const DEFAULT_BRAND_CALIBRATION: BrandCalibrationEntry[] = [
  { size: "XS", maxWeightKg: 48 },
  { size: "S", maxWeightKg: 55 },
  { size: "M", maxWeightKg: 65 },
  { size: "L", maxWeightKg: 75 },
  { size: "XL", maxWeightKg: 85 },
  { size: "XXL", maxWeightKg: 95 },
  { size: "XXXL", maxWeightKg: 110 },
];

/**
 * Learned per-product fit bias from REAL outcomes only (approved
 * reviews + approved/done exchanges). direction null = not enough
 * real data yet; the UI then shows nothing about it.
 */
export interface FitBias {
  direction: "small" | "large" | null;
  /** Directional signals behind the call (0 when none). */
  signals: number;
}

export const FIT_BIAS_MIN_SIGNALS = 5;

/**
 * Pure bias call: needs ≥5 directional signals and ≥65% of them
 * pointing one way. reviewSmall = approved reviews saying «ضيق»,
 * exchangeUp = approved exchanges to a LARGER size (both mean the
 * model runs small); reviewLarge/exchangeDown mirror that.
 */
export function computeFitBias(input: {
  reviewSmall?: number;
  reviewLarge?: number;
  exchangeUp?: number;
  exchangeDown?: number;
}): FitBias {
  const smallSignals = (input.reviewSmall ?? 0) + (input.exchangeUp ?? 0);
  const largeSignals = (input.reviewLarge ?? 0) + (input.exchangeDown ?? 0);
  const total = smallSignals + largeSignals;
  if (total < FIT_BIAS_MIN_SIGNALS) return { direction: null, signals: total };
  if (smallSignals / total >= 0.65)
    return { direction: "small", signals: total };
  if (largeSignals / total >= 0.65)
    return { direction: "large", signals: total };
  return { direction: null, signals: total };
}

function biasNoteText(bias: FitBias | null | undefined): string | null {
  if (!bias || !bias.direction) return null;
  return bias.direction === "small"
    ? "الموديل ده تلبيسه صغير حسب تجارب عملاء استلموا فعلًا، فحسبنا ده في الترشيح."
    : "الموديل ده تلبيسه واسع حسب تجارب عملاء استلموا فعلًا، فحسبنا ده في الترشيح.";
}

export interface FitProfile {
  mode: FitProfileMode;
  heightCm?: number;
  weightKg?: number;
  usualSize?: string;
  usualFit?: UsualFit;
  bodyShape?: BodyShape;
  /** Optional real body circumferences (cm) — «دقة أعلى (اختياري)». */
  chestCircCm?: number;
  waistCircCm?: number;
  /** Kids path. ageMonths is primary (babies!); ageYears is the
   *  legacy field kept in sync for older stored profiles. */
  ageYears?: number;
  ageMonths?: number;
  kidHeightCm?: number;
  /** Optional child weight (kg) — ZOMA «مقاس طفلي» age/height/weight. */
  kidWeightKg?: number;
  preference: FitPreference;
}

/** One size's garment measurements, cm. chest/waist = flat width. */
export interface GarmentMeasurement {
  size: string;
  chestCm?: number | null;
  waistCm?: number | null;
  lengthCm?: number | null;
}

export interface GarmentFitData {
  /** Size labels this product is sold in (display order). */
  sizes: string[];
  measurements?: GarmentMeasurement[] | null;
  fitType?: GarmentFitType | string | null;
  fabricStretch?: FabricStretch | string | null;
  /** Category size guide fallback (owner-written table). */
  sizeGuide?: SizeGuide | null;
  /** One-tap per-model deviation (null/absent = مظبوط). */
  deviation?: FitDeviation | string | null;
  /** Brand weight calibration set once by the admin. */
  calibration?: BrandCalibrationEntry[] | null;
  /** Learned bias from real reviews/exchanges (null = no data). */
  bias?: FitBias | null;
}

export type RecommendationSource =
  | "garment"
  | "calibration"
  | "size_guide"
  | "general";

export type ConfidenceLevel = "strong" | "medium" | "approximate";

/** Honest display level — the internal score is an estimate, so the
 *  shopper sees a level, never a precise-looking percentage. */
export function confidenceLevel(confidence: number): ConfidenceLevel {
  if (confidence >= 85) return "strong";
  if (confidence >= 70) return "medium";
  return "approximate";
}

export const CONFIDENCE_LEVEL_LABELS: Record<ConfidenceLevel, string> = {
  strong: "ترشيح قوي",
  medium: "ترشيح متوسط",
  approximate: "ترشيح تقريبي",
};

export interface FitRecommendation {
  size: string;
  /** Neighbour size worth considering, or null. */
  alternativeSize: string | null;
  /** 40–92. Never 100 — body data is an estimate. */
  confidence: number;
  /** Egyptian-colloquial reason shown to the shopper. */
  reason: string;
  source: RecommendationSource;
  /** Honesty note about the basis, shown under the result. */
  basisNote: string;
  /** True when honestly between two sizes (larger one recommended). */
  betweenSizes?: boolean;
  /** Learned-bias note, only with real data behind it. */
  biasNote?: string | null;
}

// ---------------------------------------------------------------------
// Validation (shared by the form and the server — server re-runs it)
// ---------------------------------------------------------------------

export type FitProfileFieldErrors = Partial<
  Record<
    | "mode"
    | "heightCm"
    | "weightKg"
    | "usualSize"
    | "usualFit"
    | "bodyShape"
    | "ageYears"
    | "ageMonths"
    | "kidHeightCm"
    | "kidWeightKg"
    | "chestCircCm"
    | "waistCircCm"
    | "preference",
    string
  >
>;

const MODES: FitProfileMode[] = [
  "height_weight",
  "usual_size",
  "body_shape",
  "kids",
];

function numInRange(
  value: unknown,
  min: number,
  max: number
): number | undefined {
  const n = typeof value === "string" ? Number(value) : (value as number);
  if (typeof n !== "number" || !Number.isFinite(n)) return undefined;
  if (n < min || n > max) return undefined;
  return Math.round(n * 10) / 10;
}

export function validateFitProfile(input: unknown):
  | { ok: true; profile: FitProfile }
  | { ok: false; fieldErrors: FitProfileFieldErrors } {
  const raw = (input ?? {}) as Record<string, unknown>;
  const fieldErrors: FitProfileFieldErrors = {};

  const mode = raw.mode as FitProfileMode;
  if (!MODES.includes(mode)) fieldErrors.mode = "طريقة الحساب مطلوبة الأول.";

  const preference: FitPreference =
    raw.preference === "loose" ? "loose" : "exact";
  if (
    raw.preference !== undefined &&
    raw.preference !== "exact" &&
    raw.preference !== "loose"
  ) {
    fieldErrors.preference = "تفضيل المقاس مطلوب: مظبوط ولا واسع.";
  }

  const profile: FitProfile = { mode, preference };

  if (mode === "height_weight") {
    const heightCm = numInRange(raw.heightCm, 120, 220);
    const weightKg = numInRange(raw.weightKg, 35, 220);
    if (heightCm === undefined)
      fieldErrors.heightCm = "الطول بالسم مطلوب (من 120 لـ220).";
    else profile.heightCm = heightCm;
    if (weightKg === undefined)
      fieldErrors.weightKg = "الوزن بالكيلو مطلوب (من 35 لـ220).";
    else profile.weightKg = weightKg;
  } else if (mode === "usual_size") {
    const usualSize =
      typeof raw.usualSize === "string" ? raw.usualSize.trim().slice(0, 20) : "";
    if (!usualSize) fieldErrors.usualSize = "المقاس المعتاد مطلوب.";
    else profile.usualSize = usualSize;
    if (
      raw.usualFit !== "exact" &&
      raw.usualFit !== "loose" &&
      raw.usualFit !== "tight"
    ) {
      fieldErrors.usualFit = "قول لنا المقاس ده بيبقى عليك إزاي.";
    } else {
      profile.usualFit = raw.usualFit;
    }
  } else if (mode === "body_shape") {
    if (
      raw.bodyShape !== "slim" &&
      raw.bodyShape !== "balanced" &&
      raw.bodyShape !== "curvy" &&
      raw.bodyShape !== "full"
    ) {
      fieldErrors.bodyShape = "الشكل الأقرب مطلوب.";
    } else {
      profile.bodyShape = raw.bodyShape;
    }
  } else if (mode === "kids") {
    // Kids-fixes: babies count — age in months (0-192) is primary;
    // a legacy ageYears-only profile still validates and converts.
    const ageMonthsRaw = numInRange(raw.ageMonths, 0, 192);
    const ageYearsRaw = numInRange(raw.ageYears, 0, 16);
    const ageMonths =
      ageMonthsRaw !== undefined
        ? Math.round(ageMonthsRaw)
        : ageYearsRaw !== undefined
          ? Math.round(ageYearsRaw * 12)
          : undefined;
    const kidHeightCm = numInRange(raw.kidHeightCm, 40, 185);
    if (ageMonths === undefined)
      fieldErrors.ageMonths = "عمر الطفل مطلوب — بالشهور أو السنين.";
    else {
      profile.ageMonths = ageMonths;
      profile.ageYears = Math.round((ageMonths / 12) * 10) / 10;
    }
    if (kidHeightCm === undefined)
      fieldErrors.kidHeightCm = "طول الطفل بالسم مطلوب (من 40 لـ185).";
    else profile.kidHeightCm = kidHeightCm;
    // Weight is optional (age+height already recommend); when given
    // it must be a sane child weight and rides along in the summary.
    if (
      raw.kidWeightKg !== undefined &&
      raw.kidWeightKg !== null &&
      raw.kidWeightKg !== ""
    ) {
      const kidWeightKg = numInRange(raw.kidWeightKg, 2, 80);
      if (kidWeightKg === undefined)
        fieldErrors.kidWeightKg =
          "وزن الطفل لازم يكون رقم من 2 لـ80 كيلو، أو يفضل فاضي.";
      else profile.kidWeightKg = kidWeightKg;
    }
  }

  // Optional real circumferences («دقة أعلى (اختياري)») — validated when
  // present, never required.
  if (raw.chestCircCm !== undefined && raw.chestCircCm !== null && raw.chestCircCm !== "") {
    const chestCircCm = numInRange(raw.chestCircCm, 60, 170);
    if (chestCircCm === undefined)
      fieldErrors.chestCircCm = "محيط الصدر لازم يكون رقم من 60 لـ170 سم، أو يفضل فاضي.";
    else profile.chestCircCm = chestCircCm;
  }
  if (raw.waistCircCm !== undefined && raw.waistCircCm !== null && raw.waistCircCm !== "") {
    const waistCircCm = numInRange(raw.waistCircCm, 45, 170);
    if (waistCircCm === undefined)
      fieldErrors.waistCircCm = "محيط الوسط لازم يكون رقم من 45 لـ170 سم، أو يفضل فاضي.";
    else profile.waistCircCm = waistCircCm;
  }

  if (Object.keys(fieldErrors).length > 0) return { ok: false, fieldErrors };
  return { ok: true, profile };
}

/** True when a stored/loaded value is a usable profile. */
export function isValidFitProfile(value: unknown): value is FitProfile {
  return validateFitProfile(value).ok;
}

/** Short Arabic summary of a saved profile («بياناتي» + fit card). */
export function fitProfileSummary(profile: FitProfile): string {
  const pref = `والتفضيل ${FIT_PREFERENCE_LABELS[profile.preference]}`;
  switch (profile.mode) {
    case "height_weight":
      return `طولك ${profile.heightCm} سم ووزنك ${profile.weightKg} كيلو${
        profile.chestCircCm ? ` ومحيط صدرك ${profile.chestCircCm} سم` : ""
      } ${pref}`;
    case "usual_size":
      return `مقاسك المعتاد ${profile.usualSize} وبيبقى ${
        profile.usualFit ? USUAL_FIT_LABELS[profile.usualFit] : ""
      } ${pref}`;
    case "body_shape":
      return `شكل جسمك ${profile.bodyShape ? BODY_SHAPE_LABELS[profile.bodyShape] : ""} ${pref}`;
    case "kids": {
      const months = profile.ageMonths ?? (profile.ageYears ?? 0) * 12;
      const ageText =
        months < 24
          ? `${Math.round(months)} شهر`
          : `${Math.round((months / 12) * 10) / 10} سنة`;
      return `الطفل عمره ${ageText} وطوله ${profile.kidHeightCm} سم${
        profile.kidWeightKg ? ` ووزنه ${profile.kidWeightKg} كيلو` : ""
      } ${pref}`;
    }
    default:
      return "";
  }
}

// ---------------------------------------------------------------------
// Size ordering / equivalence
// ---------------------------------------------------------------------

const LETTER_RANK: Record<string, number> = {
  XXXS: 0,
  XXS: 1,
  XS: 2,
  S: 3,
  M: 4,
  L: 5,
  XL: 6,
  XXL: 7,
  "2XL": 7,
  XXXL: 8,
  "3XL": 8,
  XXXXL: 9,
  "4XL": 9,
  XXXXXL: 10,
  "5XL": 10,
};

/** Canonical key for comparing size labels ("2xl" → "XXL", " m " → "M"). */
export function normalizeFitSizeLabel(label: string): string {
  const cleaned = String(label ?? "").trim().toUpperCase().replace(/\s+/g, "");
  const aliases: Record<string, string> = {
    "2XL": "XXL",
    "3XL": "XXXL",
    "4XL": "XXXXL",
    "5XL": "XXXXXL",
  };
  return aliases[cleaned] ?? cleaned;
}

/**
 * Sort size labels smallest → largest: letter sizes by rank, numeric
 * sizes by number, anything else (kids age labels etc.) by first number
 * then original order. Stable and total — never throws.
 */
export function sortFitSizes(sizes: string[]): string[] {
  const rankOf = (label: string): [number, number] => {
    const key = normalizeFitSizeLabel(label);
    if (key in LETTER_RANK) return [0, LETTER_RANK[key]];
    const num = parseFloat(key.replace(",", "."));
    if (Number.isFinite(num) && /^[\d.,]+$/.test(key)) return [1, num];
    const firstNum = key.match(/\d+(?:[.,]\d+)?/);
    if (firstNum) return [2, parseFloat(firstNum[0].replace(",", "."))];
    return [3, 0];
  };
  return sizes
    .map((label, index) => ({ label, index, rank: rankOf(label) }))
    .sort(
      (a, b) =>
        a.rank[0] - b.rank[0] || a.rank[1] - b.rank[1] || a.index - b.index
    )
    .map((entry) => entry.label);
}

/** EU numeric ↔ letter equivalence used only as a general fallback. */
const NUMERIC_TO_LETTER: Record<number, string> = {
  34: "XS",
  36: "S",
  38: "S",
  40: "M",
  42: "L",
  44: "XL",
  46: "XXL",
  48: "XXXL",
  50: "XXXXL",
};
const LETTER_TO_NUMERIC: Record<string, number> = {
  XS: 34,
  S: 38,
  M: 40,
  L: 42,
  XL: 44,
  XXL: 46,
  XXXL: 48,
  XXXXL: 50,
};

/** General body-chest circumference (cm) a letter size is cut for. */
const GENERAL_BODY_CHEST: Record<string, number> = {
  XXS: 78,
  XS: 84,
  S: 88,
  M: 94,
  L: 102,
  XL: 110,
  XXL: 118,
  XXXL: 126,
  XXXXL: 134,
  XXXXXL: 142,
};

// ---------------------------------------------------------------------
// Body estimate
// ---------------------------------------------------------------------

/**
 * Rough body chest/waist circumference (cm) from height+weight.
 * Deliberately simple (BMI-driven) and only ever shown as an estimate
 * behind a capped confidence — never as a measured fact.
 */
export function estimateBodyFromHeightWeight(
  heightCm: number,
  weightKg: number
): { chestCm: number; waistCm: number } {
  const bmi = weightKg / Math.pow(heightCm / 100, 2);
  const chestCm = 64 + bmi * 1.35 + (heightCm - 165) * 0.05;
  const waistCm = 40 + bmi * 1.3;
  return {
    chestCm: Math.round(chestCm * 10) / 10,
    waistCm: Math.round(waistCm * 10) / 10,
  };
}

/** Implied body chest (cm) per body-shape pick — no numbers asked. */
const SHAPE_BODY_CHEST: Record<BodyShape, number> = {
  slim: 84,
  balanced: 92,
  curvy: 102,
  full: 112,
};

/**
 * Desired wearing ease (garment minus body, cm circumference) when
 * comparing against REAL garment measurements. Fit type is NOT added
 * here: an oversize garment's measurements are already big (and a slim
 * cut's already small), so adding cut ease would double-count and
 * recommend a larger size for oversize — the opposite of the truth.
 * Fit type only adjusts the no-measurements general table and the
 * usual-size path, where no real measurements exist.
 */
function targetEaseCm(preference: FitPreference): number {
  return preference === "loose" ? 10 : 4;
}

/** Extra room stretch fabric honestly gives back (cm circumference). */
function stretchBonusCm(stretch: FabricStretch): number {
  return stretch === "high" ? 6 : stretch === "low" ? 3 : 0;
}

function cleanFitType(value: unknown): GarmentFitType {
  return value === "slim" || value === "oversize" ? value : "regular";
}
function cleanStretch(value: unknown): FabricStretch {
  return value === "low" || value === "high" ? value : "none";
}
export function cleanFitDeviation(value: unknown): FitDeviation {
  return value === "small" || value === "large" ? value : "true";
}

// ---------------------------------------------------------------------
// Garment measurements: cleaning (admin save) + size-guide parsing
// ---------------------------------------------------------------------

export const GARMENT_MEASUREMENTS_MAX = 30;

/**
 * Validate admin-entered garment measurements. Returns cleaned rows
 * (only sizes with at least one measurement) or Arabic errors.
 * `allowedSizes`, when given, restricts rows to the product's sizes.
 */
export function validateGarmentMeasurements(
  value: unknown,
  allowedSizes?: string[]
):
  | { ok: true; measurements: GarmentMeasurement[] }
  | { ok: false; error: string } {
  if (value === null || value === undefined) return { ok: true, measurements: [] };
  if (!Array.isArray(value))
    return { ok: false, error: "قياسات القطعة مش بصيغة صالحة." };
  if (value.length > GARMENT_MEASUREMENTS_MAX)
    return { ok: false, error: "عدد صفوف القياسات كبير جدًا." };

  const allowed = allowedSizes
    ? new Set(allowedSizes.map(normalizeFitSizeLabel))
    : null;
  const seen = new Set<string>();
  const measurements: GarmentMeasurement[] = [];

  const field = (
    raw: unknown,
    min: number,
    max: number,
    label: string,
    size: string
  ): { value: number | null } | { error: string } => {
    if (raw === null || raw === undefined || raw === "") return { value: null };
    const n = numInRange(raw, min, max);
    if (n === undefined)
      return {
        error: `قياس ${label} لمقاس ${size} لازم يكون رقم من ${min} لـ${max} سم.`,
      };
    return { value: n };
  };

  for (const entry of value) {
    const row = (entry ?? {}) as Record<string, unknown>;
    const size = typeof row.size === "string" ? row.size.trim().slice(0, 20) : "";
    if (!size) continue;
    const key = normalizeFitSizeLabel(size);
    if (allowed && !allowed.has(key))
      return {
        ok: false,
        error: `المقاس «${size}» في القياسات مش من مقاسات المنتج.`,
      };
    if (seen.has(key))
      return { ok: false, error: `المقاس «${size}» متكرر في القياسات.` };
    seen.add(key);

    const chest = field(row.chestCm, 20, 95, "عرض الصدر", size);
    if ("error" in chest) return { ok: false, error: chest.error };
    const waist = field(row.waistCm, 15, 95, "عرض الوسط", size);
    if ("error" in waist) return { ok: false, error: waist.error };
    const length = field(row.lengthCm, 25, 170, "الطول", size);
    if ("error" in length) return { ok: false, error: length.error };

    if (chest.value === null && waist.value === null && length.value === null)
      continue; // empty row = no measurement for that size
    measurements.push({
      size,
      chestCm: chest.value,
      waistCm: waist.value,
      lengthCm: length.value,
    });
  }
  return { ok: true, measurements };
}

/** Validate the whole admin fit payload (fit type + stretch + rows). */
export function validateGarmentFitInput(
  body: Record<string, unknown>,
  allowedSizes?: string[]
):
  | {
      ok: true;
      fitType: GarmentFitType | null;
      fabricStretch: FabricStretch | null;
      deviation: FitDeviation;
      measurements: GarmentMeasurement[];
    }
  | { ok: false; error: string } {
  const fitTypeRaw = body.fitType;
  if (
    fitTypeRaw !== null &&
    fitTypeRaw !== undefined &&
    fitTypeRaw !== "" &&
    fitTypeRaw !== "slim" &&
    fitTypeRaw !== "regular" &&
    fitTypeRaw !== "oversize"
  ) {
    return { ok: false, error: "نوع القصّة مش صالح (سليم/عادية/أوفرسايز)." };
  }
  const stretchRaw = body.fabricStretch;
  if (
    stretchRaw !== null &&
    stretchRaw !== undefined &&
    stretchRaw !== "" &&
    stretchRaw !== "none" &&
    stretchRaw !== "low" &&
    stretchRaw !== "high"
  ) {
    return { ok: false, error: "مطاطية القماش مش صالحة." };
  }
  const deviationRaw = body.deviation;
  if (
    deviationRaw !== null &&
    deviationRaw !== undefined &&
    deviationRaw !== "" &&
    deviationRaw !== "small" &&
    deviationRaw !== "true" &&
    deviationRaw !== "large"
  ) {
    return { ok: false, error: "اختيار تلبيس الموديل مش صالح (صغير/مظبوط/واسع)." };
  }
  const checked = validateGarmentMeasurements(body.measurements, allowedSizes);
  if (!checked.ok) return checked;
  return {
    ok: true,
    fitType: (fitTypeRaw as GarmentFitType) || null,
    fabricStretch: (stretchRaw as FabricStretch) || null,
    deviation: cleanFitDeviation(deviationRaw),
    measurements: checked.measurements,
  };
}

/** Read stored measurements defensively (old/absent rows → []). */
export function cleanGarmentMeasurements(
  value: unknown
): GarmentMeasurement[] {
  const checked = validateGarmentMeasurements(value);
  return checked.ok ? checked.measurements : [];
}

/**
 * Parse the category size-guide table into measurements. Columns are
 * matched by Arabic/English keywords (صدر/وسط/طول); a chest/waist value
 * ≤ 70 is read as flat width, above that as full circumference and
 * halved back to flat so scoring stays in one convention.
 */
export function measurementsFromSizeGuide(
  guide: SizeGuide | null | undefined
): GarmentMeasurement[] {
  if (!guide || !Array.isArray(guide.columns) || !Array.isArray(guide.rows))
    return [];
  const findColumn = (keywords: string[]) =>
    guide.columns.findIndex((col, i) => {
      if (i === 0) return false;
      const text = String(col ?? "").toLowerCase();
      return keywords.some((k) => text.includes(k));
    });
  const chestCol = findColumn(["صدر", "chest", "bust"]);
  const waistCol = findColumn(["وسط", "waist"]);
  const lengthCol = findColumn(["طول", "length"]);
  if (chestCol === -1 && waistCol === -1) return [];

  const parseCell = (row: string[], col: number): number | null => {
    if (col === -1) return null;
    const match = String(row[col] ?? "").match(/\d+(?:[.,]\d+)?/);
    if (!match) return null;
    const n = parseFloat(match[0].replace(",", "."));
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  const toFlat = (n: number | null) =>
    n === null ? null : n > 70 ? Math.round((n / 2) * 10) / 10 : n;

  const out: GarmentMeasurement[] = [];
  for (const row of guide.rows) {
    const size = String(row[0] ?? "").trim();
    if (!size) continue;
    const chestCm = toFlat(parseCell(row, chestCol));
    const waistCm = toFlat(parseCell(row, waistCol));
    const lengthCm = parseCell(row, lengthCol);
    if (chestCm === null && waistCm === null) continue;
    out.push({ size, chestCm, waistCm, lengthCm });
  }
  return out;
}

// ---------------------------------------------------------------------
// Brand calibration («يلبس لحد كام كيلو» — set once by the admin)
// ---------------------------------------------------------------------

export const BRAND_CALIBRATION_KEY = "fit_brand_calibration";

/**
 * Validate admin calibration rows. Empty rows are dropped; weights
 * must rise with size (an L that fits less than the M is a typo, and
 * saying so beats silently recommending wrong sizes).
 */
export function validateBrandCalibration(
  value: unknown
):
  | { ok: true; calibration: BrandCalibrationEntry[] }
  | { ok: false; error: string } {
  if (value === null || value === undefined) return { ok: true, calibration: [] };
  if (!Array.isArray(value))
    return { ok: false, error: "معايرة المقاسات مش بصيغة صالحة." };
  if (value.length > 20)
    return { ok: false, error: "عدد صفوف المعايرة كبير جدًا." };
  const seen = new Set<string>();
  const calibration: BrandCalibrationEntry[] = [];
  for (const entry of value) {
    const row = (entry ?? {}) as Record<string, unknown>;
    const size = typeof row.size === "string" ? row.size.trim().slice(0, 20) : "";
    if (!size) continue;
    if (
      row.maxWeightKg === null ||
      row.maxWeightKg === undefined ||
      row.maxWeightKg === ""
    )
      continue; // cleared row = size not calibrated
    const maxWeightKg = numInRange(row.maxWeightKg, 30, 200);
    if (maxWeightKg === undefined)
      return {
        ok: false,
        error: `وزن مقاس ${size} لازم يكون رقم من 30 لـ200 كيلو.`,
      };
    const key = normalizeFitSizeLabel(size);
    if (seen.has(key))
      return { ok: false, error: `المقاس «${size}» متكرر في المعايرة.` };
    seen.add(key);
    calibration.push({ size, maxWeightKg });
  }
  const ordered = sortFitSizes(calibration.map((c) => c.size)).map(
    (size) => calibration.find((c) => c.size === size)!
  );
  for (let i = 1; i < ordered.length; i++) {
    if (ordered[i].maxWeightKg <= ordered[i - 1].maxWeightKg)
      return {
        ok: false,
        error: `مقاس ${ordered[i].size} لازم يلبس وزن أكبر من مقاس ${ordered[i - 1].size} — راجع الأرقام.`,
      };
  }
  return { ok: true, calibration: ordered };
}

/** Read stored calibration defensively (JSON string or array). */
export function cleanBrandCalibration(value: unknown): BrandCalibrationEntry[] {
  let parsed: unknown = value;
  if (typeof value === "string") {
    if (!value.trim()) return [];
    try {
      parsed = JSON.parse(value);
    } catch {
      return [];
    }
  }
  const checked = validateBrandCalibration(parsed);
  return checked.ok ? checked.calibration : [];
}

/**
 * Weight ceiling for one product size label from the calibration:
 * direct label, numeric↔letter equivalent, or «ML» as the midpoint
 * of M and L when both are calibrated. Null = not calibrated.
 */
export function calibrationCeilingKg(
  sizeLabel: string,
  calibration: BrandCalibrationEntry[]
): number | null {
  const byKey = new Map(
    calibration.map((c) => [normalizeFitSizeLabel(c.size), c.maxWeightKg])
  );
  const key = normalizeFitSizeLabel(sizeLabel);
  if (byKey.has(key)) return byKey.get(key)!;
  const letter = NUMERIC_TO_LETTER[parseInt(key, 10)];
  if (letter && byKey.has(letter)) return byKey.get(letter)!;
  if (key === "ML" && byKey.has("M") && byKey.has("L"))
    return Math.round(((byKey.get("M")! + byKey.get("L")!) / 2) * 10) / 10;
  return null;
}

// ---------------------------------------------------------------------
// Recommendation
// ---------------------------------------------------------------------

interface ScoredSize {
  size: string;
  score: number; // lower = better fit
  chestDiff: number | null; // effective garment − (body + ease)
  lengthCm: number | null;
}

function scoreMeasuredSizes(
  sizes: string[],
  measurements: GarmentMeasurement[],
  body: { chestCm: number; waistCm?: number },
  stretch: FabricStretch,
  preference: FitPreference
): ScoredSize[] {
  const byKey = new Map(
    measurements.map((m) => [normalizeFitSizeLabel(m.size), m])
  );
  const ease = targetEaseCm(preference);
  const bonus = stretchBonusCm(stretch);
  const scored: ScoredSize[] = [];

  for (const size of sizes) {
    const row = byKey.get(normalizeFitSizeLabel(size));
    if (!row || (row.chestCm == null && row.waistCm == null)) continue;
    let score = 0;
    let chestDiff: number | null = null;
    if (row.chestCm != null) {
      chestDiff = row.chestCm * 2 + bonus - (body.chestCm + ease);
      // Too small hurts more than too big.
      score += chestDiff < 0 ? Math.abs(chestDiff) * 2.2 : chestDiff;
    }
    if (row.waistCm != null && body.waistCm !== undefined) {
      const waistDiff = row.waistCm * 2 + bonus - (body.waistCm + ease * 0.5);
      // Waist mainly guards against too-tight (bottoms/dresses); a
      // roomy garment waist on a top must not drag the pick smaller.
      score +=
        waistDiff < 0 ? Math.abs(waistDiff) * 2.2 * 0.6 : waistDiff * 0.08;
    }
    scored.push({ size, score, chestDiff, lengthCm: row.lengthCm ?? null });
  }
  return scored.sort((a, b) => a.score - b.score);
}

function neighbour(
  orderedSizes: string[],
  size: string,
  direction: 1 | -1
): string | null {
  const index = orderedSizes.indexOf(size);
  if (index === -1) return null;
  return orderedSizes[index + direction] ?? null;
}

const BASIS_NOTES: Record<RecommendationSource, string> = {
  garment: "الحساب ده على قياسات القطعة دي نفسها اللي صاحب المتجر مدخلها.",
  calibration:
    "الحساب ده على معايرة مقاسات البراند نفسه — كل مقاس معروف بيلبس لحد كام كيلو — مش جدول عام.",
  size_guide:
    "لسه مفيش قياسات خاصة بالقطعة دي، فحسبنا على دليل مقاسات القسم — عشان كده الثقة أقل شوية.",
  general:
    "لسه مفيش قياسات للقطعة دي ولا دليل مقاسات لقسمها، فده ترشيح عام تقريبي — لو بين مقاسين، اختيار الأكبر أأمن.",
};

function recommendFromBody(
  profile: FitProfile,
  garment: GarmentFitData,
  orderedSizes: string[],
  body: { chestCm: number; waistCm?: number },
  bodyReason: string,
  confidenceCap: number
): FitRecommendation {
  const fitType = cleanFitType(garment.fitType);
  const stretch = cleanStretch(garment.fabricStretch);

  const own = cleanGarmentMeasurements(garment.measurements).filter((m) =>
    orderedSizes.some(
      (s) => normalizeFitSizeLabel(s) === normalizeFitSizeLabel(m.size)
    )
  );
  const fromGuide =
    own.length === 0 ? measurementsFromSizeGuide(garment.sizeGuide) : [];
  const measurements = own.length > 0 ? own : fromGuide;
  const source: RecommendationSource =
    own.length > 0 ? "garment" : fromGuide.length > 0 ? "size_guide" : "general";

  if (measurements.length > 0) {
    const scored = scoreMeasuredSizes(
      orderedSizes,
      measurements,
      body,
      stretch,
      profile.preference
    );
    if (scored.length > 0) {
      const best = scored[0];
      const second = scored[1];
      const cap = Math.min(
        confidenceCap,
        source === "garment" ? 92 : 76
      );
      let confidence = cap - Math.min(30, best.score * 1.6);
      // A near-tie with the next size honestly lowers confidence.
      if (second && second.score - best.score < 2) confidence -= 6;
      if (measurements.length < orderedSizes.length) confidence -= 4;
      confidence = Math.max(45, Math.round(confidence));

      const alternative =
        second && second.score - best.score < 6
          ? second.size
          : best.chestDiff !== null && best.chestDiff < 0
            ? neighbour(orderedSizes, best.size, 1)
            : neighbour(orderedSizes, best.size, -1);

      const fitBits: string[] = [bodyReason];
      if (fitType === "oversize")
        fitBits.push("والقطعة قصّتها أوفرسايز فهتبقى واسعة بطبيعتها");
      else if (fitType === "slim")
        fitBits.push("والقطعة قصّتها سليم فمقاسها بيبقى على القد");
      if (stretch !== "none")
        fitBits.push(
          stretch === "high"
            ? "وخامتها مطاطية جدًا فهتستحمل"
            : "وخامتها فيها مطاطية خفيفة"
        );
      if (best.lengthCm)
        fitBits.push(`وطول المقاس ده ${best.lengthCm} سم`);

      const betweenSizes = Boolean(second && second.score - best.score < 2);
      return {
        size: best.size,
        alternativeSize:
          alternative && alternative !== best.size ? alternative : null,
        confidence,
        reason:
          `مقاس ${best.size} هو الأقرب ليك — ${fitBits.join("، ")}.` +
          (betweenSizes
            ? " قريب من مقاسين، فلو التفضيل أوسع خد الأكبر — والاستبدال سهل."
            : ""),
        source,
        basisNote: BASIS_NOTES[source],
        betweenSizes,
        biasNote: biasNoteText(garment.bias),
      };
    }
  }

  // General table fallback: score letter/numeric sizes by the body
  // chest they are generally cut for. Here (no real measurements) the
  // cut DOES adjust: oversize is cut roomy so a smaller size fits,
  // slim is cut close so it needs the bigger one.
  const cutAdjustCm =
    fitType === "oversize" ? -6 : fitType === "slim" ? 3 : 0;
  // One-tap deviation + learned bias shift the effective body: a
  // model that runs small needs the bigger size, and vice versa.
  const deviation = cleanFitDeviation(garment.deviation);
  const deviationAdjustCm =
    deviation === "small" ? 4 : deviation === "large" ? -4 : 0;
  const biasAdjustCm =
    garment.bias?.direction === "small"
      ? 2.5
      : garment.bias?.direction === "large"
        ? -2.5
        : 0;
  const effectiveBodyCm =
    body.chestCm +
    cutAdjustCm +
    deviationAdjustCm +
    biasAdjustCm +
    (profile.preference === "loose" ? 5 : 0);
  const generalScored = orderedSizes
    .map((size) => {
      const key = normalizeFitSizeLabel(size);
      const letter =
        key in GENERAL_BODY_CHEST
          ? key
          : NUMERIC_TO_LETTER[parseInt(key, 10)];
      const cutFor = letter ? GENERAL_BODY_CHEST[letter] : undefined;
      if (cutFor === undefined) return null;
      const diff = cutFor - effectiveBodyCm;
      return {
        size,
        score: diff < 0 ? Math.abs(diff) * 2.2 : diff,
        diff,
      };
    })
    .filter((entry): entry is { size: string; score: number; diff: number } =>
      Boolean(entry)
    )
    .sort((a, b) => a.score - b.score);

  if (generalScored.length > 0) {
    const best = generalScored[0];
    const confidence = Math.max(
      42,
      Math.round(Math.min(confidenceCap, 64) - Math.min(18, best.score * 1.2))
    );
    return {
      size: best.size,
      alternativeSize: neighbour(orderedSizes, best.size, 1),
      confidence,
      reason: `مقاس ${best.size} هو الأقرب ليك على جدول المقاسات العام — ${bodyReason}.`,
      source: "general",
      basisNote: BASIS_NOTES.general,
      biasNote: biasNoteText(garment.bias),
    };
  }

  // Sizes we cannot interpret at all (e.g. free-text labels): pick the
  // middle size with low confidence and say so.
  const middle = orderedSizes[Math.floor(orderedSizes.length / 2)];
  return {
    size: middle,
    alternativeSize: neighbour(orderedSizes, middle, 1),
    confidence: 40,
    reason: `مقاسات القطعة دي مكتوبة بصيغة مش معتادة، فده ترشيح تقريبي — راجعي دليل المقاسات أو كلّمينا واتساب قبل الطلب.`,
    source: "general",
    basisNote: BASIS_NOTES.general,
  };
}

/**
 * Brand-calibration path (height/weight): the admin set once what
 * weight each size fits up to; the shopper's weight is adjusted for
 * height (same weight, taller = slimmer), real circumferences when
 * given, the model's one-tap deviation, learned bias and loose
 * preference — then matched to the first size whose ceiling covers
 * it. Near a ceiling she is honestly "between sizes" and gets the
 * larger one with the exchange note, never fake confidence.
 * Returns null when fewer than two product sizes are calibrated.
 */
function recommendFromCalibration(
  profile: FitProfile,
  garment: GarmentFitData,
  orderedSizes: string[]
): FitRecommendation | null {
  const calibration = cleanBrandCalibration(garment.calibration);
  if (calibration.length === 0) return null;
  const entries = orderedSizes
    .map((size) => ({ size, ceiling: calibrationCeilingKg(size, calibration) }))
    .filter(
      (e): e is { size: string; ceiling: number } => e.ceiling !== null
    )
    .sort((a, b) => a.ceiling - b.ceiling);
  if (entries.length < 2) return null;

  const heightCm = profile.heightCm!;
  const weightKg = profile.weightKg!;
  // Normalize weight to a 165cm frame: taller at the same weight is
  // slimmer and fits the smaller size; shorter is the reverse.
  const heightFactor = Math.min(
    1.15,
    Math.max(0.85, Math.pow(165 / heightCm, 1.5))
  );
  let effectiveKg = weightKg * heightFactor;

  const hasCirc =
    profile.chestCircCm !== undefined || profile.waistCircCm !== undefined;
  if (hasCirc) {
    const estimate = estimateBodyFromHeightWeight(heightCm, weightKg);
    let circAdjustKg = 0;
    if (profile.chestCircCm !== undefined)
      circAdjustKg += (profile.chestCircCm - estimate.chestCm) * 0.8;
    if (profile.waistCircCm !== undefined)
      circAdjustKg += (profile.waistCircCm - estimate.waistCm) * 0.4;
    effectiveKg += Math.min(8, Math.max(-8, circAdjustKg));
  }

  const deviation = cleanFitDeviation(garment.deviation);
  if (deviation === "small") effectiveKg += 6;
  else if (deviation === "large") effectiveKg -= 6;
  if (garment.bias?.direction === "small") effectiveKg += 4;
  else if (garment.bias?.direction === "large") effectiveKg -= 4;
  if (profile.preference === "loose") effectiveKg += 4;

  const deviationBit =
    deviation === "small"
      ? "، والموديل ده تلبيسه صغير شوية فحسبنا ده"
      : deviation === "large"
        ? "، والموديل ده تلبيسه واسع فحسبنا ده"
        : "";
  const baseReason = (size: string, ceiling: number) =>
    `مقاس ${size} — على أساس طولك ${heightCm} سم ووزنك ${weightKg} كيلو، والمقاس ده عند البراند ده بيلبس لحد ${ceiling} كيلو${deviationBit}.`;

  const pickIndex = entries.findIndex((e) => effectiveKg <= e.ceiling);

  // Heavier than the largest calibrated size: say so plainly.
  if (pickIndex === -1) {
    const largest = entries[entries.length - 1];
    return {
      size: largest.size,
      alternativeSize: null,
      confidence: 50,
      reason: `أكبر مقاس متوفر هو ${largest.size} وبيلبس لحد ${largest.ceiling} كيلو عند البراند ده — وزنك أعلى من كده شوية، فممكن يبقى ضيق. لو مترددة كلّمينا واتساب قبل الطلب.`,
      source: "calibration",
      basisNote: BASIS_NOTES.calibration,
      betweenSizes: false,
      biasNote: biasNoteText(garment.bias),
    };
  }

  const pick = entries[pickIndex];
  const marginKg = pick.ceiling - effectiveKg;
  const next = entries[pickIndex + 1] ?? null;
  const prevCeiling = pickIndex > 0 ? entries[pickIndex - 1].ceiling : null;

  // Confidence gating: comfortably inside a size = confident; hugging
  // a ceiling = between sizes, recommend the larger one honestly.
  let confidence = hasCirc ? 88 : 82;
  let betweenSizes = false;
  let finalPick = pick;
  if (marginKg <= 2.5 && next) {
    betweenSizes = true;
    finalPick = next;
    confidence -= 14;
  } else if (marginKg <= 5) {
    confidence -= 6;
  }
  if (prevCeiling !== null && effectiveKg - prevCeiling <= 2) {
    // Just above the smaller size's ceiling — already on the larger
    // one, but honestly close to the boundary.
    betweenSizes = true;
    confidence -= 8;
  }
  if (pickIndex === 0 && marginKg > 15) confidence -= 6; // very light for smallest
  confidence = Math.max(48, Math.round(confidence));

  return {
    size: finalPick.size,
    alternativeSize: betweenSizes
      ? pick.size === finalPick.size
        ? (next?.size ?? null)
        : pick.size
      : (next?.size ??
        (pickIndex > 0 ? entries[pickIndex - 1].size : null)),
    confidence,
    reason:
      baseReason(finalPick.size, finalPick.ceiling) +
      (betweenSizes
        ? " انتي بين مقاسين، فاخترنا الأكبر أأمن — ولو طلع واسع الاستبدال سهل حسب سياسة الاستبدال."
        : ""),
    source: "calibration",
    basisNote: BASIS_NOTES.calibration,
    betweenSizes,
    biasNote: biasNoteText(garment.bias),
  };
}

function recommendFromUsualSize(
  profile: FitProfile,
  garment: GarmentFitData,
  orderedSizes: string[]
): FitRecommendation {
  const usual = normalizeFitSizeLabel(profile.usualSize ?? "");
  const fitType = cleanFitType(garment.fitType);

  // Find the usual size (or its numeric/letter equivalent) in this
  // product's sizes.
  let index = orderedSizes.findIndex(
    (s) => normalizeFitSizeLabel(s) === usual
  );
  let converted = false;
  if (index === -1) {
    const equivalent =
      NUMERIC_TO_LETTER[parseInt(usual, 10)] ??
      (LETTER_TO_NUMERIC[usual] ? String(LETTER_TO_NUMERIC[usual]) : null);
    if (equivalent) {
      index = orderedSizes.findIndex(
        (s) => normalizeFitSizeLabel(s) === equivalent
      );
      converted = index !== -1;
    }
  }

  if (index === -1) {
    // Cannot map: fall back to the general body estimate for the usual
    // size, if we know it; otherwise middle size, low confidence.
    const letter =
      usual in GENERAL_BODY_CHEST
        ? usual
        : NUMERIC_TO_LETTER[parseInt(usual, 10)];
    if (letter && GENERAL_BODY_CHEST[letter]) {
      return recommendFromBody(
        profile,
        garment,
        orderedSizes,
        { chestCm: GENERAL_BODY_CHEST[letter] },
        `على أساس مقاسك المعتاد ${profile.usualSize}`,
        62
      );
    }
    const middle = orderedSizes[Math.floor(orderedSizes.length / 2)];
    return {
      size: middle,
      alternativeSize: neighbour(orderedSizes, middle, 1),
      confidence: 42,
      reason: `مقاسك المعتاد مش من مقاسات القطعة دي، فده ترشيح تقريبي — لو فيه تردد اختيار الأكبر أأمن.`,
      source: "general",
      basisNote: BASIS_NOTES.general,
    };
  }

  let shift = 0;
  if (profile.usualFit === "tight") shift = 1;
  else if (profile.usualFit === "loose") shift = -1;
  // One-tap model deviation: a small-running model pushes one size
  // up (unless she already finds her usual size loose), and reverse.
  const deviation = cleanFitDeviation(garment.deviation);
  if (shift === 0 && deviation === "small" && profile.usualFit !== "loose")
    shift = 1;
  else if (shift === 0 && deviation === "large" && profile.usualFit !== "tight")
    shift = -1;
  // Wanting it loose on a slim cut also pushes one size up; an
  // oversize cut already gives the room, so no shift there.
  if (profile.preference === "loose" && shift === 0 && fitType === "slim")
    shift = 1;
  if (fitType === "oversize" && profile.usualFit === "exact" && profile.preference === "exact")
    shift = -1;

  const targetIndex = Math.min(
    orderedSizes.length - 1,
    Math.max(0, index + shift)
  );
  const size = orderedSizes[targetIndex];
  const clamped = targetIndex !== index + shift;

  const own = cleanGarmentMeasurements(garment.measurements);
  const calibrated = cleanBrandCalibration(garment.calibration).length > 0;
  const source: RecommendationSource =
    own.length > 0 ? "garment" : calibrated ? "calibration" : "general";
  let confidence =
    source === "garment" ? 84 : source === "calibration" ? 80 : 74;
  if (converted) confidence -= 6;
  if (clamped) confidence -= 8;

  const shiftReason =
    shift > 0
      ? profile.usualFit === "tight"
        ? `مقاسك المعتاد ${profile.usualSize} بيبقى ضيق عليك، فطلعنا مقاس`
        : deviation === "small"
          ? `الموديل ده تلبيسه صغير، فطلعنا مقاس عن مقاسك المعتاد ${profile.usualSize}`
          : `التفضيل واسع والقصّة سليم، فطلعنا مقاس`
      : shift < 0
        ? profile.usualFit === "loose"
          ? `مقاسك المعتاد ${profile.usualSize} بيبقى واسع، فنزلنا مقاس`
          : deviation === "large"
            ? `الموديل ده تلبيسه واسع، فنزلنا مقاس عن مقاسك المعتاد ${profile.usualSize}`
            : `القطعة أوفرسايز، فنزلنا مقاس عن مقاسك المعتاد`
        : `ده نفس مقاسك المعتاد ${profile.usualSize} وبيبقى مظبوط`;

  return {
    size,
    alternativeSize:
      neighbour(orderedSizes, size, shift >= 0 ? 1 : -1) ??
      neighbour(orderedSizes, size, shift >= 0 ? -1 : 1),
    confidence,
    reason: `مقاس ${size} — ${shiftReason}.`,
    source,
    basisNote:
      source === "garment"
        ? BASIS_NOTES.garment
        : source === "calibration"
          ? BASIS_NOTES.calibration
          : "الحساب على مقاسك المعتاد وجدول المقاسات العام، من غير قياسات خاصة بالقطعة دي.",
    biasNote: biasNoteText(garment.bias),
  };
}

/** Usual age-size label («0-3 شهور»…«4-8 سنين») — mirrors
 *  lib/kids-theme KIDS_SIZE_BANDS; inlined so this pure module stays
 *  dependency-free for its unit-test loaders. */
function kidsAgeSizeLabel(ageMonths: number): string {
  if (ageMonths < 3) return "0-3 شهور";
  if (ageMonths < 6) return "3-6 شهور";
  if (ageMonths < 12) return "6-12 شهر";
  if (ageMonths < 24) return "1-2 سنة";
  if (ageMonths < 48) return "2-4 سنين";
  return "4-8 سنين";
}

/** Typical child height (cm) by age — only to spot tall/short for age. */
function expectedKidHeightCm(ageYears: number): number {
  // Babies grow fast then slow: piecewise through typical heights
  // (0m≈50, 6m≈67, 12m≈75, 24m≈88cm), then the older-kid line.
  const months = ageYears * 12;
  if (months <= 6) return 50 + months * (17 / 6);
  if (months <= 12) return 67 + (months - 6) * (8 / 6);
  if (months <= 24) return 75 + (months - 12) * (13 / 12);
  return 75 + ageYears * 6.5;
}

function recommendForKids(
  profile: FitProfile,
  orderedSizes: string[]
): FitRecommendation {
  const ageMonths =
    profile.ageMonths ?? Math.round((profile.ageYears ?? 0) * 12);
  const age = ageMonths / 12;
  const height = profile.kidHeightCm ?? 0;
  const heightDelta = height - expectedKidHeightCm(age);
  const tallForAge = heightDelta >= 8;
  const shortForAge = heightDelta <= -8;
  // Optional weight: a child well above the typical weight for the
  // age band sizes up too (same one-band rule as tall-for-age).
  const expectedWeightKg =
    ageMonths < 12
      ? 3.5 + ageMonths * 0.55
      : 9.5 + (age - 1) * 2.2;
  const heavyForAge =
    profile.kidWeightKg !== undefined &&
    profile.kidWeightKg > expectedWeightKg * 1.35;
  const ageText =
    ageMonths < 24
      ? `${ageMonths} شهر`
      : `${Math.round(age * 10) / 10} سنة`;

  // Parse each label into MONTHS: «0-3 شهور» / «3-6M» are months,
  // «1-2 سنة» / «2Y» / «2-4 سنين» are years, «128 سم» is height, a
  // bare range starting at 0 or topping past 12 («6-12») is months,
  // other bare ranges («2-4») are years. Height labels win when
  // present (most precise for kids).
  interface KidSize {
    label: string;
    minMonths?: number;
    maxMonths?: number;
    heightCm?: number;
  }
  const parsed: KidSize[] = orderedSizes.map((label) => {
    const numbers = (label.match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) =>
      parseFloat(n.replace(",", "."))
    );
    if (numbers.length === 0) return { label };
    if (/سم|cm/i.test(label) || numbers[0] >= 70)
      return { label, heightCm: numbers[0] };
    const isMonths = /شهر|شهور|months?|\d\s*m\b/i.test(label);
    const isYears = /سنة|سنين|سنوات|years?|\d\s*y\b/i.test(label);
    const lo = numbers[0];
    const hi = numbers.length >= 2 ? numbers[1] : numbers[0];
    const asMonths =
      isMonths || (!isYears && (lo === 0 || hi > 12));
    const factor = asMonths ? 1 : 12;
    return { label, minMonths: lo * factor, maxMonths: hi * factor };
  });

  const byHeight = parsed.filter((p) => p.heightCm !== undefined);
  if (byHeight.length > 0) {
    const sorted = [...byHeight].sort(
      (a, b) => (a.heightCm ?? 0) - (b.heightCm ?? 0)
    );
    // First size whose height label covers the child (+ loose pref
    // prefers the next one up for growing room).
    let pick =
      sorted.find((p) => (p.heightCm ?? 0) >= height) ??
      sorted[sorted.length - 1];
    if (profile.preference === "loose") {
      const idx = sorted.indexOf(pick);
      if (sorted[idx + 1] && (pick.heightCm ?? 0) - height < 4)
        pick = sorted[idx + 1];
    }
    const idx = sorted.indexOf(pick);
    return {
      size: pick.label,
      alternativeSize: sorted[idx + 1]?.label ?? sorted[idx - 1]?.label ?? null,
      confidence: 82,
      reason: `مقاس ${pick.label} — على أساس طول الطفل ${height} سم، وده أدق من العمر لوحده.`,
      source: "general",
      basisNote:
        "مقاسات الأطفال هنا بالطول، فالحساب على طول الطفل اللي كتبتيه.",
    };
  }

  const byAge = parsed.filter((p) => p.minMonths !== undefined);
  if (byAge.length > 0) {
    const sorted = [...byAge].sort(
      (a, b) => (a.minMonths ?? 0) - (b.minMonths ?? 0)
    );
    let index = sorted.findIndex(
      (p) =>
        ageMonths >= (p.minMonths ?? 0) &&
        ageMonths < (p.maxMonths ?? p.minMonths ?? 0)
    );
    if (index === -1) {
      // Exact top boundary belongs to that band; past everything = last.
      index = sorted.findIndex((p) => ageMonths === p.maxMonths);
    }
    if (index === -1) {
      index =
        ageMonths < (sorted[0].minMonths ?? 0) ? 0 : sorted.length - 1;
    }
    let shift = 0;
    if (tallForAge || heavyForAge || profile.preference === "loose")
      shift = 1;
    if (shortForAge && !heavyForAge && profile.preference !== "loose")
      shift = -1;
    const target = Math.min(sorted.length - 1, Math.max(0, index + shift));
    const pick = sorted[target];
    const clamped = target !== index + shift;
    return {
      size: pick.label,
      alternativeSize:
        sorted[target + 1]?.label ?? sorted[target - 1]?.label ?? null,
      confidence: clamped ? 62 : 76,
      reason: `مقاس ${pick.label} — الطفل عمره ${ageText} وطوله ${height} سم${
        tallForAge
          ? "، وهو أطول من المعتاد لعمره فطلعنا مقاس"
          : heavyForAge
            ? "، ووزنه أكبر من المعتاد لعمره فطلعنا مقاس"
          : shortForAge && shift < 0
            ? "، وهو أقصر من المعتاد لعمره فنزلنا مقاس"
            : profile.preference === "loose" && shift > 0
              ? "، وطلعنا مقاس عشان يبقى واسع ويكفيه وهو بيكبر"
              : ""
      }.`,
      source: "general",
      basisNote:
        "الحساب على عمر الطفل وطوله وجدول مقاسات أطفال عام — الأطفال بتكبر بسرعة، فلو بين مقاسين اختيار الأكبر أأمن.",
    };
  }

  // Letter sizes for a child: rough age → letter mapping, low trust.
  const letterForAge =
    age <= 4 ? "XS" : age <= 7 ? "S" : age <= 10 ? "M" : age <= 13 ? "L" : "XL";
  const index = orderedSizes.findIndex(
    (s) => normalizeFitSizeLabel(s) === letterForAge
  );
  const pick =
    index === -1
      ? orderedSizes[Math.floor(orderedSizes.length / 2)]
      : orderedSizes[
          Math.min(
            orderedSizes.length - 1,
            index + (tallForAge || profile.preference === "loose" ? 1 : 0)
          )
        ];
  return {
    size: pick,
    alternativeSize: neighbour(orderedSizes, pick, 1),
    confidence: 55,
    reason: `مقاس ${pick} تقريبي لعمر ${ageText} (مقاس العمر المعتاد: ${kidsAgeSizeLabel(ageMonths)}) — مقاسات القطعة دي مش مكتوبة بالعمر، فلو فيه تردد اختيار الأكبر أأمن.`,
    source: "general",
    basisNote: BASIS_NOTES.general,
  };
}

/**
 * Main entry: recommend a size for one product from a shopper profile.
 * Returns null only when the product has no sizes or the profile is
 * invalid (the form validates first; this stays defensive).
 */
export function recommendSize(
  profile: FitProfile,
  garment: GarmentFitData
): FitRecommendation | null {
  const checked = validateFitProfile(profile);
  if (!checked.ok) return null;
  const sizes = Array.from(
    new Set((garment.sizes ?? []).map((s) => String(s).trim()).filter(Boolean))
  );
  if (sizes.length === 0) return null;
  const orderedSizes = sortFitSizes(sizes);
  const p = checked.profile;

  if (orderedSizes.length === 1) {
    return {
      size: orderedSizes[0],
      alternativeSize: null,
      confidence: 60,
      reason: `القطعة دي متوفرة بمقاس واحد بس (${orderedSizes[0]}) — لو فيه تردد في مناسبته، التواصل واتساب قبل الطلب أأمن.`,
      source: "general",
      basisNote: BASIS_NOTES.general,
    };
  }

  switch (p.mode) {
    case "height_weight": {
      const estimate = estimateBodyFromHeightWeight(p.heightCm!, p.weightKg!);
      // Real circumferences beat the height/weight estimate.
      const body = {
        chestCm: p.chestCircCm ?? estimate.chestCm,
        waistCm: p.waistCircCm ?? estimate.waistCm,
      };
      const hasMeasurements =
        cleanGarmentMeasurements(garment.measurements).length > 0;
      if (!hasMeasurements) {
        const calibrated = recommendFromCalibration(p, garment, orderedSizes);
        if (calibrated) return calibrated;
      }
      const hasCirc =
        p.chestCircCm !== undefined || p.waistCircCm !== undefined;
      return recommendFromBody(
        p,
        garment,
        orderedSizes,
        body,
        hasCirc
          ? `على أساس مقاسات جسمك اللي كتبتيها`
          : `على أساس طولك ${p.heightCm} سم ووزنك ${p.weightKg} كيلو`,
        hasCirc ? 95 : 92
      );
    }
    case "body_shape": {
      const chestCm = SHAPE_BODY_CHEST[p.bodyShape!];
      return recommendFromBody(
        p,
        garment,
        orderedSizes,
        { chestCm },
        `على أساس شكل جسمك (${BODY_SHAPE_LABELS[p.bodyShape!]})`,
        70
      );
    }
    case "usual_size":
      return recommendFromUsualSize(p, garment, orderedSizes);
    case "kids":
      return recommendForKids(p, orderedSizes);
    default:
      return null;
  }
}

// ---------------------------------------------------------------------
// Kids-product detection (the kids fit tab shows ONLY on kids
// products — an adult product offering «للأطفال» confused shoppers).
// Category/name keywords, Arabic + English, normalized the same way
// search does (ة/ه، ي/ى، إ/ا) so spelling variants still match.
// ---------------------------------------------------------------------

const KIDS_PRODUCT_TERMS = [
  "اطفال", "أطفال", "اولادي", "أولادي", "بناتي اطفال", "بيبي",
  "رضع", "محير", "محيّر", "kids", "kid", "children", "baby",
  "toddler", "junior",
];

function normalizeForKids(text: string): string {
  return (text ?? "")
    .toLowerCase()
    .replace(/[إأآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[^a-z0-9\u0600-\u06FF\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** True when title/category say this is a kids product. */
export function isKidsProduct(product: {
  title?: string | null;
  category?: string | null;
}): boolean {
  const text = ` ${normalizeForKids(
    `${product.title ?? ""} ${product.category ?? ""}`
  )} `;
  return KIDS_PRODUCT_TERMS.some((term) =>
    text.includes(` ${normalizeForKids(term)} `)
  );
}
