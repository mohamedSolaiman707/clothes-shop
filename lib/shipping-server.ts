// Shipping-upgrade phase: the single server-side source for shipping
// configuration — used by GET /api/shipping, checkout order creation,
// the product page and the shipping policy page, so zone/override/
// disabled logic can never drift between surfaces.
//
// Degradation: if the ShippingZone table has not been pushed yet, zone
// rows read as empty and every zone price is derived from current
// governorate prices; effective prices and checkout keep working
// exactly as before the upgrade.

import { cache } from "react";

import { db } from "@/lib/db";
import { FREE_SHIPPING_THRESHOLD_KEY, GOVERNORATES } from "@/lib/governorates";
import { getStoreSettingsMapServer, STORE_SETTINGS_CACHE_TAG } from "@/lib/store-settings-map";
import { unstable_cache } from "next/cache";
import {
  deriveZonePrice,
  isOverridePrice,
  SHIPPING_ZONES,
  type ShippingConfig,
} from "@/lib/shipping";

type RateRow = {
  governorate: string;
  price: number;
  enabled?: boolean | null;
};

type ZoneRow = {
  key: string;
  price: number;
  deliveryEstimate?: string | null;
};

// Fast-nav phase: React cache() dedupes within ONE request only —
// the storefront layout (coverage), the product page (estimates +
// coverage) and checkout each still read fresh config per request,
// but a single render no longer runs the same 3 queries repeatedly.
async function getShippingConfigServerUncached(): Promise<ShippingConfig> {
  const [rateRows, zoneRows, settingsMap] = await Promise.all([
    db.shippingRate.findMany() as Promise<RateRow[]>,
    (db.shippingZone.findMany() as Promise<ZoneRow[]>).catch(
      () => [] as ZoneRow[]
    ),
    // Perf phase 1: threshold from the aggregated cached settings
    // map (shared with layout getters), not its own query.
    getStoreSettingsMapServer(),
  ]);

  const rowByGovernorate = new Map(rateRows.map((row) => [row.governorate, row]));
  const zoneRowByKey = new Map(zoneRows.map((row) => [row.key, row]));

  const zones = SHIPPING_ZONES.map((zone) => {
    const stored = zoneRowByKey.get(zone.key);
    const price = stored
      ? Number(stored.price) || 0
      : deriveZonePrice(
          zone.governorates.map(
            (governorate) => rowByGovernorate.get(governorate)?.price ?? 0
          )
        );
    return {
      key: zone.key,
      name: zone.name,
      price,
      deliveryEstimate: (stored?.deliveryEstimate ?? "").trim(),
      governorates: [...zone.governorates],
    };
  });
  const zoneViewByKey = new Map(zones.map((zone) => [zone.key, zone]));

  const rates = GOVERNORATES.map((governorate) => {
    const row = rowByGovernorate.get(governorate);
    const zoneDef = SHIPPING_ZONES.find((zone) =>
      zone.governorates.includes(governorate)
    )!;
    const zone = zoneViewByKey.get(zoneDef.key)!;
    const price = row?.price ?? 0;
    return {
      governorate,
      price,
      // Missing row / pre-push documents read as enabled, as before.
      enabled: row?.enabled !== false,
      // Hardening: priced only when a row exists with price > 0.
      priced: Boolean(row) && Number(price) > 0,
      zoneKey: zone.key,
      zoneName: zone.name,
      zonePrice: zone.price,
      deliveryEstimate: zone.deliveryEstimate,
      isOverride: isOverridePrice(price, zone.price),
    };
  });

  const parsedThreshold = Number(settingsMap[FREE_SHIPPING_THRESHOLD_KEY]);
  return {
    rates,
    zones,
    freeShippingThreshold:
      Number.isNaN(parsedThreshold) || parsedThreshold < 0
        ? 0
        : parsedThreshold,
  };
}
const getShippingConfigCached = unstable_cache(getShippingConfigServerUncached, ["shipping-config"], { revalidate: 60, tags: [STORE_SETTINGS_CACHE_TAG] });
export const getShippingConfigServer = cache(async (): Promise<ShippingConfig> => getShippingConfigCached());
