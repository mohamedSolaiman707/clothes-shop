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
    // Same floored rule as lib/variants discountPercentFor (inlined
    // so this module stays dependency-free for its test loader).
    if (
      Number.isFinite(price) &&
      price > 0 &&
      Number.isFinite(finalPrice) &&
      finalPrice > 0 &&
      finalPrice < price
    ) {
      percent = Math.floor(((price - finalPrice) / price) * 100);
    } else if (Number.isFinite(Number(product.discount))) {
      // Stored percent only when no real price pair exists; floored
      // the same way so a claim never rounds UP past reality.
      percent = Math.floor(Number(product.discount));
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

/** Prisma where-fragment excluding archived products.
 *  CATALOG-FIX (urgent): through Prisma's MongoDB connector an
 *  equality-to-null filter does NOT match documents where the field
 *  is UNSET — and every product created before the additive optional
 *  `archivedAt` field has no such field at all, so `{ archivedAt:
 *  null }` hid the whole pre-existing catalog live. The correct
 *  exclusion is "explicitly null OR field absent" via the MongoDB
 *  `isSet` filter (Prisma >= 5.8). Use this fragment everywhere a
 *  storefront/admin query excludes archived products: alone as
 *  `where: NOT_ARCHIVED_WHERE`, combined via
 *  `AND: [NOT_ARCHIVED_WHERE]` (never clobbers an existing OR), and
 *  as a relation filter `product: NOT_ARCHIVED_WHERE`. Never write
 *  `archivedAt: null` in a where again. (The restore WRITE
 *  `data: { archivedAt: null }` is unrelated and correct.) */
export const NOT_ARCHIVED_WHERE = {
  OR: [{ archivedAt: null }, { archivedAt: { isSet: false } }],
} as const;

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
  /** WhatsApp tracking-verification requests: strict, no status disclosure. */
  trackingPhoneOnlyPerIp: { limit: 10, windowMs: 60 * 60 * 1000 },
  trackingPhoneOnlyPerPhone: { limit: 5, windowMs: 60 * 60 * 1000 },
  // ZOMA scale: public read APIs. Generous for real shoppers (live
  // search debounces at 300ms; responses are CDN-cached, so most
  // traffic never reaches the function) but a scraper hammering
  // search/filter endpoints gets cut off instead of draining the DB.
  /** Live-search requests per IP per minute. */
  searchPerIp: { limit: 120, windowMs: 60 * 1000 },
  /** Public product-list requests per IP per minute. */
  catalogApiPerIp: { limit: 120, windowMs: 60 * 1000 },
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

// ---------------------------------------------------------------------
// Group B (UX/frontend honesty): sold-out partitioning, homepage rail
// dedupe, AI-panel gate, real empty-search suggestions.
// ---------------------------------------------------------------------

/** StoreSetting key gating the PAID FASHN AI panel. Default OFF: the
 *  panel (and generation) stay hidden/blocked until the admin turns
 *  it on knowingly in settings — paid credits are never one stray
 *  click away. */
export const AI_MODEL_PANEL_KEY = "ai_model_panel_enabled";

/** Only an explicit stored "true"/"1" enables the paid panel. */
export function parseAiModelPanelEnabled(value: unknown): boolean {
  return value === true || value === "true" || value === "1";
}

export interface StockLikeProduct {
  id: string;
  variants?: { stock?: number | null }[] | null;
}

/** Sold out everywhere (legacy no-variant products count as available,
 *  matching lib/smart-search isSoldOut). */
export function isSoldOutEverywhere(product: StockLikeProduct): boolean {
  const variants = product.variants ?? [];
  return variants.length > 0 && variants.every((v) => (v.stock ?? 0) <= 0);
}

/**
 * Stable partition: in-stock products first (original order kept),
 * sold-out last. Used by shop default sort, best-sellers and homepage
 * rails so a sold-out piece never leads a list a shopper can buy from.
 */
export function partitionSoldOutLast<T extends StockLikeProduct>(
  products: T[]
): T[] {
  return [
    ...products.filter((p) => !isSoldOutEverywhere(p)),
    ...products.filter((p) => isSoldOutEverywhere(p)),
  ];
}

/**
 * Homepage repeat-rail rule: a rail that repeats products already
 * shown above it only earns its place when it still brings at least
 * 4 DISTINCT new products AND is not mostly overlap (>50% repeats).
 * Small catalogs therefore show each product once instead of the
 * same grid three times under different headings.
 */
export function shouldShowRepeatRail(
  candidateIds: string[],
  alreadyShownIds: Iterable<string>
): boolean {
  const shown = new Set(alreadyShownIds);
  const distinct = Array.from(new Set(candidateIds));
  if (distinct.length === 0) return false;
  const fresh = distinct.filter((id) => !shown.has(id));
  if (fresh.length < 4) return false;
  const overlap = distinct.length - fresh.length;
  return overlap <= distinct.length / 2;
}

/** The fresh (not-yet-shown) products of a rail, order preserved. */
export function freshRailProducts<T extends { id: string }>(
  candidate: T[],
  alreadyShownIds: Iterable<string>
): T[] {
  const shown = new Set(alreadyShownIds);
  const seen = new Set<string>();
  return candidate.filter((p) => {
    if (shown.has(p.id) || seen.has(p.id)) return false;
    seen.add(p.id);
    return true;
  });
}

/**
 * Empty-search suggestions: ONLY categories that really exist in the
 * catalog (never a hardcoded garment list the store may not sell),
 * ranked by how many in-stock products they hold. Empty catalog →
 * no suggestions, just the clear-search action.
 */
export function realCategorySuggestions(
  products: Array<
    StockLikeProduct & { category?: string | null }
  >,
  limit = 5
): string[] {
  const counts = new Map<string, { total: number; inStock: number }>();
  for (const product of products) {
    const category = (product.category ?? "").trim();
    if (!category) continue;
    const entry = counts.get(category) ?? { total: 0, inStock: 0 };
    entry.total += 1;
    if (!isSoldOutEverywhere(product)) entry.inStock += 1;
    counts.set(category, entry);
  }
  return Array.from(counts.entries())
    .sort(
      (a, b) =>
        b[1].inStock - a[1].inStock ||
        b[1].total - a[1].total ||
        a[0].localeCompare(b[0])
    )
    .slice(0, Math.max(0, limit))
    .map(([category]) => category);
}

// --- Group C: cancel exactly-once (pure decision) ---
export interface CancelRestorePlan {
  /** False when already cancelled: restore nothing, ever. */
  shouldCancel: boolean;
  restoreStock: boolean;
  restoreCoupon: boolean;
}

/**
 * Pure mirror of cancelOrderAtomic's decision (the DB claim itself is
 * the conditional updateMany in lib/order-release-server). Already
 * cancelled -> no-op. Otherwise restore stock/coupon only when their
 * flags say they were not restored yet.
 */
export function planCancelRestore(order: {
  status?: string | null;
  stockRestored?: boolean | null;
  couponId?: string | null;
  couponUsageRestored?: boolean | null;
}): CancelRestorePlan {
  if (order.status === "cancelled") {
    return { shouldCancel: false, restoreStock: false, restoreCoupon: false };
  }
  return {
    shouldCancel: true,
    restoreStock: !order.stockRestored,
    restoreCoupon: Boolean(order.couponId) && !order.couponUsageRestored,
  };
}
