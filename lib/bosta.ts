// Bosta shipping preparation phase: pure helpers (no DB/React/env
// imports, so unit tests load this file directly).
//
// Verified against Bosta's official docs (docs.bosta.co, read
// 2026-12-28): deliveries are created at POST {base}/deliveries with
// type 10 (Send), cod in EGP, receiver, dropOffAddress (city +
// districtId, or districtName + cityId; firstLine > 5 chars),
// pickupAddress, pickupLocationContact, businessReference and an
// optional per-delivery webhookUrl. The API key travels in the
// Authorization header (server only — see lib/bosta-server.ts).
// Address cities/districts come from GET /cities?countryId=… and
// GET /cities/{cityId}/districts (Egypt countryId below).
//
// Everything here is dormant until the admin enables Bosta AND the
// server env key exists; nothing in this file calls Bosta.

export const BOSTA_ENABLED_KEY = "bosta_enabled";
export const BOSTA_PICKUP_KEY = "bosta_pickup";
export const BOSTA_DEFAULT_API_BASE = "https://app.bosta.co/api/v2";
export const BOSTA_EGYPT_COUNTRY_ID = "60e4482c7cb7d4bc4849c4d5";
/** Custom header Bosta sends back on webhooks (name+value set in
 *  the Bosta dashboard; the value is BOSTA_WEBHOOK_SECRET). */
export const BOSTA_WEBHOOK_SECRET_HEADER = "x-bosta-secret";

export interface BostaPickup {
  governorate: string;
  district: string;
  address: string;
  contactName: string;
  contactPhone: string;
}

export interface BostaSettings {
  enabled: boolean;
  pickup: BostaPickup;
}

export const EMPTY_BOSTA_PICKUP: BostaPickup = {
  governorate: "",
  district: "",
  address: "",
  contactName: "",
  contactPhone: "",
};

/** Default OFF: only an explicit stored "true" enables Bosta. */
export function parseBostaEnabled(value: unknown): boolean {
  return value === true || value === "true";
}

function cleanText(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/** Pickup settings are stored as one JSON StoreSetting value.
 *  Garbage/absent = empty pickup (never a guessed address). */
export function parseBostaPickup(value: unknown): BostaPickup {
  let raw: unknown = value;
  if (typeof value === "string") {
    try {
      raw = JSON.parse(value);
    } catch {
      return { ...EMPTY_BOSTA_PICKUP };
    }
  }
  if (!raw || typeof raw !== "object") return { ...EMPTY_BOSTA_PICKUP };
  const row = raw as Record<string, unknown>;
  return {
    governorate: cleanText(row.governorate, 60),
    district: cleanText(row.district, 80),
    address: cleanText(row.address, 300),
    contactName: cleanText(row.contactName, 80),
    contactPhone: cleanText(row.contactPhone, 20),
  };
}

/** Egyptian mobile -> local 01… form, or null. Folds Arabic-Indic
 *  digits and +20 / 0020 prefixes (same tolerance as order search). */
export function normalizeBostaPhone(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const folded = value.replace(/[٠-٩]/g, (d) =>
    String("٠١٢٣٤٥٦٧٨٩".indexOf(d))
  );
  let digits = folded.replace(/\D/g, "");
  if (digits.startsWith("0020")) digits = digits.slice(4);
  else if (digits.startsWith("20") && digits.length === 12)
    digits = digits.slice(2);
  if (digits.length === 10 && digits.startsWith("1")) digits = `0${digits}`;
  return /^01\d{9}$/.test(digits) ? digits : null;
}

/** Admin input gate for the pickup block. Enabling Bosta requires a
 *  complete pickup; disabling never blocks on half-typed fields. */
export function validateBostaPickup(
  pickup: BostaPickup,
  governorates: readonly string[]
): string | null {
  if (!governorates.includes(pickup.governorate))
    return "اختار محافظة الاستلام من القائمة";
  if (pickup.district.trim().length < 2) return "اكتب منطقة/حي الاستلام";
  if (pickup.address.trim().length <= 5)
    return "اكتب عنوان الاستلام بالتفصيل (أكتر من 5 حروف)";
  if (pickup.contactName.trim().length < 2)
    return "اكتب اسم مسؤول الاستلام";
  if (!normalizeBostaPhone(pickup.contactPhone))
    return "رقم موبايل مسؤول الاستلام لازم يكون مصري صحيح (01…)";
  return null;
}

/**
 * Store governorate (Arabic, lib/governorates.ts) -> Bosta city name
 * as listed by GET /cities. All 27 mapped; an unmapped governorate
 * is a clear admin error before any Bosta call, never a guess.
 * The server still resolves the live city/district ids from Bosta's
 * own lists at shipment time, so a renamed city fails loudly with
 * Bosta's message instead of shipping to the wrong hub.
 */
export const GOVERNORATE_TO_BOSTA_CITY: Record<string, string> = {
  "القاهرة": "Cairo",
  "الجيزة": "Giza",
  "الإسكندرية": "Alexandria",
  "الدقهلية": "Dakahlia",
  "البحر الأحمر": "Red Sea",
  "البحيرة": "Beheira",
  "الفيوم": "Fayoum",
  "الغربية": "Gharbia",
  "الإسماعيلية": "Ismailia",
  "المنوفية": "Monufia",
  "المنيا": "Minya",
  "القليوبية": "Qalyubia",
  "الوادي الجديد": "New Valley",
  "السويس": "Suez",
  "أسوان": "Aswan",
  "أسيوط": "Asyut",
  "بني سويف": "Beni Suef",
  "بورسعيد": "Port Said",
  "دمياط": "Damietta",
  "الشرقية": "Sharkia",
  "جنوب سيناء": "South Sinai",
  "كفر الشيخ": "Kafr El Sheikh",
  "مطروح": "Matrouh",
  "الأقصر": "Luxor",
  "قنا": "Qena",
  "شمال سيناء": "North Sinai",
  "سوهاج": "Sohag",
};

export function bostaCityForGovernorate(
  governorate: string | null | undefined
): string | null {
  const key = (governorate ?? "").trim();
  return GOVERNORATE_TO_BOSTA_CITY[key] ?? null;
}

/** Checkout address starts with the district («المنطقة، الشارع…»),
 *  so the first segment is the district candidate Bosta matching
 *  runs against its own district list. */
export function districtFromAddress(address: string | null | undefined): string {
  const first = (address ?? "").split(/[،,]/)[0]?.trim() ?? "";
  return first.slice(0, 80);
}

/** Arabic-insensitive comparison key for district matching. */
export function normalizeArabicName(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[ً-ٰٟ]/g, "")
    .replace(/[إأآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/\s+/g, " ");
}

export function splitPersonName(name: string | null | undefined): {
  firstName: string;
  lastName: string;
} {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: "عميلة", lastName: "ZOMA" };
  if (parts.length === 1) return { firstName: parts[0], lastName: parts[0] };
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}

export interface BostaOrderLike {
  orderNumber?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  phone?: string | null;
  governorate?: string | null;
  address?: string | null;
  notes?: string | null;
  total?: number | null;
  paymentMethod?: string | null;
  isPaid?: boolean | null;
  itemsCount?: number | null;
}

export type BostaPayloadResult =
  | { ok: true; payload: Record<string, unknown> }
  | { ok: false; error: string };

/**
 * Build the POST /deliveries body from an order + admin pickup.
 * COD = order total for unpaid COD orders, 0 when already paid or
 * online. districtId/cityId are resolved server-side from Bosta's
 * city/district lists; without them the payload carries
 * districtName + city so Bosta can still map it (second documented
 * address format needs cityId, so the server resolver is the norm).
 */
export function buildBostaDeliveryPayload(input: {
  order: BostaOrderLike;
  settings: BostaSettings;
  districtId?: string | null;
  cityId?: string | null;
  pickupDistrictId?: string | null;
  webhookUrl?: string | null;
}): BostaPayloadResult {
  const { order, settings } = input;
  const city = bostaCityForGovernorate(order.governorate);
  if (!city) {
    return {
      ok: false,
      error: `محافظة «${order.governorate || "غير محددة"}» مش مربوطة بمدينة في Bosta — راجع محافظة الطلب قبل إنشاء الشحنة`,
    };
  }
  const pickupCity = bostaCityForGovernorate(settings.pickup.governorate);
  if (!pickupCity) {
    return {
      ok: false,
      error: "محافظة الاستلام في إعدادات Bosta مش مربوطة — راجع الإعدادات",
    };
  }
  const phone = normalizeBostaPhone(order.customerPhone || order.phone);
  if (!phone) {
    return { ok: false, error: "رقم موبايل العميلة مش صالح للشحن (لازم 01…)" };
  }
  const pickupPhone = normalizeBostaPhone(settings.pickup.contactPhone);
  if (!pickupPhone) {
    return {
      ok: false,
      error: "رقم موبايل مسؤول الاستلام في إعدادات Bosta مش صالح",
    };
  }
  const firstLine = (order.address ?? "").trim();
  if (firstLine.length <= 5) {
    return { ok: false, error: "عنوان العميلة قصير جدًا — Bosta بيطلب عنوان مفصل" };
  }
  const districtName = districtFromAddress(firstLine);
  if (!input.districtId && !districtName) {
    return {
      ok: false,
      error: "مش عارفين منطقة العميلة من العنوان — اكتب المنطقة في أول العنوان",
    };
  }
  const orderNumber = (order.orderNumber ?? "").trim();
  if (!orderNumber) {
    return { ok: false, error: "الطلب مالوش رقم مرجعي لإنشاء الشحنة" };
  }
  const cod =
    order.paymentMethod !== "online" && !order.isPaid
      ? Math.max(0, Math.round(Number(order.total ?? 0)))
      : 0;
  const receiver = splitPersonName(order.customerName);
  const contact = splitPersonName(settings.pickup.contactName);

  const dropOffAddress: Record<string, unknown> = {
    city,
    firstLine,
    isWorkAddress: false,
  };
  if (input.districtId) dropOffAddress.districtId = input.districtId;
  else {
    dropOffAddress.districtName = districtName;
    if (input.cityId) dropOffAddress.cityId = input.cityId;
  }
  const pickupAddress: Record<string, unknown> = {
    city: pickupCity,
    district: settings.pickup.district.trim(),
    firstLine: settings.pickup.address.trim(),
    isWorkAddress: true,
  };
  if (input.pickupDistrictId)
    pickupAddress.districtId = input.pickupDistrictId;

  const payload: Record<string, unknown> = {
    type: 10,
    specs: {
      packageType: "Parcel",
      packageDetails: {
        itemsCount: Math.max(1, Math.round(Number(order.itemsCount ?? 1)) || 1),
        description: `طلب ${orderNumber} من ZOMA`,
      },
    },
    notes: (order.notes ?? "").trim().slice(0, 300) || undefined,
    cod,
    dropOffAddress,
    pickupAddress,
    pickupLocationContact: {
      firstName: contact.firstName,
      lastName: contact.lastName,
      phone: pickupPhone,
    },
    businessReference: orderNumber,
    uniqueBusinessReference: orderNumber,
    receiver: {
      firstName: receiver.firstName,
      lastName: receiver.lastName,
      phone,
    },
  };
  if (input.webhookUrl) payload.webhookUrl = input.webhookUrl;
  if (payload.notes === undefined) delete payload.notes;
  return { ok: true, payload };
}

/** Readiness for the admin button: dormant reasons in plain Arabic. */
export function bostaReadiness(input: {
  enabled: boolean;
  keyConfigured: boolean;
}): { ready: boolean; reason: string | null } {
  if (!input.enabled)
    return { ready: false, reason: "فعّل ربط Bosta من الإعدادات" };
  if (!input.keyConfigured)
    return { ready: false, reason: "مفتاح Bosta مش مضبوط في السيرفر" };
  return { ready: true, reason: null };
}

// --- Webhook state mapping -------------------------------------------
// Bosta state codes (official docs + SDK state lists): 10 pickup
// requested, 11 waiting for route, 20 route assigned, 21 picked up
// from business, 24 received at warehouse, 30 in transit between
// hubs, 41 picked up / out for delivery, 45 delivered, 46 returned
// to business, 47 exception, 48 terminated, 60 returned to stock,
// 100 lost, 101 damaged.

export type BostaFulfillment =
  | "shipped"
  | "delivered"
  | "returned"
  | "cancelled";

export interface BostaStateInfo {
  code: number | null;
  label: string;
  /** Order fulfillment this state implies, or null = record only
   *  (exception/lost/damaged/unknown never move the order). */
  fulfillment: BostaFulfillment | null;
  /** Delivered COD money is with Bosta -> mark collected. */
  codCollected: boolean;
}

const BOSTA_STATES: Record<number, Omit<BostaStateInfo, "code">> = {
  10: { label: "تم طلب الاستلام من Bosta", fulfillment: "shipped", codCollected: false },
  11: { label: "بانتظار خط السير", fulfillment: "shipped", codCollected: false },
  20: { label: "اتخصص خط سير للشحنة", fulfillment: "shipped", codCollected: false },
  21: { label: "Bosta استلم الشحنة", fulfillment: "shipped", codCollected: false },
  24: { label: "وصلت مخزن Bosta", fulfillment: "shipped", codCollected: false },
  25: { label: "قيد التجهيز في Bosta", fulfillment: "shipped", codCollected: false },
  26: { label: "جاهزة للنقل", fulfillment: "shipped", codCollected: false },
  30: { label: "في الطريق بين مراكز Bosta", fulfillment: "shipped", codCollected: false },
  41: { label: "خرجت للتوصيل", fulfillment: "shipped", codCollected: false },
  45: { label: "تم التوصيل", fulfillment: "delivered", codCollected: true },
  46: { label: "رجعت للمتجر", fulfillment: "returned", codCollected: false },
  47: { label: "في مشكلة في التوصيل — محتاجة متابعة", fulfillment: null, codCollected: false },
  48: { label: "الشحنة اتلغت عند Bosta", fulfillment: "cancelled", codCollected: false },
  60: { label: "رجعت للمخزون", fulfillment: "returned", codCollected: false },
  100: { label: "الشحنة مفقودة عند Bosta — محتاجة متابعة", fulfillment: null, codCollected: false },
  101: { label: "الشحنة تالفة عند Bosta — محتاجة متابعة", fulfillment: null, codCollected: false },
};

const BOSTA_STATE_NAMES: Record<string, number> = {
  "pickup requested": 10,
  "waiting for route": 11,
  "route assigned": 20,
  "picked up from business": 21,
  "received at warehouse": 24,
  "in transit between hubs": 30,
  "picked up": 41,
  "out for delivery": 41,
  delivered: 45,
  "returned to business": 46,
  exception: 47,
  terminated: 48,
  cancelled: 48,
  canceled: 48,
  "returned to stock": 60,
  lost: 100,
  damaged: 101,
};

/** Map a webhook state (code, numeric string, name, or {code,value}
 *  object) to what it means for the order. Unknown = record only. */
export function mapBostaState(state: unknown): BostaStateInfo {
  let code: number | null = null;
  if (typeof state === "number" && Number.isFinite(state)) code = state;
  else if (typeof state === "string") {
    const trimmed = state.trim();
    if (/^\d+$/.test(trimmed)) code = Number(trimmed);
    else code = BOSTA_STATE_NAMES[trimmed.toLowerCase()] ?? null;
  } else if (state && typeof state === "object") {
    const row = state as Record<string, unknown>;
    if (typeof row.code === "number") code = row.code;
    else if (typeof row.value === "string")
      return mapBostaState(row.value);
    else if (typeof row.name === "string") return mapBostaState(row.name);
  }
  if (code !== null && BOSTA_STATES[code]) {
    return { code, ...BOSTA_STATES[code] };
  }
  return {
    code,
    label: code !== null ? `حالة Bosta رقم ${code}` : "حالة Bosta غير معروفة",
    fulfillment: null,
    codCollected: false,
  };
}

const FULFILLMENT_RANK: Record<string, number> = {
  pending_confirmation: 0,
  preparing: 1,
  shipped: 2,
  delivered: 3,
};

/**
 * May a Bosta event move the order from `current` to `target`?
 * Forward-only along the happy path; returned/cancelled only from
 * a non-terminal, non-delivered state; delivered is terminal.
 * Same-state is an idempotent no-op (allowed, changes nothing).
 */
export function canBostaTransition(
  current: string | null | undefined,
  target: BostaFulfillment
): boolean {
  const from = current ?? "pending_confirmation";
  if (from === target) return true;
  if (from === "delivered" || from === "cancelled" || from === "returned")
    return false;
  if (target === "returned" || target === "cancelled") return true;
  return (FULFILLMENT_RANK[target] ?? -1) > (FULFILLMENT_RANK[from] ?? -1);
}

/** Constant-time secret comparison; fail closed when unset. */
export function verifyBostaWebhookSecret(
  provided: string | null | undefined,
  expected: string | null | undefined
): boolean {
  if (!expected || !provided) return false;
  const a = provided.trim();
  const b = expected.trim();
  if (!a || !b) return false;
  let diff = a.length ^ b.length;
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

export interface BostaWebhookEvent {
  deliveryId: string | null;
  trackingNumber: string | null;
  businessReference: string | null;
  state: BostaStateInfo;
}

/** Tolerant webhook body reader — Bosta wraps fields differently
 *  across account/per-delivery webhooks ({data:{…}} or flat). */
export function parseBostaWebhookEvent(body: unknown): BostaWebhookEvent {
  const root =
    body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const data =
    root.data && typeof root.data === "object"
      ? (root.data as Record<string, unknown>)
      : root;
  const pick = (...keys: string[]): string | null => {
    for (const key of keys) {
      const value = data[key] ?? root[key];
      if (typeof value === "string" && value.trim()) return value.trim();
      if (typeof value === "number" && Number.isFinite(value))
        return String(value);
    }
    return null;
  };
  return {
    deliveryId: pick("deliveryId", "_id", "id"),
    trackingNumber: pick("trackingNumber", "tracking_number"),
    businessReference: pick(
      "businessReference",
      "uniqueBusinessReference",
      "business_reference"
    ),
    state: mapBostaState(data.state ?? root.state ?? data.status ?? root.status),
  };
}

/** Customer-facing Bosta tracking link for a tracking number. */
export function bostaTrackingUrl(
  trackingNumber: string | null | undefined
): string | null {
  const tn = (trackingNumber ?? "").trim();
  if (!tn) return null;
  return `https://bosta.co/tracking-shipment?trackingNumber=${encodeURIComponent(tn)}`;
}

// Bosta customer phase: what the CUSTOMER sees. The stored bostaStatus
// is the admin label (warehouse/route wording); she only ever gets a
// calm human line — never raw codes, hub states, lost/damaged wording
// or internal costs. Everything here is additionally gated on the
// admin Bosta toggle by the callers: disabled = no Bosta mention at
// all, same honesty rule as gift wrap.

export type BostaCustomerTone = "progress" | "problem" | "done" | "returned";

export interface BostaCustomerStatus {
  text: string;
  tone: BostaCustomerTone;
  /** Show «المندوب هيكلمك قبل ما يوصل» under the status. */
  courierNote: boolean;
}

/**
 * Map the stored admin Bosta label (+ order fulfillment status as a
 * fallback) to the customer line. Unknown labels degrade to the
 * generic in-transit line, never to the raw label.
 */
export function bostaCustomerStatus(
  storedLabel: string | null | undefined,
  orderStatus?: string | null
): BostaCustomerStatus {
  const label = (storedLabel ?? "").trim();
  if (label.includes("خرجت للتوصيل")) {
    return {
      text: "طلبك خرج للتوصيل",
      tone: "progress",
      courierNote: true,
    };
  }
  if (label.includes("تم التوصيل") || orderStatus === "delivered") {
    return { text: "تم التوصيل", tone: "done", courierNote: false };
  }
  if (
    label.includes("مشكلة") ||
    label.includes("مفقودة") ||
    label.includes("تالفة")
  ) {
    return {
      text: "حصلت مشكلة في التوصيل، هنكلمك ونحاول تاني",
      tone: "problem",
      courierNote: false,
    };
  }
  if (label.includes("اتلغت")) {
    return {
      text: "حصلت مشكلة في الشحن، هنكلمك ونرتب معاكي من جديد",
      tone: "problem",
      courierNote: false,
    };
  }
  if (label.includes("رجعت") || orderStatus === "returned") {
    return {
      text: "الطلب رجع للمتجر، هنكلمك",
      tone: "returned",
      courierNote: false,
    };
  }
  // Pickup requested / route / warehouse / in transit / unknown:
  // one calm line, no internal geography.
  return { text: "طلبك في الطريق", tone: "progress", courierNote: true };
}

/**
 * Exact cash to prepare on delivery, or null when there is nothing
 * to prepare (paid, online payment, delivered/cancelled/returned,
 * or a zero total). COD total already includes shipping + gift fee.
 */
export function codAmountToPrepare(order: {
  paymentMethod?: string | null;
  isPaid?: boolean | null;
  status?: string | null;
  total?: number | null;
}): number | null {
  if ((order.paymentMethod ?? "cod") !== "cod") return null;
  if (order.isPaid || order.status === "paid") return null;
  if (
    order.status === "delivered" ||
    order.status === "cancelled" ||
    order.status === "returned"
  ) {
    return null;
  }
  const total = Number(order.total ?? 0);
  return total > 0 ? total : null;
}
