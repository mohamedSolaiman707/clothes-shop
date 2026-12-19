import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { ADMIN_CACHE_TAG } from "@/lib/revalidate-catalog";
import { NOT_ARCHIVED_WHERE } from "@/lib/hardening";
import {
  forecastProduct,
  isUrgent,
  parseForecastSettings,
  sortForecasts,
  type ForecastSettings,
  type ProductForecast,
  type SaleLine,
} from "@/lib/inventory-forecast";
import { generateCopy, needsCopy, type GeneratedCopy } from "@/lib/auto-copy";

// Smart-admin phase: server reads for «المخزون الذكي» + auto copy.
// Sales = confirmed orders only (preparing/shipped/delivered, plus
// legacy status-less rows like best-selling); cancelled/returned/
// pending never count as velocity.

const SETTINGS_KEY = "inventory_forecast_settings";
const DAY = 24 * 60 * 60 * 1000;

export async function getForecastSettingsServer(): Promise<ForecastSettings> {
  try {
    const row = await db.storeSetting.findUnique({ where: { key: SETTINGS_KEY } });
    return parseForecastSettings(row?.value);
  } catch {
    return parseForecastSettings(null);
  }
}

export async function saveForecastSettingsServer(
  settings: ForecastSettings
): Promise<void> {
  const value = JSON.stringify(settings);
  await db.storeSetting.upsert({
    where: { key: SETTINGS_KEY },
    create: { key: SETTINGS_KEY, value },
    update: { value },
  });
}

export interface MissingCopyRow {
  id: string;
  title: string;
  category: string;
  image: string | null;
  generated: GeneratedCopy;
}

export interface SmartAdminData {
  settings: ForecastSettings;
  forecasts: ProductForecast[];
  urgentCount: number;
  missingCopy: MissingCopyRow[];
}

async function getSmartAdminDataUncached(): Promise<SmartAdminData> {
  const since = new Date(Date.now() - 30 * DAY);
  const [settings, products, items] = await Promise.all([
    getForecastSettingsServer(),
    db.product.findMany({
      // Hardening: archived products need no forecast/reorder/copy.
      where: NOT_ARCHIVED_WHERE as never,
      // Admin-speed: only fields forecast/copy actually read.
      select: {
        id: true, title: true, category: true, imageURLs: true,
        colors: true, price: true, finalPrice: true, discount: true,
        fitType: true, fabricStretch: true, fitDeviation: true,
        description: true, seoTitle: true, seoDescription: true,
        variants: {
          select: {
            id: true, color: true, stock: true,
            size: { select: { name: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    db.orderItem.findMany({
      where: {
        createdAt: { gte: since },
        order: {
          OR: [
            { status: { in: ["preparing", "shipped", "delivered"] } },
            // Legacy orders may have NO status field at all (pre-
            // Phase-1 rows): equality-null alone misses them.
            { status: null },
            { status: { isSet: false } },
          ],
        },
      },
      select: {
        productId: true,
        variantId: true,
        size: true,
        color: true,
        quantity: true,
        createdAt: true,
      },
    }),
  ]);

  const salesByProduct = new Map<string, SaleLine[]>();
  const now = Date.now();
  for (const item of items) {
    const line: SaleLine = {
      productId: item.productId,
      variantId: item.variantId,
      size: item.size,
      color: item.color,
      quantity: item.quantity ?? 1,
      daysAgo: Math.floor((now - item.createdAt.getTime()) / DAY),
    };
    const arr = salesByProduct.get(item.productId) ?? [];
    arr.push(line);
    salesByProduct.set(item.productId, arr);
  }

  const forecasts = sortForecasts(
    products.map((p: any) =>
      forecastProduct({
        productId: p.id,
        title: p.title,
        variants: p.variants.map((v: any) => ({
          variantId: v.id,
          size: v.size?.name ?? "—",
          color: v.color,
          stock: v.stock,
        })),
        sales: salesByProduct.get(p.id) ?? [],
        settings,
      })
    )
  );

  const missingCopy: MissingCopyRow[] = products
    .filter((p: any) => needsCopy(p))
    .map((p: any) => ({
      id: p.id,
      title: p.title,
      category: p.category,
      image: p.imageURLs?.[0] ?? null,
      generated: generateCopy({
        id: p.id,
        title: p.title,
        category: p.category,
        colors: p.colors,
        sizes: Array.from(new Set<string>(p.variants.map((v: any) => v.size?.name ?? "").filter(Boolean))),
        price: p.price,
        finalPrice: p.finalPrice,
        discount: p.discount,
        fitType: p.fitType,
        fabricStretch: p.fabricStretch,
        fitDeviation: p.fitDeviation,
        existingDescription: p.description,
      }),
    }));

  return {
    settings,
    forecasts,
    urgentCount: forecasts.filter(isUrgent).length,
    missingCopy,
  };
}

// Admin-speed: 45s cache (tag-invalidated on catalog/order/settings
// mutations) — sidebar badge + dashboard cards + smart page share it.
export const getSmartAdminDataServer = unstable_cache(
  getSmartAdminDataUncached,
  ["admin-smart-data"],
  { revalidate: 45, tags: [ADMIN_CACHE_TAG] }
);
