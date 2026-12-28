// Admin analytics phase: PURE metric math for the owner dashboard —
// no DB, no fabricated numbers. Every figure derives from real order
// rows selected server-side (lib/analytics-server.ts); this file only
// defines WHAT counts, so the dashboard, the report and the unit
// checks can never disagree.
//
// Definitions (also documented in PHASE_ADMIN_ANALYTICS_REPORT.md):
// - Fulfillment status is the DISPLAY status (fulfillmentStatus()):
//   legacy paid -> preparing, pending_payment -> pending_confirmation.
// - "Gross ordered" (إجمالي قيمة الطلبات): sum of order.total for
//   orders NOT cancelled/returned. Shipping included, coupon discount
//   already subtracted (total is the stored charged amount).
// - "Collected" (المحصّل فعليًا): sum of order.total where the money
//   is collected (isPaid, or legacy status="paid"), excluding
//   cancelled/returned. COD orders count only once the owner marks
//   collection — never assumed.
// - AOV (متوسط قيمة الطلب): grossOrdered / non-cancelled order count.
// - Confirmation rate (نسبة التأكيد): orders that left
//   pending_confirmation into preparing/shipped/delivered/returned,
//   divided by ALL orders in the period (cancelled stays in the
//   denominator — a cancelled-before-confirmation order is a failed
//   confirmation, honestly).
// - Delivery rate (نسبة الاستلام): delivered /
//   (shipped + delivered + returned) — of orders that actually went
//   out, how many were received.
// - Cancel/return rate: (cancelled + returned) / all orders.
// Rates with a zero denominator are null (shown as «—»), never 0%.

import { fulfillmentStatus, isOrderPaid } from "./order-status";
import { escapeCsvFormula } from "./hardening";

export type AnalyticsPeriod = "today" | "7d" | "30d" | "all";

export const ANALYTICS_PERIODS: { key: AnalyticsPeriod; label: string }[] = [
  { key: "today", label: "اليوم" },
  { key: "7d", label: "آخر 7 أيام" },
  { key: "30d", label: "آخر 30 يوم" },
  { key: "all", label: "الكل" },
];

export function parsePeriod(value: unknown): AnalyticsPeriod {
  return value === "today" || value === "7d" || value === "30d"
    ? value
    : "30d";
}

const CAIRO = "Africa/Cairo";
const cairoParts = new Intl.DateTimeFormat("en-CA", {
  timeZone: CAIRO,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Calendar day (YYYY-MM-DD) of an instant in Cairo time. */
export function cairoDateKey(date: Date): string {
  return cairoParts.format(date);
}

/**
 * Start instant of a Cairo calendar day. Cairo is UTC+2 (UTC+3 in
 * summer); instead of hard-coding, probe: take UTC midnight of the
 * key, read its Cairo key, and shift by whole hours until they match.
 */
export function cairoDayStart(dateKey: string): Date {
  const [y, m, d] = dateKey.split("-").map(Number);
  let t = Date.UTC(y, m - 1, d);
  for (let i = 0; i < 4; i++) {
    const key = cairoDateKey(new Date(t));
    if (key === dateKey) {
      // Walk back to the first hour still on this Cairo day.
      while (cairoDateKey(new Date(t - 3600_000)) === dateKey) t -= 3600_000;
      return new Date(t);
    }
    t += key < dateKey ? 3600_000 : -3600_000;
  }
  return new Date(t);
}

function shiftDateKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return t.toISOString().slice(0, 10);
}

/** Inclusive start instant for a period; null = all time. */
export function periodStart(period: AnalyticsPeriod, now: Date): Date | null {
  if (period === "all") return null;
  const todayKey = cairoDateKey(now);
  if (period === "today") return cairoDayStart(todayKey);
  const days = period === "7d" ? 6 : 29; // today + previous N-1 days
  return cairoDayStart(shiftDateKey(todayKey, -days));
}

/**
 * Previous equivalent period [start, end) for comparison deltas:
 * today vs yesterday, last 7d vs the 7 before, last 30d vs the 30
 * before. "all" has no equivalent — null, delta hidden honestly.
 */
export function previousPeriodRange(
  period: AnalyticsPeriod,
  now: Date
): { start: Date; end: Date } | null {
  if (period === "all") return null;
  const end = periodStart(period, now)!;
  const days = period === "today" ? 1 : period === "7d" ? 7 : 30;
  const startKey = shiftDateKey(cairoDateKey(end), -days);
  return { start: cairoDayStart(startKey), end };
}

export type MetricDelta = {
  /** Relative % change, or percentage-point change for rates. */
  change: number;
  direction: "up" | "down" | "flat";
  /** Previous was zero/null and current is positive — «جديد». */
  isNew: boolean;
};

/**
 * Honest delta: zero/null previous never yields Infinity/NaN or a
 * fake %. Both zero/null = flat 0. Previous 0, current > 0 = isNew.
 */
export function metricDelta(
  current: number | null,
  previous: number | null,
  kind: "relative" | "points" = "relative"
): MetricDelta | null {
  if (current === null && previous === null) return null;
  const cur = current ?? 0;
  const prev = previous ?? 0;
  if (prev === 0) {
    if (cur === 0) return { change: 0, direction: "flat", isNew: false };
    return { change: 0, direction: cur > 0 ? "up" : "down", isNew: true };
  }
  const change =
    kind === "points" ? (cur - prev) * 100 : ((cur - prev) / Math.abs(prev)) * 100;
  return {
    change,
    direction: change > 0.05 ? "up" : change < -0.05 ? "down" : "flat",
    isNew: false,
  };
}

/**
 * COD money still outside (دفع عند الاستلام لسه ما اتحصلش): orders
 * whose collection is not recorded and that are not cancelled/
 * returned. Delivered-but-unpaid counts — that money is owed.
 * Current-state figure, deliberately NOT period-bound.
 */
export function codOutstanding(
  orders: Pick<AnalyticsOrder, "status" | "isPaid" | "total">[]
): { total: number; count: number } {
  let total = 0;
  let count = 0;
  for (const order of orders) {
    const status = fulfillmentStatus(order.status);
    if (status === "cancelled" || status === "returned") continue;
    if (isOrderPaid(order)) continue;
    total += order.total || 0;
    count++;
  }
  return { total, count };
}

/** Day keys for the chart: the period's days, capped at 30 (for "all"
 * the chart shows the last 30 days and says so). */
export function chartDayKeys(period: AnalyticsPeriod, now: Date): string[] {
  const todayKey = cairoDateKey(now);
  const count = period === "today" ? 1 : period === "7d" ? 7 : 30;
  return Array.from({ length: count }, (_, i) =>
    shiftDateKey(todayKey, i - (count - 1))
  );
}

export type AnalyticsOrder = {
  status: string | null;
  isPaid: boolean;
  total: number;
  governorate: string;
  couponId: string | null;
  couponCode: string | null;
  discountAmount: number;
  createdAt: Date;
  items: { productId: string; productName: string; quantity: number; unitPrice: number }[];
};

export type DashboardMetrics = {
  orderCount: number;
  grossOrdered: number;
  collected: number;
  aov: number | null;
  confirmationRate: number | null;
  deliveryRate: number | null;
  cancelReturnRate: number | null;
  statusCounts: Record<string, number>;
};

const CONFIRMED = new Set(["preparing", "shipped", "delivered", "returned"]);
const WENT_OUT = new Set(["shipped", "delivered", "returned"]);

export function computeMetrics(orders: AnalyticsOrder[]): DashboardMetrics {
  const statusCounts: Record<string, number> = {};
  let grossOrdered = 0;
  let collected = 0;
  let billable = 0;
  let confirmed = 0;
  let wentOut = 0;
  let delivered = 0;
  let cancelReturn = 0;

  for (const order of orders) {
    const status = fulfillmentStatus(order.status);
    statusCounts[status] = (statusCounts[status] ?? 0) + 1;
    if (CONFIRMED.has(status)) confirmed++;
    if (WENT_OUT.has(status)) wentOut++;
    if (status === "delivered") delivered++;
    if (status === "cancelled" || status === "returned") {
      cancelReturn++;
      continue; // never counts as sales, even if once marked paid
    }
    billable++;
    grossOrdered += order.total || 0;
    if (isOrderPaid(order)) collected += order.total || 0;
  }

  const total = orders.length;
  return {
    orderCount: total,
    grossOrdered,
    collected,
    aov: billable > 0 ? grossOrdered / billable : null,
    confirmationRate: total > 0 ? confirmed / total : null,
    deliveryRate: wentOut > 0 ? delivered / wentOut : null,
    cancelReturnRate: total > 0 ? cancelReturn / total : null,
    statusCounts,
  };
}

export type DayBucket = { dateKey: string; orders: number; gross: number };

export function bucketByDay(
  orders: AnalyticsOrder[],
  dayKeys: string[]
): DayBucket[] {
  const map = new Map(dayKeys.map((k) => [k, { dateKey: k, orders: 0, gross: 0 }]));
  for (const order of orders) {
    const bucket = map.get(cairoDateKey(order.createdAt));
    if (!bucket) continue;
    bucket.orders++;
    const status = fulfillmentStatus(order.status);
    if (status !== "cancelled" && status !== "returned") {
      bucket.gross += order.total || 0;
    }
  }
  return dayKeys.map((k) => map.get(k)!);
}

export type TopProduct = { productId: string; name: string; quantity: number; revenue: number };

export function topProducts(orders: AnalyticsOrder[], limit = 5): TopProduct[] {
  const map = new Map<string, TopProduct>();
  for (const order of orders) {
    const status = fulfillmentStatus(order.status);
    if (status === "cancelled" || status === "returned") continue;
    for (const item of order.items) {
      const row = map.get(item.productId) ?? {
        productId: item.productId,
        name: item.productName,
        quantity: 0,
        revenue: 0,
      };
      row.quantity += item.quantity || 1;
      row.revenue += (item.unitPrice || 0) * (item.quantity || 1);
      map.set(item.productId, row);
    }
  }
  return Array.from(map.values())
    .sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue)
    .slice(0, limit);
}

export function topGovernorates(orders: AnalyticsOrder[], limit = 5) {
  const map = new Map<string, { governorate: string; orders: number; gross: number }>();
  for (const order of orders) {
    const gov = order.governorate?.trim() || "غير محددة";
    const row = map.get(gov) ?? { governorate: gov, orders: 0, gross: 0 };
    row.orders++;
    const status = fulfillmentStatus(order.status);
    if (status !== "cancelled" && status !== "returned") row.gross += order.total || 0;
    map.set(gov, row);
  }
  return Array.from(map.values()).sort((a, b) => b.orders - a.orders).slice(0, limit);
}

/**
 * Coupon performance grouped by couponId (the coupon itself), NOT by
 * the code snapshot saved on each order — a coupon renamed after use
 * (NEW-YEAR-2027 -> MARYOMA, Mo 2026-12-28) must stay ONE row under
 * its CURRENT code, matching the coupons page which groups by id.
 * `currentCodes` maps couponId -> current code from the coupons
 * table; the order snapshot is only the fallback for a coupon that
 * was deleted (or legacy orders with a code but no id).
 * Revenue definition matches the coupons page: cancelled AND
 * returned orders excluded. The dashboard card is additionally
 * period-bound by design; the coupons page is all-time.
 */
export function couponPerformance(
  orders: AnalyticsOrder[],
  currentCodes?: Map<string, string>
) {
  const map = new Map<
    string,
    { code: string; uses: number; discountGiven: number; revenue: number }
  >();
  for (const order of orders) {
    if (!order.couponCode && !order.couponId) continue;
    const status = fulfillmentStatus(order.status);
    if (status === "cancelled" || status === "returned") continue;
    const key = order.couponId ?? `code:${order.couponCode}`;
    const code =
      (order.couponId ? currentCodes?.get(order.couponId) : undefined) ??
      order.couponCode ??
      "";
    const row = map.get(key) ?? {
      code,
      uses: 0,
      discountGiven: 0,
      revenue: 0,
    };
    row.code = code;
    row.uses++;
    row.discountGiven += order.discountAmount || 0;
    row.revenue += order.total || 0;
    map.set(key, row);
  }
  return Array.from(map.values()).sort((a, b) => b.uses - a.uses);
}

/** CSV cell escaping (RFC 4180): quote when needed, double quotes. */
export function csvCell(value: string | number | null | undefined): string {
  // Hardening: string cells starting with = + - @ are formula-injection
  // vectors in Excel/Sheets — prefix with ' to force text. Real numbers
  // (typeof number) pass through untouched, so -5 stays -5.
  const text =
    value === null || value === undefined
      ? ""
      : typeof value === "string"
        ? escapeCsvFormula(value)
        : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(rows: (string | number | null | undefined)[][]): string {
  // UTF-8 BOM so Excel opens Arabic correctly instead of mojibake.
  return "\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
