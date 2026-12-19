// Hardening phase: server reads for honest storefront claims — the
// exchange window (StoreSetting "exchange_days", default 14, editable
// from the admin shipping/settings screen via PUT /api/shipping) and
// the real shipping coverage (enabled + priced governorates only).
// Failures degrade to the default / generic label, never to a claim
// the store has not configured. Server-only.

import { cache } from "react";

import { db } from "@/lib/db";
import {
  EXCHANGE_DAYS_KEY,
  parseExchangeDays,
  shippingCoverage,
  type ShippingCoverage,
} from "@/lib/hardening";
import { getShippingConfigServer } from "@/lib/shipping-server";

// Fast-nav phase: per-request cache() — layout + page in one render
// share one read; the next request still reads fresh settings.
export const getExchangeDaysServer = cache(
  async function getExchangeDaysServer(): Promise<number> {
    try {
      const setting = await db.storeSetting.findUnique({
        where: { key: EXCHANGE_DAYS_KEY },
      });
      return parseExchangeDays(setting?.value);
    } catch {
      return parseExchangeDays(undefined);
    }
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

import {
  AI_MODEL_PANEL_KEY,
  parseAiModelPanelEnabled,
} from "@/lib/hardening";

/**
 * Paid FASHN AI panel gate (StoreSetting "ai_model_panel_enabled",
 * default OFF). Any read failure = OFF: paid generation must never
 * become available by accident.
 */
export async function getAiModelPanelEnabledServer(): Promise<boolean> {
  try {
    const setting = await db.storeSetting.findUnique({
      where: { key: AI_MODEL_PANEL_KEY },
    });
    return parseAiModelPanelEnabled(setting?.value);
  } catch {
    return false;
  }
}

import {
  GIFT_WRAP_FEE_KEY,
  STORE_THEME_KEY,
  parseGiftWrapFee,
  parseStoreTheme,
  type StoreTheme,
} from "@/lib/kids-theme";

/**
 * Store identity (StoreSetting "store_theme"). ZOMA is the default
 * and only storefront: an absent setting, a legacy "street" value,
 * or any read failure all resolve to "zoma"; only an explicit
 * "kids" (advanced fallback) changes it.
 */
export const getStoreThemeServer = cache(
  async function getStoreThemeServer(): Promise<StoreTheme> {
    try {
      const setting = await db.storeSetting.findUnique({
        where: { key: STORE_THEME_KEY },
      });
      return parseStoreTheme(setting?.value);
    } catch {
      return "zoma";
    }
  }
);

/**
 * Gift wrap fee in EGP (StoreSetting "gift_wrap_fee", default 0 =
 * free wrap). Read server-side at checkout — the browser never
 * supplies the fee.
 */
export const getGiftWrapFeeServer = cache(
  async function getGiftWrapFeeServer(): Promise<number> {
    try {
      const setting = await db.storeSetting.findUnique({
        where: { key: GIFT_WRAP_FEE_KEY },
      });
      return parseGiftWrapFee(setting?.value);
    } catch {
      return 0;
    }
  }
);
