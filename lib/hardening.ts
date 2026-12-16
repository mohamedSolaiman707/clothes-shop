// Hardening phase (Group A): pure logic shared by server routes, the
// storefront and unit tests — archive decision, priced-shipping rule,
// honest coverage/discount claims, exchange-days setting parsing,
// rate-limit windows, stale-pending detection, variant-diff planning
// (preserve variant IDs on product edit) and CSV formula escaping.
// No DB, no env, no React here.

/** StoreSetting key for the size-exchange window (days). */
export const EXCHANGE_DAYS_KEY = "exchange_days";
export const DEFAULT_EXCHANGE_DAYS = 14;

/** Parse the stored exchange-days value; anything unusable → default. */
export function parseExchangeDays(value: unknown): number {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 60) return DEFAULT_EXCHANGE_DAYS;
  return n;
}

/** «14 يوم» with correct Arabic plural (1 يوم، 2 يومين، 3-10 أيام، 11+ يوم). */
export function exchangeDaysLabel(days: number): string {
  const n = parseExchangeDays(days);
  if (n === 1) return "يوم واحد";
  if (n === 2) return "يومين";
  if (n >= 3 && n <= 10) return `${n} أيام`;
  return `${n} يوم`;
}

export interface ShippingRateLike {
  governorate?: string;
  price: number;
  enabled?: boolean | null;
  /** False when no ShippingRate row exists at all (missing ≠ free). */
  priced?: boolean;
}

/**
 * A governorate can take orders only when it is enabled AND has a real
 * stored price > 0. A missing row, a disabled row, or a 0 price is
 * "unpriced" — checkout must reject it, never silently charge 0.
 * (Intentional free shipping goes through the free-shipping threshold,
 * not a 0 rate.)
 */
export function isPricedShippingRate(
  rate: ShippingRateLike | null | undefined
): boolean {
  if (!rate) return false;
  if (rate.enabled === false) return false;
  if (rate.priced === false) return false;
  const price = Number(rate.price);
  return Number.isFinite(price) && price > 0;
}

export const UNPRICED_GOVERNORATE_MESSAGE =
  "الشحن للمحافظة دي مش متسعّر حاليًا، فمش هنقدر نأكد الطلب عليها. اختر محافظة تانية أو كلمنا واتساب وهنساعدك.";

export interface ShippingCoverage {
  covered: number;
  total: number;
  /** Honest label: «شحن لكل المحافظات» ONLY when every governorate is
   *  enabled and priced; otherwise a counted/generic label. */
  label: string;
  /** Governorates that cannot take orders right now (disabled/unpriced). */
  unavailable: string[];
}

export function shippingCoverage(
  rates: Array<ShippingRateLike & { governorate: string }>
): ShippingCoverage {
  const unavailable = rates
    .filter((rate) => !isPricedShippingRate(rate))
    .map((rate) => rate.governorate);
  const covered = rates.length - unavailable.length;
  const label =
    rates.length > 0 && covered === rates.length
      ? "شحن لكل المحافظات"
      : covered > 0
        ? `شحن داخل مصر لـ${covered} محافظة`
        : "شحن داخل مصر";
  return { covered, total: rates.length, label, unavailable };
}

/**
 * Real maximum catalog discount percent (for any «خصم لحد X%» claim —
 * computed from actual prices, never hardcoded). 0 = no discount in
 * the catalog, so no claim may be shown.
 */
export function maxCatalogDiscountPercent(
  products: Array<{
    price: number;
    finalPrice?: number | null;
    discount?: number | null;
    archivedAt?: string | Date | null;
  }>
): number {
  let max = 0;
  for (const product of products) {
    if (product.archivedAt) continue;
    const price = Number(product.price);
    const finalPrice = Number(product.finalPrice);
    let percent = 0;
    if (Number.isFinite(price) && price > 0 && Number.isFinite(finalPrice) && finalPrice > 0 && finalPrice < price) {
      percent = ((price - finalPrice) / price) * 100;
    } else if (Number.isFinite(Number(product.discount))) {
      percent = Number(product.discount);
    }
    if (percent > max && percent <= 100) max = percent;
  }
  return Math.floor(max);
}

/**
 * Product delete decision: a product with order history or reviews is
 * ARCHIVED (order/review history must never be destroyed); only a
 * never-sold, never-reviewed product may be hard-deleted.
 */
export function shouldArchiveProduct(counts: {
  orderItems: number;
  reviews: number;
}): boolean {
  return counts.orderItems > 0 || counts.reviews > 0;
}

export function isArchivedProduct(product: {
  archivedAt?: string | Date | null;
} | null | undefined): boolean {
  return Boolean(product?.archivedAt);
}

/** Prisma where-fragment excluding archived products. MongoDB: an
 *  equality-to-null match also matches documents where the (additive,
 *  optional) field is absent, so pre-archive products stay visible. */
export const NOT_ARCHIVED_WHERE = { archivedAt: null } as const;

// ---------------------------------------------------------------------
// Rate limits (DB-backed fixed windows; see lib/rate-limit-server.ts)
// ---------------------------------------------------------------------

export const RATE_LIMITS = {
  /** Orders per phone per day. */
  orderPerPhone: { limit: 5, windowMs: 24 * 60 * 60 * 1000 },
  /** Orders per IP per hour. */
  orderPerIp: { limit: 10, windowMs: 60 * 60 * 1000 },
  /** Coupon-code guesses per IP per 10 minutes. */
  couponValidatePerIp: { limit: 20, windowMs: 10 * 60 * 1000 },
  /** Tracking lookups per IP per hour. */
  trackingPerIp: { limit: 30, windowMs: 60 * 60 * 1000 },
  /** Tracking lookups per phone per hour. */
  trackingPerPhone: { limit: 20, windowMs: 60 * 60 * 1000 },
} as const;

export type RateLimitScope = keyof typeof RATE_LIMITS;

/** Start of the fixed window containing `now` for `windowMs`. */
export function rateLimitWindowStart(now: Date, windowMs: number): Date {
  return new Date(Math.floor(now.getTime() / windowMs) * windowMs);
}

/** Pure decision: may one more hit be counted in this window? */
export function rateLimitAllows(count: number, limit: number): boolean {
  return Number.isInteger(count) && count >= 0 && count < limit;
}

// ---------------------------------------------------------------------
// Stale pending orders (lazy auto-release sweep)
// ---------------------------------------------------------------------

export const PENDING_AUTO_RELEASE_HOURS = 48;
export const PENDING_ORDER_STATUSES = [
  "pending_confirmation",
  "pending_payment",
] as const;

export function isStalePendingOrder(
  order: { status?: string | null; createdAt: Date | string },
  now: Date = new Date(),
  hours: number = PENDING_AUTO_RELEASE_HOURS
): boolean {
  if (
    !order.status ||
    !(PENDING_ORDER_STATUSES as readonly string[]).includes(order.status)
  ) {
    return false;
  }
  const created = new Date(order.createdAt).getTime();
  if (Number.isNaN(created)) return false;
  return now.getTime() - created > hours * 60 * 60 * 1000;
}

// ---------------------------------------------------------------------
// Variant diff (product edit must preserve variant IDs)
// ---------------------------------------------------------------------

export interface VariantIdentity {
  color: string;
  sizeId: string;
}

export interface VariantDiffPlan {
  /** Existing variant id → index into the submitted list to update it with. */
  updates: Array<{ id: string; submittedIndex: number }>;
  /** Indexes into the submitted list that are genuinely new. */
  creates: number[];
  /** Existing variant ids no longer submitted (to delete). */
  deleteIds: string[];
}

/**
 * Diff existing variants against the submitted set by (color, sizeId)
 * identity. Matching variants keep their ID (order items, stock alerts
 * and reservations reference variantId — delete-all-recreate broke
 * those links on every edit). Duplicate submitted identities: the
 * first wins the update, later duplicates are ignored entirely
 * (neither created nor updated) so the unique (product,color,size)
 * constraint can never be violated by a duplicated form row.
 */
export function planVariantDiff(
  existing: Array<VariantIdentity & { id: string }>,
  submitted: VariantIdentity[]
): VariantDiffPlan {
  const existingByKey = new Map<string, string>();
  for (const variant of existing) {
    existingByKey.set(`${variant.color}\u0000${variant.sizeId}`, variant.id);
  }
  const updates: VariantDiffPlan["updates"] = [];
  const creates: number[] = [];
  const keptIds = new Set<string>();
  const seenKeys = new Set<string>();

  submitted.forEach((variant, index) => {
    const key = `${variant.color}\u0000${variant.sizeId}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    const existingId = existingByKey.get(key);
    if (existingId) {
      updates.push({ id: existingId, submittedIndex: index });
      keptIds.add(existingId);
    } else {
      creates.push(index);
    }
  });

  const deleteIds = existing
    .filter((variant) => !keptIds.has(variant.id))
    .map((variant) => variant.id);
  return { updates, creates, deleteIds };
}

// ---------------------------------------------------------------------
// CSV formula injection
// ---------------------------------------------------------------------

/**
 * Escape a string cell that a spreadsheet would execute as a formula
 * (leading =, +, -, @ — optionally after whitespace, which Excel
 * trims). Prefixing with a single quote forces text interpretation.
 * Numbers are NOT passed here (a real -5 stays -5); callers apply this
 * to string cells only.
 */
export function escapeCsvFormula(text: string): string {
  return /^\s*[=+\-@]/.test(text) ? `'${text}` : text;
}
