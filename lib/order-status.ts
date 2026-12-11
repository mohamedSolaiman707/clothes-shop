// Order lifecycle constants — single source of truth for every surface
// (admin orders, «طلباتي», tracking). Mirrors the OrderStatus enum in
// prisma/schema.prisma.
//
// Order-status cleanup phase: PAYMENT and FULFILLMENT are separate axes.
// The enum still contains the legacy payment states (pending_payment /
// paid, inherited from the Stripe template) because old orders carry
// them, but they are no longer selectable anywhere:
//   - Fulfillment (what the admin sets, what tracking shows):
//     pending_confirmation -> preparing -> shipped -> delivered,
//     side states cancelled / returned.
//   - Payment (separate): Order.isPaid + Order.paymentMethod. COD
//     collection is marked by toggling isPaid; online payment will set
//     isPaid only from the verified Paymob webhook (AGENTS.md rule 4).
// Legacy orders stored in a payment state are DISPLAYED mapped to their
// fulfillment equivalent (paid -> preparing, pending_payment ->
// pending_confirmation) via fulfillmentStatus() below — their stored
// data is never mutated by display code.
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

/** Fulfillment states — the only statuses an admin can set or filter by. */
export const FULFILLMENT_STATUSES = [
  "pending_confirmation",
  "preparing",
  "shipped",
  "delivered",
  "cancelled",
  "returned",
] as const;

export type FulfillmentStatus = (typeof FULFILLMENT_STATUSES)[number];

/** Legacy payment states still present in the enum / old rows. */
export const PAYMENT_STATUSES = ["pending_payment", "paid"] as const;

export function isPaymentStatus(status: unknown): boolean {
  return (PAYMENT_STATUSES as readonly string[]).includes(status as string);
}

export function isFulfillmentStatus(
  status: unknown
): status is FulfillmentStatus {
  return (FULFILLMENT_STATUSES as readonly string[]).includes(
    status as string
  );
}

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

export const FULFILLMENT_STATUS_LABELS: Record<FulfillmentStatus, string> = {
  pending_confirmation: "بانتظار التأكيد",
  preparing: "قيد التجهيز",
  shipped: "تم الشحن",
  delivered: "تم التوصيل",
  cancelled: "ملغي",
  returned: "مُرتجع",
};

/** Raw stored status, normalized: unknown/null (pre-status legacy rows)
 * read as pending_payment, the schema default. Internal use (stock
 * logic); display code should use fulfillmentStatus(). */
export function effectiveOrderStatus(
  status: string | null | undefined
): OrderStatus {
  return (ORDER_STATUSES as readonly string[]).includes(status ?? "")
    ? (status as OrderStatus)
    : "pending_payment";
}

/**
 * The fulfillment status to DISPLAY for any stored status — the one
 * shared mapping every surface uses so admin, «طلباتي» and tracking can
 * never disagree. Legacy payment states map to their fulfillment
 * equivalent; unknown/null rows display as بانتظار التأكيد.
 */
export function fulfillmentStatus(
  status: string | null | undefined
): FulfillmentStatus {
  switch (status) {
    case "paid":
      return "preparing";
    case "preparing":
    case "shipped":
    case "delivered":
    case "cancelled":
    case "returned":
      return status;
    case "pending_confirmation":
    case "pending_payment":
    default:
      return "pending_confirmation";
  }
}

/**
 * Whether the order's money is collected. isPaid is the source of
 * truth; a legacy row still stored as status="paid" also counts as
 * paid so its payment badge stays accurate even if isPaid was never
 * backfilled on it.
 */
export function isOrderPaid(order: {
  isPaid?: boolean | null;
  status?: string | null;
}): boolean {
  return Boolean(order.isPaid) || order.status === "paid";
}

/**
 * Customer-facing payment line, e.g. «مدفوع» / «الدفع عند الاستلام» /
 * «بانتظار الدفع» (online, not yet paid). Payment method labels live in
 * lib/checkout.ts; this is the collected/not-collected axis.
 */
export function paymentStateLabel(order: {
  isPaid?: boolean | null;
  status?: string | null;
  paymentMethod?: string | null;
}): string {
  if (isOrderPaid(order)) return "مدفوع";
  return order.paymentMethod === "online"
    ? "بانتظار الدفع"
    : "الدفع عند الاستلام";
}

/** Badge classes per fulfillment status — shared by admin and «طلباتي». */
export const FULFILLMENT_STATUS_BADGE_CLASSES: Record<
  FulfillmentStatus,
  string
> = {
  pending_confirmation: "bg-amber-100 text-amber-800 border-amber-300",
  preparing: "bg-blue-100 text-blue-800 border-blue-300",
  shipped: "bg-violet-100 text-violet-800 border-violet-300",
  delivered: "bg-emerald-100 text-emerald-800 border-emerald-300",
  cancelled: "bg-red-100 text-red-800 border-red-300",
  returned: "bg-orange-100 text-orange-800 border-orange-300",
};

/** @deprecated Use FULFILLMENT_STATUS_BADGE_CLASSES with
 * fulfillmentStatus(); kept only so nothing breaks mid-migration. */
export const ORDER_STATUS_BADGE_CLASSES: Record<OrderStatus, string> = {
  ...FULFILLMENT_STATUS_BADGE_CLASSES,
  pending_payment: "bg-gray-100 text-gray-700 border-gray-300",
  paid: "bg-green-100 text-green-800 border-green-300",
};
