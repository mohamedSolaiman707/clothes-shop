// Order-tracking phase: shared (client-safe) tracking shapes + helpers.
// The secret-token signing lives in lib/tracking-token.ts (server only);
// everything here is pure and safe to import from client components.

import { roundMoney } from "@/lib/checkout";
import type { PublicExchangeRequest } from "@/lib/exchange";
import {
  fulfillmentStatus,
  isOrderPaid,
  type FulfillmentStatus,
} from "@/lib/order-status";
import {
  bostaCustomerStatus,
  codAmountToPrepare,
  type BostaCustomerStatus,
} from "@/lib/bosta";

/**
 * The only order shape ever shown on a tracking page (link or form):
 * status, items and totals — NO customer name, phone or address.
 * Governorate is the most specific location detail exposed.
 */
export interface TrackingPayload {
  orderNumber: string;
  /** Fulfillment status only — legacy payment states are mapped. */
  status: FulfillmentStatus;
  paymentMethod: string;
  /** Money collected (separate axis from fulfillment). */
  isPaid: boolean;
  /** When the fulfillment status last changed; null on legacy orders. */
  statusChangedAt: string | null;
  governorate: string;
  subtotal: number;
  shippingCost: number;
  total: number;
  couponCode: string | null;
  discountAmount: number;
  createdAt: string;
  items: Array<{
    /** Order line id — needed to file a «بدّل المقاس» request. */
    id: string;
    productName: string;
    color: string | null;
    size: string | null;
    quantity: number;
    lineTotal: number;
  }>;
  /** Bosta prep + customer phase: carrier tracking number/link once
   *  a shipment exists (null before). Safe to show: it is the
   *  customer's own shipment reference, no personal data. ALL Bosta
   *  fields are null unless the admin Bosta toggle is ON — disabled
   *  means zero Bosta mention, even for an existing shipment. */
  bostaTrackingNumber: string | null;
  bostaTrackingUrl: string | null;
  /** Human Arabic shipment line («طلبك في الطريق» …), never the raw
   *  admin/warehouse label. Null when Bosta is off or no shipment. */
  bostaCustomerStatus: BostaCustomerStatus | null;
  /** Exact cash to prepare on delivery (unpaid COD only), gated on
   *  the same Bosta toggle. Null when nothing to prepare. */
  codAmountToPrepare: number | null;
  /** Fit Engine: this order's size-exchange requests (status only). */
  exchangeRequests: PublicExchangeRequest[];
}

export function toTrackingPayload(
  order: any,
  options?: { bostaEnabled?: boolean }
): TrackingPayload {
  const bostaEnabled = options?.bostaEnabled === true;
  const trackingNumber =
    bostaEnabled && order.bostaTrackingNumber
      ? String(order.bostaTrackingNumber)
      : null;
  return {
    orderNumber: order.orderNumber,
    status: fulfillmentStatus(order.status),
    paymentMethod: order.paymentMethod ?? "cod",
    isPaid: isOrderPaid(order),
    statusChangedAt: order.statusChangedAt
      ? new Date(order.statusChangedAt).toISOString()
      : null,
    governorate: order.governorate ?? "",
    subtotal: Number(order.subtotal ?? 0),
    shippingCost: Number(order.shippingCost ?? 0),
    total: Number(order.total ?? 0),
    couponCode: order.couponCode ?? null,
    discountAmount: Number(order.discountAmount ?? 0),
    createdAt: new Date(order.createdAt).toISOString(),
    items: (order.orderItems ?? []).map((item: any) => ({
      id: item.id,
      productName: item.productName,
      color: item.color ?? null,
      size: item.size ?? null,
      quantity: item.quantity ?? 1,
      lineTotal: roundMoney(
        Number(item.unitPrice ?? 0) * (item.quantity ?? 1)
      ),
    })),
    bostaTrackingNumber: trackingNumber,
    bostaTrackingUrl: trackingNumber
      ? `https://bosta.co/tracking-shipment?trackingNumber=${encodeURIComponent(trackingNumber)}`
      : null,
    bostaCustomerStatus: trackingNumber
      ? bostaCustomerStatus(order.bostaStatus, order.status)
      : null,
    codAmountToPrepare: bostaEnabled
      ? codAmountToPrepare({
          paymentMethod: order.paymentMethod,
          isPaid: isOrderPaid(order),
          status: order.status,
          total: Number(order.total ?? 0),
        })
      : null,
    exchangeRequests: (order.exchangeRequests ?? []).map((row: any) => ({
      id: row.id,
      orderItemId: row.orderItemId,
      toSize: row.toSize,
      status: row.status ?? "pending",
      createdAt: new Date(row.createdAt).toISOString(),
    })),
  };
}

/** Customer-facing progress steps, in order. */
export const TRACKING_STEPS = [
  { key: "confirmed", label: "بانتظار التأكيد" },
  { key: "preparing", label: "قيد التجهيز" },
  { key: "shipped", label: "تم الشحن" },
  { key: "delivered", label: "تم التوصيل" },
] as const;

/**
 * Which timeline step a fulfillment status sits on. Legacy payment
 * states never reach here — fulfillmentStatus() already mapped them
 * (paid -> preparing, pending_payment -> pending_confirmation).
 * Returns -1 for terminal side states (cancelled / returned).
 */
export function trackingStepIndex(status: FulfillmentStatus): number {
  switch (status) {
    case "pending_confirmation":
      return 0;
    case "preparing":
      return 1;
    case "shipped":
      return 2;
    case "delivered":
      return 3;
    default:
      return -1;
  }
}

export function isTerminalTrackingStatus(status: FulfillmentStatus): boolean {
  return status === "cancelled" || status === "returned";
}

/**
 * Normalize what a customer types as their order number: trims,
 * removes spaces, upper-cases, and accepts it with or without a
 * prefix. New orders are ZOMA-…; legacy ZAYY-… numbers stay readable
 * exactly as stored. A bare suffix resolves to the new ZOMA- form.
 * Returns null when it cannot be an order number.
 */
export function normalizeOrderNumberInput(
  value: unknown
): string | null {
  if (typeof value !== "string") return null;
  let normalized = value.trim().toUpperCase().replace(/\s+/g, "");
  if (!normalized) return null;
  if (normalized.startsWith("ZAYY-") || normalized.startsWith("ZOMA-")) {
    // Keep the stored prefix as typed (legacy stays legacy).
  } else if (normalized.startsWith("ZAYY")) {
    normalized = `ZAYY-${normalized.slice(4).replace(/^-/, "")}`;
  } else if (normalized.startsWith("ZOMA")) {
    normalized = `ZOMA-${normalized.slice(4).replace(/^-/, "")}`;
  } else {
    normalized = `ZOMA-${normalized.replace(/^-/, "")}`;
  }
  // Prefix + 6-char suffix for real orders; a little slack for legacy
  // backfilled numbers (ZAYY-LEGACY-…), still strictly bounded.
  if (!/^(ZOMA|ZAYY)-[A-Z0-9][A-Z0-9-]{2,30}$/.test(normalized)) return null;
  return normalized;
}

/**
 * Lookup candidates for a typed order number: the normalized form
 * first, plus the alternate prefix when the customer typed a bare
 * suffix (new ZOMA- orders and legacy ZAYY- orders both resolve).
 * An explicitly prefixed number stays exactly as typed.
 */
export function orderNumberCandidates(value: unknown): string[] {
  const normalized = normalizeOrderNumberInput(value);
  if (!normalized) return [];
  const raw =
    typeof value === "string"
      ? value.trim().toUpperCase().replace(/\s+/g, "")
      : "";
  if (raw.startsWith("ZOMA") || raw.startsWith("ZAYY")) return [normalized];
  const suffix = normalized.replace(/^ZOMA-/, "");
  return [normalized, `ZAYY-${suffix}`];
}

/**
 * Normalize a typed mobile for comparison with the stored checkout phone
 * (11 digits starting 01): strips spaces/dashes/parentheses and folds the
 * +20 / 0020 country-code forms back to the local 01… form.
 */
export function normalizePhoneForTracking(value: unknown): string {
  if (typeof value !== "string") return "";
  let digits = value.replace(/\D/g, "");
  if (digits.startsWith("0020")) digits = digits.slice(4);
  else if (digits.startsWith("20") && digits.length === 12)
    digits = digits.slice(2);
  if (digits.length === 10 && digits.startsWith("1")) digits = `0${digits}`;
  return digits;
}

/** Stored-phone spellings for a normalized 01… mobile. */
export function phoneLookupVariants(phone: string): string[] {
  if (!/^01\d{9}$/.test(phone)) return [];
  return [phone, `+20${phone.slice(1)}`, `20${phone.slice(1)}`, `0020${phone.slice(1)}`];
}
