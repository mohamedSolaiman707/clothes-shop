// Fit Engine phase: pure, client-safe size-exchange («بدّل المقاس»)
// logic — statuses, labels and input validation. Server ownership
// checks live in app/api/exchange-requests/route.ts.
//
// STOCK RULE: creating/approving an exchange request NEVER mutates
// variant stock. It records the customer's ask and the admin's
// decision; the physical swap (and any manual stock adjustment) is
// handled by the admin outside this flow, so a request can never
// silently reserve or release inventory.

export type ExchangeStatus = "pending" | "approved" | "rejected" | "done";

export const EXCHANGE_STATUSES: ExchangeStatus[] = [
  "pending",
  "approved",
  "rejected",
  "done",
];

export const EXCHANGE_STATUS_LABELS: Record<ExchangeStatus, string> = {
  pending: "بانتظار المراجعة",
  approved: "اتقبل — هنبدّل المقاس",
  rejected: "اترفض",
  done: "تم التبديل",
};

export const EXCHANGE_STATUS_BADGE_CLASSES: Record<ExchangeStatus, string> = {
  pending: "bg-amber-100 text-amber-900 border-amber-300",
  approved: "bg-green-100 text-green-800 border-green-300",
  rejected: "bg-red-100 text-red-800 border-red-300",
  done: "bg-neutral-800 text-white border-neutral-800",
};

/** Store policy window for size exchange, from delivery. */
export const EXCHANGE_WINDOW_DAYS = 14;

export function isExchangeStatus(value: unknown): value is ExchangeStatus {
  return (
    value === "pending" ||
    value === "approved" ||
    value === "rejected" ||
    value === "done"
  );
}

export interface PublicExchangeRequest {
  id: string;
  orderItemId: string;
  toSize: string;
  status: ExchangeStatus;
  createdAt: string;
}

export interface ExchangeRequestInput {
  orderItemId: string;
  toSize: string;
  note: string | null;
}

export function validateExchangeRequestInput(
  body: unknown
):
  | { ok: true; data: ExchangeRequestInput }
  | { ok: false; error: string } {
  const raw = (body ?? {}) as Record<string, unknown>;
  const orderItemId =
    typeof raw.orderItemId === "string" ? raw.orderItemId.trim() : "";
  if (!orderItemId || orderItemId.length > 64) {
    return { ok: false, error: "اختار القطعة اللي عايز تبدّل مقاسها." };
  }
  const toSize = typeof raw.toSize === "string" ? raw.toSize.trim() : "";
  if (!toSize || toSize.length > 20) {
    return { ok: false, error: "اختار المقاس اللي عايز تبدّل ليه." };
  }
  const noteRaw = typeof raw.note === "string" ? raw.note.trim() : "";
  if (noteRaw.length > 500) {
    return { ok: false, error: "الملاحظة طويلة جدًا (500 حرف بالكتير)." };
  }
  return { ok: true, data: { orderItemId, toSize, note: noteRaw || null } };
}

/**
 * Whether an order may still file an exchange: delivered only, within
 * the policy window from when it was marked delivered
 * (statusChangedAt; legacy orders without it fall back to createdAt).
 */
export function canRequestExchange(
  order: { status?: string | null; statusChangedAt?: unknown; createdAt?: unknown },
  now: Date = new Date()
): { ok: true } | { ok: false; error: string } {
  if (order.status !== "delivered") {
    return {
      ok: false,
      error: "تبديل المقاس متاح بعد استلام الطلب — طلبك لسه موصلش.",
    };
  }
  const deliveredAt = new Date(
    (order.statusChangedAt as string) ?? (order.createdAt as string) ?? ""
  );
  if (!Number.isNaN(deliveredAt.getTime())) {
    const ageMs = now.getTime() - deliveredAt.getTime();
    if (ageMs > EXCHANGE_WINDOW_DAYS * 24 * 60 * 60 * 1000) {
      return {
        ok: false,
        error: `عدّى أكتر من ${EXCHANGE_WINDOW_DAYS} يوم على الاستلام — كلمنا واتساب وهنشوف نقدر نساعدك إزاي.`,
      };
    }
  }
  return { ok: true };
}
