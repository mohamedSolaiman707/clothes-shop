// Phase 1 (data-model preparation only): order lifecycle constants for the
// online-only store. Mirrors the OrderStatus enum in prisma/schema.prisma.
// No admin screens use these yet — they are here so later phases (payments,
// admin order management) share one source of truth.
//
// Flow: pending_payment -> paid -> preparing -> shipped -> delivered
// Side states: cancelled / returned.
// Cash-on-delivery orders start at pending_confirmation instead.
export const ORDER_STATUSES = [
  "pending_confirmation",
  "pending_payment",
  "paid",
  "preparing",
  "shipped",
  "delivered",
  "cancelled",
  "returned",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending_confirmation: "Pending confirmation",
  pending_payment: "Pending payment",
  paid: "Paid",
  preparing: "Preparing",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
  returned: "Returned",
};
