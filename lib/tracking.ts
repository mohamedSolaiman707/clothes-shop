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
  /** Fit Engine: this order's size-exchange requests (status only). */
  exchangeRequests: PublicExchangeRequest[];
}

export function toTrackingPayload(order: any): TrackingPayload {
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

/** Phone-only lookup result: deliberately masked. Knowing a phone
 * number alone must never reveal items, totals, address or the full
 * order number — only that recent orders exist and their status. */
export interface MaskedTrackingPayload {
  maskedOrderNumber: string;
  status: FulfillmentStatus;
  createdAt: string;
  statusChangedAt: string | null;
  itemCount: number;
}

export function maskOrderNumber(orderNumber: string): string {
  const [prefix, ...rest] = orderNumber.split("-");
  const suffix = rest.join("-");
  if (suffix.length <= 2) return `${prefix}-••`;
  return `${prefix}-••••${suffix.slice(-2)}`;
}

export function toMaskedTrackingPayload(order: any): MaskedTrackingPayload {
  return {
    maskedOrderNumber: maskOrderNumber(String(order.orderNumber ?? "")),
    status: fulfillmentStatus(order.status),
    createdAt: new Date(order.createdAt).toISOString(),
    statusChangedAt: order.statusChangedAt
      ? new Date(order.statusChangedAt).toISOString()
      : null,
    itemCount: (order.orderItems ?? []).reduce(
      (sum: number, item: any) => sum + (item.quantity ?? 1),
      0
    ),
  };
}

/** Stored-phone spellings for a normalized 01… mobile. */
export function phoneLookupVariants(phone: string): string[] {
  if (!/^01\d{9}$/.test(phone)) return [];
  return [phone, `+20${phone.slice(1)}`, `20${phone.slice(1)}`, `0020${phone.slice(1)}`];
}
