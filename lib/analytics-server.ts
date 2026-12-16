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

import { db } from "./db";
import { NOT_ARCHIVED_WHERE } from "./hardening";
import {
  bucketByDay,
  chartDayKeys,
  computeMetrics,
  couponPerformance,
  periodStart,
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

export async function getDashboardData(period: AnalyticsPeriod) {
  const now = new Date();
  const start = periodStart(period, now);

  const rows = await db.order.findMany({
    where: start ? { createdAt: { gte: start } } : undefined,
    select: {
      status: true,
      isPaid: true,
      total: true,
      governorate: true,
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
    couponCode: row.couponCode,
    discountAmount: row.discountAmount,
    createdAt: row.createdAt,
    items: row.orderItems,
  }));

  return {
    period,
    metrics: computeMetrics(orders),
    chart: bucketByDay(orders, chartDayKeys(period, now)),
    chartCappedTo30: period === "all",
    topProducts: topProducts(orders),
    topGovernorates: topGovernorates(orders),
    coupons: couponPerformance(orders),
  };
}

export type AdminAlerts = {
  pendingOld: { count: number; orders: { id: string; orderNumber: string; customerName: string; total: number; createdAt: Date }[] };
  shippedOld: { count: number; orders: { id: string; orderNumber: string; customerName: string; total: number; since: Date }[] };
  lowStock: {
    count: number;
    variants: { id: string; productId: string; productTitle: string; color: string; sizeName: string; stock: number }[];
  };
  featuredOutOfStock: { count: number; products: { id: string; title: string }[] };
  totalCount: number;
};

export async function getAdminAlerts(): Promise<AdminAlerts> {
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
    pendingOld: { count: pendingCount, orders: pendingRows },
    shippedOld: {
      count: shippedOldAll.length,
      orders: shippedOldAll.slice(0, 20).map((o: (typeof shippedOldAll)[number]) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        customerName: o.customerName,
        total: o.total,
        since: o.since,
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

/** Sidebar badge count only — same rules as getAdminAlerts, counts only. */
export async function getAdminAlertCount(): Promise<number> {
  const alerts = await getAdminAlerts();
  return alerts.totalCount;
}

export { fulfillmentStatus };
