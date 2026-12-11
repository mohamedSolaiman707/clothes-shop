// Order-tracking phase: shared (client-safe) tracking shapes + helpers.
// The secret-token signing lives in lib/tracking-token.ts (server only);
// everything here is pure and safe to import from client components.

import { roundMoney } from "@/lib/checkout";
import { effectiveOrderStatus, type OrderStatus } from "@/lib/order-status";

/**
 * The only order shape ever shown on a tracking page (link or form):
 * status, items and totals — NO customer name, phone or address.
 * Governorate is the most specific location detail exposed.
 */
export interface TrackingPayload {
  orderNumber: string;
  status: OrderStatus;
  paymentMethod: string;
  governorate: string;
  subtotal: number;
  shippingCost: number;
  total: number;
  createdAt: string;
  items: Array<{
    productName: string;
    color: string | null;
    size: string | null;
    quantity: number;
    lineTotal: number;
  }>;
}

export function toTrackingPayload(order: any): TrackingPayload {
  return {
    orderNumber: order.orderNumber,
    status: effectiveOrderStatus(order.status),
    paymentMethod: order.paymentMethod ?? "cod",
    governorate: order.governorate ?? "",
    subtotal: Number(order.subtotal ?? 0),
    shippingCost: Number(order.shippingCost ?? 0),
    total: Number(order.total ?? 0),
    createdAt: new Date(order.createdAt).toISOString(),
    items: (order.orderItems ?? []).map((item: any) => ({
      productName: item.productName,
      color: item.color ?? null,
      size: item.size ?? null,
      quantity: item.quantity ?? 1,
      lineTotal: roundMoney(
        Number(item.unitPrice ?? 0) * (item.quantity ?? 1)
      ),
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
 * Which timeline step a status sits on. pending_payment (legacy/online)
 * shares the first step, paid (online, confirmed) the second — the exact
 * status label is always shown separately, so nothing is misrepresented.
 * Returns -1 for terminal side states (cancelled / returned).
 */
export function trackingStepIndex(status: OrderStatus): number {
  switch (status) {
    case "pending_confirmation":
    case "pending_payment":
      return 0;
    case "paid":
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

export function isTerminalTrackingStatus(status: OrderStatus): boolean {
  return status === "cancelled" || status === "returned";
}

/**
 * Normalize what a customer types as their order number: trims, removes
 * spaces, upper-cases, and accepts it with or without the ZAYY- prefix
 * (e.g. "7k4p9q", "zayy-7k4p9q" and "ZAYY-7K4P9Q" all match the stored
 * "ZAYY-7K4P9Q"). Returns null when it cannot be an order number.
 */
export function normalizeOrderNumberInput(
  value: unknown
): string | null {
  if (typeof value !== "string") return null;
  let normalized = value.trim().toUpperCase().replace(/\s+/g, "");
  if (!normalized) return null;
  if (!normalized.startsWith("ZAYY-")) {
    normalized = `ZAYY-${normalized.replace(/^ZAYY/, "").replace(/^-/, "")}`;
  }
  // ZAYY- + 6-char suffix for real orders; a little slack for legacy
  // backfilled numbers (ZAYY-LEGACY-…), still strictly bounded.
  if (!/^ZAYY-[A-Z0-9][A-Z0-9-]{2,30}$/.test(normalized)) return null;
  return normalized;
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
