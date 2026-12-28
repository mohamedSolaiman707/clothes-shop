// Server reads for honest storefront claims + store identity.
// Perf phase 1: ALL small StoreSetting values the storefront needs
// (theme, exchange days, gift fee, free-shipping threshold, AI gate)
// are read in ONE findMany and cached 60s under one tag, instead of
// a separate findUnique per getter per request (layout alone ran
// 4-5 of them across the Atlantic). Admin writes call
// revalidateStoreSettings() so edits show immediately; the 60s TTL
// is only the safety net. Failures degrade to defaults, never to a
// claim the store has not configured. Server-only.

import { cache } from "react";

import { FREE_SHIPPING_THRESHOLD_KEY } from "@/lib/governorates";
import {
  AI_MODEL_PANEL_KEY,
  EXCHANGE_DAYS_KEY,
  parseAiModelPanelEnabled,
  parseExchangeDays,
  shippingCoverage,
  type ShippingCoverage,
} from "@/lib/hardening";
import {
  GIFT_WRAP_ENABLED_KEY,
  GIFT_WRAP_FEE_KEY,
  GIFT_WRAP_FREE_ABOVE_KEY,
  STORE_THEME_KEY,
  parseGiftWrapEnabled,
  parseGiftWrapFee,
  parseGiftWrapFreeAbove,
  parseStoreTheme,
  type GiftWrapSettings,
  type StoreTheme,
} from "@/lib/kids-theme";
import { getShippingConfigServer } from "@/lib/shipping-server";
import { BOSTA_ENABLED_KEY, parseBostaEnabled } from "@/lib/bosta";

export {
  STORE_SETTINGS_CACHE_TAG,
  getStoreSettingsMapServer,
  revalidateStoreSettings,
} from "@/lib/store-settings-map";
import { getStoreSettingsMapServer } from "@/lib/store-settings-map";

export const getExchangeDaysServer = cache(
  async function getExchangeDaysServer(): Promise<number> {
    const map = await getStoreSettingsMapServer();
    return parseExchangeDays(map[EXCHANGE_DAYS_KEY]);
  }
);

export const getShippingCoverageServer = cache(
  async function getShippingCoverageServer(): Promise<ShippingCoverage> {
    try {
      const config = await getShippingConfigServer();
      return shippingCoverage(config.rates);
    } catch {
      return shippingCoverage([]);
    }
  }
);

/**
 * Paid FASHN AI panel gate. Any read failure = OFF: paid generation
 * must never become available by accident.
 */
export async function getAiModelPanelEnabledServer(): Promise<boolean> {
  const map = await getStoreSettingsMapServer();
  return parseAiModelPanelEnabled(map[AI_MODEL_PANEL_KEY]);
}

/**
 * Store identity. ZOMA is the default and only storefront: an absent
 * setting, a legacy "street" value, or any read failure all resolve
 * to "zoma"; only an explicit "kids" fallback changes it.
 */
export const getStoreThemeServer = cache(
  async function getStoreThemeServer(): Promise<StoreTheme> {
    const map = await getStoreSettingsMapServer();
    return parseStoreTheme(map[STORE_THEME_KEY]);
  }
);

/** Gift wrap fee in EGP (default 0). Server-read at checkout. */
export const getGiftWrapFeeServer = cache(
  async function getGiftWrapFeeServer(): Promise<number> {
    const map = await getStoreSettingsMapServer();
    return parseGiftWrapFee(map[GIFT_WRAP_FEE_KEY]);
  }
);

/**
 * Full gift-wrap control: visibility (default HIDDEN until the admin
 * enables it), per-order fee, and optional free-above threshold.
 * Any read failure degrades to hidden — never offer wrap by accident.
 */
export const getGiftWrapSettingsServer = cache(
  async function getGiftWrapSettingsServer(): Promise<GiftWrapSettings> {
    const map = await getStoreSettingsMapServer();
    return {
      enabled: parseGiftWrapEnabled(map[GIFT_WRAP_ENABLED_KEY]),
      fee: parseGiftWrapFee(map[GIFT_WRAP_FEE_KEY]),
      freeAbove: parseGiftWrapFreeAbove(map[GIFT_WRAP_FREE_ABOVE_KEY]),
    };
  }
);

/**
 * Bosta customer phase: is the Bosta integration enabled in admin?
 * Gates EVERY customer-facing Bosta mention (trust line, tracking
 * number/status, courier note) — default OFF, any read failure =
 * no Bosta promise the brand has not switched on.
 */
export const getBostaEnabledServer = cache(
  async function getBostaEnabledServer(): Promise<boolean> {
    const map = await getStoreSettingsMapServer();
    return parseBostaEnabled(map[BOSTA_ENABLED_KEY]);
  }
);

/** Free-shipping threshold in EGP (default 0 = no free shipping). */
export const getFreeShippingThresholdSettingServer = cache(
  async function getFreeShippingThresholdSettingServer(): Promise<number> {
    const map = await getStoreSettingsMapServer();
    const parsed = Number(map[FREE_SHIPPING_THRESHOLD_KEY]);
    return Number.isNaN(parsed) || parsed < 0 ? 0 : parsed;
  }
);
