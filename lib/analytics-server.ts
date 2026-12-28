// Admin analytics phase: server-side data for the owner dashboard.
//
// Query approach (Prisma + MongoDB): Prisma groupBy/aggregate on
// MongoDB cannot bucket by Cairo calendar day or apply the display
// status mapping (legacy paid -> preparing), so the dashboard selects
// ONLY the fields the metrics need for orders inside the bounded
// period and aggregates in server memory via lib/analytics.ts.
// Nothing order-shaped is shipped to the browser — the page is a
// server component rendering finished numbers. "all" is the only
// unbounded period and still selects minimal fields; at the scale
// where that hurts, the fix is a daily rollup collection, not a
// bigger page payload. Alerts use indexed, capped queries (take: 20
// + a count), never full scans into the UI.

import { unstable_cache } from "next/cache";
import { db } from "./db";
import { ADMIN_CACHE_TAG } from "./revalidate-catalog";
import { NOT_ARCHIVED_WHERE } from "./hardening";
import {
  bucketByDay,
  chartDayKeys,
  codOutstanding,
  computeMetrics,
  couponPerformance,
  periodStart,
  previousPeriodRange,
  topGovernorates,
  topProducts,
  type AnalyticsOrder,
  type AnalyticsPeriod,
} from "./analytics";
import { fulfillmentStatus } from "./order-status";

export const PENDING_ALERT_HOURS = Number(
  process.env.ADMIN_PENDING_ALERT_HOURS ?? 24
);
export const SHIPPED_ALERT_DAYS = Number(
  process.env.ADMIN_SHIPPED_ALERT_DAYS ?? 5
);
export const LOW_STOCK_THRESHOLD = Number(
  process.env.ADMIN_LOW_STOCK_THRESHOLD ?? 3
);

async function getDashboardDataUncached(period: AnalyticsPeriod) {
  const now = new Date();
  const start = periodStart(period, now);

  const rows = await db.order.findMany({
    where: start ? { createdAt: { gte: start } } : undefined,
    select: {
      status: true,
      isPaid: true,
      total: true,
      governorate: true,
      couponId: true,
      couponCode: true,
      discountAmount: true,
      createdAt: true,
      orderItems: {
        select: {
          productId: true,
          productName: true,
          quantity: true,
          unitPrice: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const orders: AnalyticsOrder[] = rows.map((row: (typeof rows)[number]) => ({
    status: row.status,
    isPaid: row.isPaid,
    total: row.total,
    governorate: row.governorate,
    couponId: row.couponId,
    couponCode: row.couponCode,
    discountAmount: row.discountAmount,
    createdAt: row.createdAt,
    items: row.orderItems,
  }));

  // Dashboard-actions phase: previous equivalent period (same metric
  // definitions via computeMetrics) + COD money still outside.
  // Outstanding is a current-state figure across ALL open orders,
  // not period-bound — money owed does not expire with the chip.
  const prevRange = previousPeriodRange(period, now);
  const [prevRows, openRows] = await Promise.all([
    prevRange
      ? db.order.findMany({
          where: { createdAt: { gte: prevRange.start, lt: prevRange.end } },
          select: {
            status: true,
            isPaid: true,
            total: true,
            governorate: true,
            couponId: true,
            couponCode: true,
            discountAmount: true,
            createdAt: true,
          },
        })
      : Promise.resolve([]),
    db.order.findMany({
      where: {
        isPaid: false,
        status: { notIn: ["cancelled", "returned", "paid"] },
      },
      select: { status: true, isPaid: true, total: true },
    }),
  ]);
  const previousMetrics = prevRange
    ? computeMetrics(
        prevRows.map((row: (typeof prevRows)[number]) => ({
          ...row,
          items: [],
        }))
      )
    : null;

  return {
    period,
    metrics: computeMetrics(orders),
    previousMetrics,
    outstanding: codOutstanding(openRows),
    chart: bucketByDay(orders, chartDayKeys(period, now)),
    chartCappedTo30: period === "all",
    topProducts: topProducts(orders),
    topGovernorates: topGovernorates(orders),
    coupons: couponPerformance(orders, await currentCouponCodes(orders)),
  };
}

/** couponId -> current code, so a renamed coupon shows one name. */
async function currentCouponCodes(
  orders: AnalyticsOrder[]
): Promise<Map<string, string>> {
  const ids = Array.from(
    new Set(
      orders.map((o) => o.couponId).filter((id): id is string => Boolean(id))
    )
  );
  if (ids.length === 0) return new Map<string, string>();
  const coupons = await db.coupon.findMany({
    where: { id: { in: ids } },
    select: { id: true, code: true },
  });
  return new Map(coupons.map((c: { id: string; code: string }) => [c.id, c.code]));
}

// Admin-speed: 45s cache per period (tag-invalidated on mutations).
export const getDashboardData = unstable_cache(
  getDashboardDataUncached,
  ["admin-dashboard-data"],
  { revalidate: 45, tags: [ADMIN_CACHE_TAG] }
);

export type AdminAlerts = {
  pendingOld: { count: number; orders: { id: string; orderNumber: string; customerName: string; total: number; createdAt: string }[] };
  shippedOld: { count: number; orders: { id: string; orderNumber: string; customerName: string; total: number; since: string }[] };
  lowStock: {
    count: number;
    variants: { id: string; productId: string; productTitle: string; color: string; sizeName: string; stock: number }[];
  };
  featuredOutOfStock: { count: number; products: { id: string; title: string }[] };
  totalCount: number;
};

async function getAdminAlertsUncached(): Promise<AdminAlerts> {
  const now = Date.now();
  const pendingCutoff = new Date(now - PENDING_ALERT_HOURS * 3600_000);
  const shippedCutoff = new Date(now - SHIPPED_ALERT_DAYS * 24 * 3600_000);

  const [pendingRows, pendingCount, shippedRows, lowStockRows, lowStockCount, featured] =
    await Promise.all([
      db.order.findMany({
        where: {
          status: { in: ["pending_confirmation", "pending_payment"] },
          createdAt: { lt: pendingCutoff },
        },
        select: { id: true, orderNumber: true, customerName: true, total: true, createdAt: true },
        orderBy: { createdAt: "asc" },
        take: 20,
      }),
      db.order.count({
        where: {
          status: { in: ["pending_confirmation", "pending_payment"] },
          createdAt: { lt: pendingCutoff },
        },
      }),
      db.order.findMany({
        where: { status: "shipped" },
        select: {
          id: true,
          orderNumber: true,
          customerName: true,
          total: true,
          statusChangedAt: true,
          updatedAt: true,
        },
        orderBy: { updatedAt: "asc" },
        take: 100,
      }),
      db.productVariant.findMany({
        where: {
          stock: { lte: LOW_STOCK_THRESHOLD },
          product: NOT_ARCHIVED_WHERE,
        } as never,
        select: {
          id: true,
          productId: true,
          color: true,
          stock: true,
          product: { select: { title: true } },
          size: { select: { name: true } },
        },
        orderBy: { stock: "asc" },
        take: 20,
      }),
      db.productVariant.count({
        where: {
          stock: { lte: LOW_STOCK_THRESHOLD },
          product: NOT_ARCHIVED_WHERE,
        } as never,
      }),
      db.product.findMany({
        where: { featured: true, AND: [NOT_ARCHIVED_WHERE] } as never,
        select: {
          id: true,
          title: true,
          variants: { select: { stock: true } },
        },
      }),
    ]);

  // Shipped-age uses statusChangedAt (set on every admin status
  // change); legacy rows without it fall back to updatedAt.
  const shippedOldAll = shippedRows
    .map((row: (typeof shippedRows)[number]) => ({ ...row, since: row.statusChangedAt ?? row.updatedAt }))
    .filter((row: { since: Date }) => row.since < shippedCutoff);

  // Featured but nothing buyable: has variants and every one is 0.
  // Legacy products without variants have no stock figure and are
  // never flagged (same honesty rule as the stock guard).
  const featuredOut = featured.filter(
    (p: (typeof featured)[number]) =>
      p.variants.length > 0 &&
      p.variants.every((v: { stock: number }) => v.stock <= 0)
  );

  const alerts: AdminAlerts = {
    pendingOld: {
      count: pendingCount,
      orders: pendingRows.map((o: (typeof pendingRows)[number]) => ({
        ...o,
        createdAt: o.createdAt.toISOString(),
      })),
    },
    shippedOld: {
      count: shippedOldAll.length,
      orders: shippedOldAll.slice(0, 20).map((o: (typeof shippedOldAll)[number]) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        customerName: o.customerName,
        total: o.total,
        since: o.since.toISOString(),
      })),
    },
    lowStock: {
      count: lowStockCount,
      variants: lowStockRows.map((v: (typeof lowStockRows)[number]) => ({
        id: v.id,
        productId: v.productId,
        productTitle: v.product.title,
        color: v.color,
        sizeName: v.size.name,
        stock: v.stock,
      })),
    },
    featuredOutOfStock: {
      count: featuredOut.length,
      products: featuredOut.slice(0, 20).map((p: (typeof featuredOut)[number]) => ({ id: p.id, title: p.title })),
    },
    totalCount: 0,
  };
  alerts.totalCount =
    alerts.pendingOld.count +
    alerts.shippedOld.count +
    alerts.lowStock.count +
    alerts.featuredOutOfStock.count;
  return alerts;
}

// Admin-speed: 30s cache (tag-invalidated on mutations). Dates are
// ISO strings so the cached payload serializes losslessly.
export const getAdminAlerts = unstable_cache(
  getAdminAlertsUncached,
  ["admin-alerts"],
  { revalidate: 30, tags: [ADMIN_CACHE_TAG] }
);

/** Sidebar badge count only — same rules as getAdminAlerts, counts only. */
export async function getAdminAlertCount(): Promise<number> {
  const alerts = await getAdminAlerts();
  return alerts.totalCount;
}

export { fulfillmentStatus };
