// Bosta shipping preparation phase: server-only integration.
// The API key and webhook secret live ONLY in env vars
// (BOSTA_API_KEY / BOSTA_WEBHOOK_SECRET / optional BOSTA_API_BASE
// for staging) — they are never stored in the DB, never sent to
// the browser, and the admin UI only ever sees configured/not.
// With no key or the admin toggle off, every entry point here
// refuses in plain Arabic and the store behaves exactly as before.
import { db } from "@/lib/db";
import { GOVERNORATES } from "@/lib/governorates";
import { fulfillmentStatus } from "@/lib/order-status";
import { getStoreSettingsMapServer } from "@/lib/store-settings-map";
import { getSiteUrl } from "@/lib/seo";
import {
  BOSTA_DEFAULT_API_BASE,
  BOSTA_EGYPT_COUNTRY_ID,
  BOSTA_ENABLED_KEY,
  BOSTA_PICKUP_KEY,
  bostaCityForGovernorate,
  bostaReadiness,
  buildBostaDeliveryPayload,
  districtFromAddress,
  normalizeArabicName,
  parseBostaEnabled,
  parseBostaPickup,
  type BostaSettings,
} from "@/lib/bosta";

export interface BostaEnv {
  apiKey: string | null;
  webhookSecret: string | null;
  apiBase: string;
  keyConfigured: boolean;
  secretConfigured: boolean;
  /** "staging" when BOSTA_API_BASE points away from production. */
  mode: "live" | "staging";
}

export function getBostaEnv(): BostaEnv {
  const apiKey = process.env.BOSTA_API_KEY?.trim() || null;
  const webhookSecret = process.env.BOSTA_WEBHOOK_SECRET?.trim() || null;
  const apiBase = (
    process.env.BOSTA_API_BASE?.trim() || BOSTA_DEFAULT_API_BASE
  ).replace(/\/+$/, "");
  return {
    apiKey,
    webhookSecret,
    apiBase,
    keyConfigured: Boolean(apiKey),
    secretConfigured: Boolean(webhookSecret),
    mode: apiBase === BOSTA_DEFAULT_API_BASE ? "live" : "staging",
  };
}

export async function getBostaSettingsServer(): Promise<BostaSettings> {
  const map = await getStoreSettingsMapServer();
  return {
    enabled: parseBostaEnabled(map[BOSTA_ENABLED_KEY]),
    pickup: parseBostaPickup(map[BOSTA_PICKUP_KEY]),
  };
}

/** Public webhook URL to paste into the Bosta dashboard. */
export function bostaWebhookUrl(): string {
  return `${getSiteUrl()}/api/webhooks/bosta`;
}

export class BostaError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

type FetchFn = typeof fetch;

async function bostaFetch(
  env: BostaEnv,
  path: string,
  init: RequestInit,
  fetchFn: FetchFn
): Promise<unknown> {
  let res: Response;
  try {
    res = await fetchFn(`${env.apiBase}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        Authorization: env.apiKey ?? "",
        ...(init.headers ?? {}),
      },
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw new BostaError(
      "مش قادرين نوصل لـBosta دلوقتي — الطلب فضل زي ما هو، حاول تاني",
      502
    );
  }
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const row =
      body && typeof body === "object"
        ? (body as Record<string, unknown>)
        : {};
    const message =
      (typeof row.message === "string" && row.message) ||
      (typeof row.error === "string" && row.error) ||
      `Bosta رفض الطلب (كود ${res.status})`;
    throw new BostaError(`Bosta: ${message}`, 502);
  }
  return body;
}

function unwrapData(body: unknown): Record<string, unknown> {
  if (body && typeof body === "object") {
    const row = body as Record<string, unknown>;
    if (row.data && typeof row.data === "object")
      return row.data as Record<string, unknown>;
    return row;
  }
  return {};
}

interface BostaDistrict {
  districtId?: string;
  districtName?: string;
  districtOtherName?: string;
  zoneName?: string;
  zoneOtherName?: string;
  dropOffAvailability?: boolean;
  pickupAvailability?: boolean;
}

// City/district lists change rarely; cache per server process so a
// shipment does not re-download Egypt's districts every time.
const districtCache = new Map<string, Promise<BostaDistrict[]>>();

async function fetchDistrictsForCity(
  env: BostaEnv,
  cityName: string,
  governorateArabic: string,
  fetchFn: FetchFn
): Promise<BostaDistrict[]> {
  const cacheKey = `${env.apiBase}:${cityName}`;
  const cached = districtCache.get(cacheKey);
  if (cached) return cached;
  const promise = (async () => {
    const citiesBody = await bostaFetch(
      env,
      `/cities?countryId=${BOSTA_EGYPT_COUNTRY_ID}`,
      { method: "GET" },
      fetchFn
    );
    const citiesRaw = unwrapData(citiesBody);
    const cities = Array.isArray(citiesRaw)
      ? citiesRaw
      : Array.isArray((citiesBody as { data?: unknown })?.data)
        ? ((citiesBody as { data: unknown[] }).data as unknown[])
        : [];
    const wanted = normalizeArabicName(cityName);
    const wantedArabic = normalizeArabicName(governorateArabic);
    const city = (cities as Array<Record<string, unknown>>).find((c) => {
      const name = normalizeArabicName(String(c.name ?? ""));
      const other = normalizeArabicName(String(c.otherName ?? ""));
      return name === wanted || other === wantedArabic || name === wantedArabic;
    });
    const cityId = city?._id ?? city?.id;
    if (!cityId) {
      throw new BostaError(
        `مدينة «${cityName}» مش موجودة في قائمة مدن Bosta — راجع ربط المحافظة`,
        502
      );
    }
    const districtsBody = await bostaFetch(
      env,
      `/cities/${encodeURIComponent(String(cityId))}/districts`,
      { method: "GET" },
      fetchFn
    );
    const data = (districtsBody as { data?: unknown })?.data ?? districtsBody;
    return (Array.isArray(data) ? data : []) as BostaDistrict[];
  })();
  districtCache.set(cacheKey, promise);
  promise.catch(() => districtCache.delete(cacheKey));
  return promise;
}

/** Match free-text district against Bosta's own district list.
 *  Exact normalized match only — never guess a nearby district. */
export function matchBostaDistrict(
  districts: BostaDistrict[],
  districtText: string,
  kind: "dropOff" | "pickup"
): string | null {
  const wanted = normalizeArabicName(districtText);
  if (!wanted) return null;
  for (const district of districts) {
    if (kind === "dropOff" && district.dropOffAvailability === false)
      continue;
    if (kind === "pickup" && district.pickupAvailability === false) continue;
    const names = [
      district.districtName,
      district.districtOtherName,
      district.zoneName,
      district.zoneOtherName,
    ]
      .filter(Boolean)
      .map((n) => normalizeArabicName(String(n)));
    if (names.includes(wanted) && district.districtId)
      return district.districtId;
  }
  return null;
}

export interface CreateShipmentResult {
  deliveryId: string;
  trackingNumber: string | null;
  alreadyExisted: boolean;
}

/**
 * Create the Bosta shipment for one order. Idempotent: an order
 * that already has a deliveryId returns it untouched, and a
 * conditional claim (bostaShipmentClaimAt) stops two simultaneous
 * taps from booking two shipments. The order advances to shipped
 * only after Bosta accepts. Any failure leaves the order unchanged
 * (claim released) with an Arabic error for the admin toast.
 */
export async function createBostaShipment(
  orderId: string,
  fetchFn: FetchFn = fetch
): Promise<CreateShipmentResult> {
  const [settings, env] = await Promise.all([
    getBostaSettingsServer(),
    Promise.resolve(getBostaEnv()),
  ]);
  const readiness = bostaReadiness({
    enabled: settings.enabled,
    keyConfigured: env.keyConfigured,
  });
  if (!readiness.ready) throw new BostaError(readiness.reason ?? "Bosta مش جاهز");

  const order = await db.order.findUnique({
    where: { id: orderId },
    include: { orderItems: true },
  });
  if (!order) throw new BostaError("الطلب غير موجود", 404);
  const existing = order as typeof order & {
    bostaDeliveryId?: string | null;
    bostaTrackingNumber?: string | null;
  };
  if (existing.bostaDeliveryId) {
    return {
      deliveryId: existing.bostaDeliveryId,
      trackingNumber: existing.bostaTrackingNumber ?? null,
      alreadyExisted: true,
    };
  }
  const status = fulfillmentStatus(order.status);
  if (status !== "preparing" && status !== "shipped") {
    throw new BostaError(
      "الشحنة بتتعمل للطلب المؤكد اللي قيد التجهيز بس — أكّد الطلب الأول"
    );
  }

  // Claim: only one in-flight creation per order (5-minute lease so
  // a crashed request never locks the order forever).
  const leaseStart = new Date(Date.now() - 5 * 60 * 1000);
  const claimed = await db.order.updateMany({
    where: {
      id: orderId,
      bostaDeliveryId: null,
      OR: [
        { bostaShipmentClaimAt: null },
        { bostaShipmentClaimAt: { lt: leaseStart } },
      ],
    },
    data: { bostaShipmentClaimAt: new Date() },
  });
  if (claimed.count !== 1) {
    const again = await db.order.findUnique({ where: { id: orderId } });
    const againRow = again as typeof again & {
      bostaDeliveryId?: string | null;
      bostaTrackingNumber?: string | null;
    };
    if (againRow?.bostaDeliveryId) {
      return {
        deliveryId: againRow.bostaDeliveryId,
        trackingNumber: againRow.bostaTrackingNumber ?? null,
        alreadyExisted: true,
      };
    }
    throw new BostaError("جاري إنشاء شحنة للطلب ده دلوقتي — استنى لحظة", 409);
  }

  try {
    const city = bostaCityForGovernorate(order.governorate);
    const pickupCity = bostaCityForGovernorate(settings.pickup.governorate);
    if (!city || !pickupCity) {
      throw new BostaError(
        "محافظة الطلب أو الاستلام مش مربوطة بمدينة في Bosta — راجع العنوان والإعدادات"
      );
    }
    const [dropDistricts, pickupDistricts] = await Promise.all([
      fetchDistrictsForCity(env, city, order.governorate, fetchFn),
      fetchDistrictsForCity(
        env,
        pickupCity,
        settings.pickup.governorate,
        fetchFn
      ),
    ]);
    const districtText = districtFromAddress(order.address);
    const districtId = matchBostaDistrict(dropDistricts, districtText, "dropOff");
    if (!districtId) {
      throw new BostaError(
        `منطقة «${districtText || "غير مكتوبة"}» مش موجودة في مناطق Bosta لمحافظة ${order.governorate} — صحّح أول كلمة في عنوان العميلة لاسم المنطقة الرسمي وحاول تاني`
      );
    }
    const pickupDistrictId = matchBostaDistrict(
      pickupDistricts,
      settings.pickup.district,
      "pickup"
    );
    if (!pickupDistrictId) {
      throw new BostaError(
        `منطقة الاستلام «${settings.pickup.district}» مش موجودة في مناطق Bosta — صحّحها في إعدادات ربط Bosta`
      );
    }

    const built = buildBostaDeliveryPayload({
      order: {
        ...order,
        itemsCount: order.orderItems.reduce(
          (sum: number, item: { quantity?: number | null }) => sum + (item.quantity ?? 1),
          0
        ),
      },
      settings,
      districtId,
      pickupDistrictId,
      webhookUrl: bostaWebhookUrl(),
    });
    if (!built.ok) throw new BostaError(built.error);

    const response = await bostaFetch(
      env,
      "/deliveries",
      { method: "POST", body: JSON.stringify(built.payload) },
      fetchFn
    );
    const data = unwrapData(response);
    const deliveryId = String(data._id ?? data.id ?? data.deliveryId ?? "");
    const trackingNumber =
      typeof data.trackingNumber === "string" && data.trackingNumber
        ? data.trackingNumber
        : data.trackingNumber != null
          ? String(data.trackingNumber)
          : null;
    if (!deliveryId) {
      throw new BostaError(
        "Bosta رد من غير رقم شحنة — الطلب فضل زي ما هو، راجع لوحة Bosta قبل ما تحاول تاني",
        502
      );
    }

    await db.order.update({
      where: { id: orderId },
      data: {
        bostaDeliveryId: deliveryId,
        bostaTrackingNumber: trackingNumber,
        bostaStatus: "تم طلب الاستلام من Bosta",
        bostaShipmentCreatedAt: new Date(),
        bostaLastEventAt: new Date(),
        bostaShipmentClaimAt: null,
        status: "shipped",
        statusChangedAt: new Date(),
      },
    });
    return { deliveryId, trackingNumber, alreadyExisted: false };
  } catch (error) {
    // Release the claim so the admin can fix and retry; the order
    // itself was never mutated on failure.
    await db.order
      .updateMany({
        where: { id: orderId, bostaDeliveryId: null },
        data: { bostaShipmentClaimAt: null },
      })
      .catch(() => undefined);
    throw error;
  }
}

export { GOVERNORATES };
