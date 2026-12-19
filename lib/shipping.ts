// Shipping-upgrade phase: zones, overrides, disabled governorates and
// the free-shipping progress math — pure logic shared by the admin UI,
// the storefront and the server so every surface agrees.
//
// Data-preservation contract: the EFFECTIVE price of a governorate is
// always its own stored ShippingRate.price (exactly as before this
// phase). A zone carries a reference price + delivery estimate; a
// governorate whose stored price differs from its zone price is an
// «استثناء» (override). Applying a zone price writes that price into
// every governorate of the zone (clearing overrides there); editing a
// single governorate afterwards creates a fresh override, and
// reset-to-zone writes the zone price back. Existing prices therefore
// survive the upgrade untouched until the admin explicitly applies a
// zone price.

import { GOVERNORATES } from "@/lib/governorates";

export type ShippingZoneKey =
  | "greater-cairo"
  | "delta"
  | "alex-coast"
  | "upper-egypt"
  | "border";

export type ShippingZoneDef = {
  key: ShippingZoneKey;
  name: string;
  governorates: readonly string[];
};

// All 27 governorates, each in exactly one zone (unit-checked).
export const SHIPPING_ZONES: readonly ShippingZoneDef[] = [
  {
    key: "greater-cairo",
    name: "القاهرة الكبرى",
    governorates: ["القاهرة", "الجيزة", "القليوبية"],
  },
  {
    key: "delta",
    name: "الدلتا",
    governorates: [
      "الدقهلية",
      "الغربية",
      "المنوفية",
      "الشرقية",
      "كفر الشيخ",
      "البحيرة",
      "دمياط",
    ],
  },
  {
    key: "alex-coast",
    name: "الإسكندرية والساحل",
    governorates: ["الإسكندرية", "مطروح", "بورسعيد", "الإسماعيلية", "السويس"],
  },
  {
    key: "upper-egypt",
    name: "الصعيد",
    governorates: [
      "الفيوم",
      "بني سويف",
      "المنيا",
      "أسيوط",
      "سوهاج",
      "قنا",
      "الأقصر",
      "أسوان",
    ],
  },
  {
    key: "border",
    name: "المحافظات الحدودية",
    governorates: ["البحر الأحمر", "الوادي الجديد", "جنوب سيناء", "شمال سيناء"],
  },
] as const;

const ZONE_BY_GOVERNORATE = new Map<string, ShippingZoneDef>(
  SHIPPING_ZONES.flatMap((zone) =>
    zone.governorates.map((governorate) => [governorate, zone] as const)
  )
);

export function zoneForGovernorate(
  governorate: string
): ShippingZoneDef | null {
  return ZONE_BY_GOVERNORATE.get(governorate) ?? null;
}

export function zoneByKey(key: string): ShippingZoneDef | null {
  return SHIPPING_ZONES.find((zone) => zone.key === key) ?? null;
}

/** Every governorate mapped exactly once — guard for future edits. */
export function zoneMappingIsComplete(): boolean {
  const mapped = SHIPPING_ZONES.flatMap((zone) => zone.governorates);
  return (
    mapped.length === GOVERNORATES.length &&
    new Set(mapped).size === GOVERNORATES.length &&
    GOVERNORATES.every((governorate) => mapped.includes(governorate))
  );
}

export type ShippingZoneView = {
  key: ShippingZoneKey;
  name: string;
  price: number;
  /** Admin-entered estimate text (e.g. «1-2 أيام»); "" = hidden. */
  deliveryEstimate: string;
  governorates: string[];
};

export type ShippingRateView = {
  governorate: string;
  price: number;
  enabled: boolean;
  /** Hardening: a real stored row with price > 0 exists. Missing row
   *  or 0 price = unpriced — checkout rejects it (never silent 0). */
  priced: boolean;
  zoneKey: ShippingZoneKey;
  zoneName: string;
  zonePrice: number;
  deliveryEstimate: string;
  /** Stored price differs from the zone reference price. */
  isOverride: boolean;
};

export type ShippingConfig = {
  rates: ShippingRateView[];
  zones: ShippingZoneView[];
  freeShippingThreshold: number;
};

/** Arabic day plural: 1 يوم، 2 يومين، 3-10 أيام، 11+ يوم. */
export function arabicDaysUnit(n: number): string {
  if (n === 1) return "يوم";
  if (n === 2) return "يومين";
  if (n >= 3 && n <= 10) return "أيام";
  return "يوم";
}

const toLatinDigits = (text: string) =>
  text.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x660));

/** Display estimate with a unit: bare «3» / «2-5» become «3 أيام». */
export function formatDeliveryEstimate(raw: string | null | undefined): string {
  const text = String(raw ?? "").trim();
  if (!text) return "";
  const bare = text.match(
    /^([0-9\u0660-\u0669]+)(\s*[-–—]\s*([0-9\u0660-\u0669]+))?$/
  );
  if (bare) {
    const last = Number(toLatinDigits(bare[3] ?? bare[1]));
    return `${text} ${arabicDaysUnit(last)}`;
  }
  return text;
}

/**
 * Reference price for a zone that has no stored row yet: the most
 * common current governorate price in the zone (ties → the first
 * governorate's price in zone order). Display-only derivation — it
 * never changes any effective price.
 */
export function deriveZonePrice(prices: number[]): number {
  if (prices.length === 0) return 0;
  const counts = new Map<number, number>();
  for (const price of prices) counts.set(price, (counts.get(price) ?? 0) + 1);
  let best = prices[0];
  let bestCount = 0;
  for (const price of prices) {
    const count = counts.get(price) ?? 0;
    if (count > bestCount) {
      best = price;
      bestCount = count;
    }
  }
  return best;
}

export function isOverridePrice(price: number, zonePrice: number): boolean {
  return Math.round(price * 100) !== Math.round(zonePrice * 100);
}

export const DISABLED_GOVERNORATE_MESSAGE =
  "المحافظة دي مش متاحة للشحن حاليًا. اختر محافظة تانية عشان تكمل الطلب.";

export type FreeShippingProgress = {
  isFree: boolean;
  remaining: number;
  percent: number;
};

/**
 * Progress toward free shipping. `subtotal` must be the after-discount
 * goods total — the same figure the server judges the threshold on.
 * Returns null when no threshold is configured (nothing to show).
 */
/**
 * The one free-shipping claim rule: a claim may show ONLY when a
 * positive threshold is configured, and "free" is true exactly when
 * the (after-discount) subtotal reaches it — never before.
 */
export function freeShippingClaim(
  threshold: number,
  subtotal: number
): { threshold: number; isFree: boolean; remaining: number } | null {
  if (!Number.isFinite(threshold) || threshold <= 0) return null;
  const total = Number.isFinite(subtotal) ? Math.max(0, subtotal) : 0;
  return {
    threshold,
    isFree: total >= threshold,
    remaining: Math.max(0, threshold - total),
  };
}

export function freeShippingProgress(
  threshold: number,
  subtotal: number
): FreeShippingProgress | null {
  if (!Number.isFinite(threshold) || threshold <= 0) return null;
  const safeSubtotal = Math.max(0, Number.isFinite(subtotal) ? subtotal : 0);
  const remaining = Math.max(0, Math.round((threshold - safeSubtotal) * 100) / 100);
  return {
    isFree: remaining <= 0,
    remaining,
    percent: Math.min(100, Math.round((safeSubtotal / threshold) * 100)),
  };
}
