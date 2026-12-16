// Hardening phase: server reads for honest storefront claims — the
// exchange window (StoreSetting "exchange_days", default 14, editable
// from the admin shipping/settings screen via PUT /api/shipping) and
// the real shipping coverage (enabled + priced governorates only).
// Failures degrade to the default / generic label, never to a claim
// the store has not configured. Server-only.

import { db } from "@/lib/db";
import {
  EXCHANGE_DAYS_KEY,
  parseExchangeDays,
  shippingCoverage,
  type ShippingCoverage,
} from "@/lib/hardening";
import { getShippingConfigServer } from "@/lib/shipping-server";

export async function getExchangeDaysServer(): Promise<number> {
  try {
    const setting = await db.storeSetting.findUnique({
      where: { key: EXCHANGE_DAYS_KEY },
    });
    return parseExchangeDays(setting?.value);
  } catch {
    return parseExchangeDays(undefined);
  }
}

export async function getShippingCoverageServer(): Promise<ShippingCoverage> {
  try {
    const config = await getShippingConfigServer();
    return shippingCoverage(config.rates);
  } catch {
    return shippingCoverage([]);
  }
}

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
