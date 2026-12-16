// Coupons phase: pure coupon logic shared by admin, checkout preview
// and the order API. The server is always the real gate — the browser
// sends only the code string and every rule is re-checked here against
// database values at order creation (AGENTS.md rule 3).

import { roundMoney } from "@/lib/checkout";
import { formatPrice } from "@/lib/format";

export type CouponType = "percent" | "fixed";

export interface CouponLike {
  code: string;
  type: string;
  value: number;
  minSubtotal: number;
  maxDiscount: number | null;
  startsAt: Date | string | null;
  endsAt: Date | string | null;
  usageLimit: number | null;
  perCustomerLimit: number | null;
  usedCount: number;
  isActive: boolean;
}

/** Codes are case-insensitive: stored and compared uppercase, trimmed. */
export function normalizeCouponCode(value: unknown): string {
  return typeof value === "string" ? value.trim().toUpperCase() : "";
}

export const COUPON_CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{2,39}$/;

export type CouponRejectReason =
  | "invalid"
  | "not_started"
  | "expired"
  | "min_subtotal"
  | "exhausted"
  | "per_customer";

export type CouponEvaluation =
  | { ok: true; discountAmount: number }
  | { ok: false; reason: CouponRejectReason; message: string };

/**
 * Discount for a subtotal, before any eligibility checks.
 * Percent: subtotal * value%, capped by maxDiscount when set.
 * Fixed: the amount, never more than the subtotal itself.
 */
export function computeDiscount(
  coupon: Pick<CouponLike, "type" | "value" | "maxDiscount">,
  subtotal: number
): number {
  if (subtotal <= 0) return 0;
  let discount =
    coupon.type === "percent"
      ? (subtotal * Number(coupon.value)) / 100
      : Number(coupon.value);
  if (coupon.type === "percent" && coupon.maxDiscount != null) {
    discount = Math.min(discount, Number(coupon.maxDiscount));
  }
  return roundMoney(Math.max(0, Math.min(discount, subtotal)));
}

/**
 * Full eligibility check against a server-computed subtotal.
 * Messages are customer-facing Arabic and reveal no more than needed:
 * an unknown/inactive code is simply "غير صالح".
 */
export function evaluateCoupon(
  coupon: CouponLike | null | undefined,
  subtotal: number,
  now: Date = new Date()
): CouponEvaluation {
  if (!coupon || !coupon.isActive) {
    return { ok: false, reason: "invalid", message: "كود الخصم غير صالح." };
  }
  if (coupon.startsAt && new Date(coupon.startsAt) > now) {
    return {
      ok: false,
      reason: "not_started",
      message: "الكوبون ده لسه مبدأش.",
    };
  }
  if (coupon.endsAt && new Date(coupon.endsAt) < now) {
    return { ok: false, reason: "expired", message: "الكوبون ده منتهي." };
  }
  if (subtotal < Number(coupon.minSubtotal ?? 0)) {
    return {
      ok: false,
      reason: "min_subtotal",
      message: `الكوبون ده بيشتغل على طلبات بقيمة ${formatPrice(
        coupon.minSubtotal
      )} أو أكثر.`,
    };
  }
  if (
    coupon.usageLimit != null &&
    coupon.usedCount >= coupon.usageLimit
  ) {
    return {
      ok: false,
      reason: "exhausted",
      message: "الكوبون ده استنفد عدد مرات الاستخدام.",
    };
  }
  return { ok: true, discountAmount: computeDiscount(coupon, subtotal) };
}

export const PER_CUSTOMER_MESSAGE =
  "استخدمت الكوبون ده قبل كده ووصلت للحد المسموح ليك.";

export type CouponStatus = "active" | "scheduled" | "expired" | "exhausted" | "inactive";

export const COUPON_STATUS_LABELS: Record<CouponStatus, string> = {
  active: "نشط",
  scheduled: "لم يبدأ",
  expired: "منتهي",
  exhausted: "مستنفد",
  inactive: "موقوف",
};

export function couponStatus(
  coupon: CouponLike,
  now: Date = new Date()
): CouponStatus {
  if (!coupon.isActive) return "inactive";
  if (coupon.startsAt && new Date(coupon.startsAt) > now) return "scheduled";
  if (coupon.endsAt && new Date(coupon.endsAt) < now) return "expired";
  if (coupon.usageLimit != null && coupon.usedCount >= coupon.usageLimit)
    return "exhausted";
  return "active";
}

export interface CouponInput {
  code: string;
  type: CouponType;
  value: number;
  minSubtotal: number;
  maxDiscount: number | null;
  startsAt: Date | null;
  endsAt: Date | null;
  usageLimit: number | null;
  perCustomerLimit: number | null;
  isActive: boolean;
}

function parseOptionalDate(value: unknown): Date | null | "invalid" {
  if (value === null || value === undefined || value === "") return null;
  const date = new Date(value as string);
  return Number.isNaN(date.getTime()) ? "invalid" : date;
}

function parseOptionalPositiveInt(
  value: unknown
): number | null | "invalid" {
  if (value === null || value === undefined || value === "") return null;
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : "invalid";
}

/**
 * Admin create/edit validation. Returns Arabic field errors; the API
 * is the gate, the admin form mirrors these messages.
 */
export const NEW_COUPON_MIN_LENGTH = 5;

export function validateCouponInput(
  body: any,
  options?: { isNew?: boolean }
):
  | { ok: true; data: CouponInput }
  | { ok: false; fieldErrors: Record<string, string> } {
  const fieldErrors: Record<string, string> = {};

  const code = normalizeCouponCode(body?.code);
  if (!COUPON_CODE_PATTERN.test(code)) {
    fieldErrors.code =
      "الكود من 3 لـ40 حرف أو رقم إنجليزي، وممكن يحتوي - أو _.";
  } else if (options?.isNew && code.length < NEW_COUPON_MIN_LENGTH) {
    // Hardening: NEW coupons need at least 5 characters (short codes
    // are guessable). Existing short coupons stay editable/usable.
    fieldErrors.code = `الكود الجديد لازم يكون ${NEW_COUPON_MIN_LENGTH} حروف أو أرقام على الأقل عشان ميبقاش سهل التخمين.`;
  }

  const type: CouponType = body?.type === "fixed" ? "fixed" : "percent";
  const value = Number(body?.value);
  if (!Number.isFinite(value) || value <= 0) {
    fieldErrors.value = "اكتب قيمة خصم أكبر من صفر.";
  } else if (type === "percent" && value > 100) {
    fieldErrors.value = "النسبة المئوية لا تتجاوز 100%.";
  }

  const minSubtotal =
    body?.minSubtotal === "" || body?.minSubtotal == null
      ? 0
      : Number(body.minSubtotal);
  if (!Number.isFinite(minSubtotal) || minSubtotal < 0) {
    fieldErrors.minSubtotal = "الحد الأدنى لقيمة الطلب لا يكون سالبًا.";
  }

  let maxDiscount: number | null = null;
  if (type === "percent" && body?.maxDiscount !== "" && body?.maxDiscount != null) {
    maxDiscount = Number(body.maxDiscount);
    if (!Number.isFinite(maxDiscount) || maxDiscount <= 0) {
      fieldErrors.maxDiscount = "الحد الأقصى للخصم أكبر من صفر، أو سيبه فاضي.";
      maxDiscount = null;
    }
  }

  const startsAt = parseOptionalDate(body?.startsAt);
  if (startsAt === "invalid") fieldErrors.startsAt = "تاريخ البداية غير صالح.";
  const endsAt = parseOptionalDate(body?.endsAt);
  if (endsAt === "invalid") fieldErrors.endsAt = "تاريخ الانتهاء غير صالح.";
  if (
    startsAt instanceof Date &&
    endsAt instanceof Date &&
    endsAt <= startsAt
  ) {
    fieldErrors.endsAt = "تاريخ الانتهاء لازم يكون بعد تاريخ البداية.";
  }

  const usageLimit = parseOptionalPositiveInt(body?.usageLimit);
  if (usageLimit === "invalid")
    fieldErrors.usageLimit = "حد الاستخدام الكلي رقم صحيح أكبر من صفر، أو سيبه فاضي.";
  const perCustomerLimit = parseOptionalPositiveInt(body?.perCustomerLimit);
  if (perCustomerLimit === "invalid")
    fieldErrors.perCustomerLimit =
      "حد الاستخدام للعميل رقم صحيح أكبر من صفر، أو سيبه فاضي.";

  if (Object.keys(fieldErrors).length > 0) return { ok: false, fieldErrors };

  return {
    ok: true,
    data: {
      code,
      type,
      value: roundMoney(value),
      minSubtotal: roundMoney(minSubtotal),
      maxDiscount: maxDiscount == null ? null : roundMoney(maxDiscount),
      startsAt: startsAt instanceof Date ? startsAt : null,
      endsAt: endsAt instanceof Date ? endsAt : null,
      usageLimit: usageLimit === "invalid" ? null : usageLimit,
      perCustomerLimit:
        perCustomerLimit === "invalid" ? null : perCustomerLimit,
      isActive: body?.isActive !== false,
    },
  };
}
