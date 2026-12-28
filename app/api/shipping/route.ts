import { db } from "@/lib/db";
import { revalidateStoreSettings } from "@/lib/store-settings-map";
import { revalidateCatalog } from "@/lib/revalidate-catalog";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { FREE_SHIPPING_THRESHOLD_KEY, GOVERNORATES } from "@/lib/governorates";
import { zoneByKey } from "@/lib/shipping";
import { getShippingConfigServer } from "@/lib/shipping-server";
import { EXCHANGE_DAYS_KEY } from "@/lib/hardening";
import {
  getBostaEnabledServer,
  getExchangeDaysServer,
  getGiftWrapSettingsServer,
} from "@/lib/store-settings-server";

// Phase 2: shipping rates per governorate + free-shipping threshold.
// GET is public (the storefront cart needs it). PUT is admin-only.
// Shipping-upgrade phase: GET also returns zones (reference price +
// delivery estimate), per-governorate enabled flags and override
// markers, all built by lib/shipping-server (single source). PUT
// validates the WHOLE payload before writing anything, then upserts
// rates, zones and the threshold in one save.

const MAX_PRICE = 100000;
const MAX_ESTIMATE_LENGTH = 80;

function validPrice(value: unknown): number | null {
  const price = Number(value);
  if (!Number.isFinite(price) || price < 0 || price > MAX_PRICE) return null;
  return price;
}

export async function GET() {
  try {
    const [data, exchangeDays, gift, bostaEnabled] = await Promise.all([
      getShippingConfigServer(),
      getExchangeDaysServer(),
      getGiftWrapSettingsServer(),
      getBostaEnabledServer(),
    ]);
    return NextResponse.json({
      ...data,
      exchangeDays,
      // Bosta customer phase: display gate only — the trust line and
      // COD-prepare line render solely when the admin toggle is on.
      bostaEnabled,
      giftWrapEnabled: gift.enabled,
      giftWrapFee: gift.fee,
      giftWrapFreeAbove: gift.freeAbove,
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { error: "Error getting shipping rates." },
      { status: 500 }
    );
  }
}

export async function PUT(req: Request) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  try {
    const body = await req.json();
    const rawRates = Array.isArray(body?.rates) ? body.rates : [];
    const rawZones = Array.isArray(body?.zones) ? body.zones : [];

    // Validate everything first — a bad row must not leave a
    // half-saved shipping table behind.
    const rates: { governorate: string; price: number; enabled?: boolean }[] =
      [];
    for (const rate of rawRates) {
      const governorate = String(rate?.governorate ?? "");
      if (!(GOVERNORATES as readonly string[]).includes(governorate)) {
        return NextResponse.json(
          { error: `محافظة غير معروفة: ${governorate}` },
          { status: 400 }
        );
      }
      const price = validPrice(rate?.price);
      if (price === null) {
        return NextResponse.json(
          { error: `سعر شحن غير صالح لمحافظة ${governorate}.` },
          { status: 400 }
        );
      }
      rates.push({
        governorate,
        price,
        // Absent flag (older payload) keeps the stored value.
        enabled:
          typeof rate?.enabled === "boolean" ? rate.enabled : undefined,
      });
    }

    const zones: { key: string; name: string; price: number; deliveryEstimate: string }[] =
      [];
    for (const zone of rawZones) {
      const def = zoneByKey(String(zone?.key ?? ""));
      if (!def) {
        return NextResponse.json(
          { error: "منطقة شحن غير معروفة." },
          { status: 400 }
        );
      }
      const price = validPrice(zone?.price);
      if (price === null) {
        return NextResponse.json(
          { error: `سعر غير صالح لمنطقة ${def.name}.` },
          { status: 400 }
        );
      }
      const deliveryEstimate = String(zone?.deliveryEstimate ?? "")
        .trim()
        .slice(0, MAX_ESTIMATE_LENGTH);
      zones.push({ key: def.key, name: def.name, price, deliveryEstimate });
    }

    // Hardening: exchange window (days), admin-editable here so the
    // storefront promise always matches the configured policy.
    let exchangeDays: number | undefined;
    if (body?.exchangeDays !== undefined) {
      const parsed = Number(body.exchangeDays);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 60) {
        return NextResponse.json(
          { error: "مدة الاستبدال لازم تكون عدد أيام صحيح من 1 لـ60." },
          { status: 400 }
        );
      }
      exchangeDays = parsed;
    }

    let threshold: number | undefined;
    if (body?.freeShippingThreshold !== undefined) {
      const parsed = validPrice(body.freeShippingThreshold);
      if (parsed === null) {
        return NextResponse.json(
          { error: "حد الشحن المجاني غير صالح." },
          { status: 400 }
        );
      }
      threshold = parsed;
    }

    for (const rate of rates) {
      await db.shippingRate.upsert({
        where: { governorate: rate.governorate },
        update: {
          price: rate.price,
          ...(rate.enabled !== undefined ? { enabled: rate.enabled } : {}),
        },
        create: {
          governorate: rate.governorate,
          price: rate.price,
          enabled: rate.enabled ?? true,
        },
      });
    }

    for (const zone of zones) {
      await db.shippingZone.upsert({
        where: { key: zone.key },
        update: {
          name: zone.name,
          price: zone.price,
          deliveryEstimate: zone.deliveryEstimate,
        },
        create: zone,
      });
    }

    if (threshold !== undefined) {
      await db.storeSetting.upsert({
        where: { key: FREE_SHIPPING_THRESHOLD_KEY },
        update: { value: String(threshold) },
        create: { key: FREE_SHIPPING_THRESHOLD_KEY, value: String(threshold) },
      });
    }

    if (exchangeDays !== undefined) {
      await db.storeSetting.upsert({
        where: { key: EXCHANGE_DAYS_KEY },
        update: { value: String(exchangeDays) },
        create: { key: EXCHANGE_DAYS_KEY, value: String(exchangeDays) },
      });
    }

    revalidateStoreSettings();
    revalidateCatalog();
    const data = await getShippingConfigServer();
    return NextResponse.json({
      ...data,
      exchangeDays: exchangeDays ?? (await getExchangeDaysServer()),
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { error: "Error updating shipping rates." },
      { status: 500 }
    );
  }
}
