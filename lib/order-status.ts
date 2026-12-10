// Phase 1 (data-model preparation only): order lifecycle constants for the
// online-only store. Mirrors the OrderStatus enum in prisma/schema.prisma.
// Phase 4: the admin orders screens consume these, and the labels are
// Arabic (Phase 2 localization) — this file stays the single source of
// truth for statuses everywhere.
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
  pending_confirmation: "بانتظار التأكيد",
  pending_payment: "بانتظار الدفع",
  paid: "مدفوع",
  preparing: "قيد التجهيز",
  shipped: "تم الشحن",
  delivered: "تم التوصيل",
  cancelled: "ملغي",
  returned: "مُرتجع",
};

/** Orders stored before the status field existed have no status; they are
 * displayed (and filtered) as pending_payment, the schema default. */
export function effectiveOrderStatus(
  status: string | null | undefined
): OrderStatus {
  return (ORDER_STATUSES as readonly string[]).includes(status ?? "")
    ? (status as OrderStatus)
    : "pending_payment";
}

/** Badge classes per status — shared by admin orders and «طلباتي». */
export const ORDER_STATUS_BADGE_CLASSES: Record<OrderStatus, string> = {
  pending_confirmation: "bg-amber-100 text-amber-800 border-amber-300",
  pending_payment: "bg-gray-100 text-gray-700 border-gray-300",
  paid: "bg-green-100 text-green-800 border-green-300",
  preparing: "bg-blue-100 text-blue-800 border-blue-300",
  shipped: "bg-violet-100 text-violet-800 border-violet-300",
  delivered: "bg-emerald-100 text-emerald-800 border-emerald-300",
  cancelled: "bg-red-100 text-red-800 border-red-300",
  returned: "bg-orange-100 text-orange-800 border-orange-300",
};
