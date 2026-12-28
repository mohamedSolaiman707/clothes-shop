// Perf phase 1: aggregated StoreSetting read (one findMany, cached
// 60s, one tag) shared by storefront getters and shipping config.
// Separate module so shipping-server can use it without a cycle.
import { cache } from "react";
import { revalidateTag, unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { FREE_SHIPPING_THRESHOLD_KEY } from "@/lib/governorates";
import { AI_MODEL_PANEL_KEY, EXCHANGE_DAYS_KEY } from "@/lib/hardening";
import { BOSTA_ENABLED_KEY, BOSTA_PICKUP_KEY } from "@/lib/bosta";
import {
  GIFT_WRAP_ENABLED_KEY,
  GIFT_WRAP_FEE_KEY,
  GIFT_WRAP_FREE_ABOVE_KEY,
  STORE_THEME_KEY,
} from "@/lib/kids-theme";

export const STORE_SETTINGS_CACHE_TAG = "store-settings";

const SETTING_KEYS = [
  STORE_THEME_KEY,
  EXCHANGE_DAYS_KEY,
  GIFT_WRAP_FEE_KEY,
  GIFT_WRAP_ENABLED_KEY,
  GIFT_WRAP_FREE_ABOVE_KEY,
  FREE_SHIPPING_THRESHOLD_KEY,
  AI_MODEL_PANEL_KEY,
  BOSTA_ENABLED_KEY,
  BOSTA_PICKUP_KEY,
];

async function getStoreSettingsMapUncached(): Promise<Record<string, string>> {
  const rows = await db.storeSetting.findMany({
    where: { key: { in: SETTING_KEYS } },
    select: { key: true, value: true },
  });
  const map: Record<string, string> = {};
  for (const row of rows) map[row.key] = row.value;
  return map;
}

const getStoreSettingsMapCached = unstable_cache(
  getStoreSettingsMapUncached,
  ["store-settings-map"],
  { revalidate: 60, tags: [STORE_SETTINGS_CACHE_TAG] }
);

/** One aggregated, cached read for every storefront setting. */
export const getStoreSettingsMapServer = cache(
  async function getStoreSettingsMapServer(): Promise<Record<string, string>> {
    try {
      return await getStoreSettingsMapCached();
    } catch {
      return {};
    }
  }
);

/** Admin writes call this so a settings edit is live immediately. */
export function revalidateStoreSettings(): void {
  try {
    revalidateTag(STORE_SETTINGS_CACHE_TAG);
  } catch {
    // Outside a request context: the 60s TTL still bounds staleness.
  }
}

