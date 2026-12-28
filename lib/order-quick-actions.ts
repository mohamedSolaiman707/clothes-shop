// Orders quick-actions phase: the one-tap actions on each admin
// orders row — advance to the logical next fulfillment step, and a
// WhatsApp message to the customer prefilled for the order's status.
//
// The state machine is deliberately tiny and forward-only:
//   بانتظار التأكيد -> قيد التجهيز -> تم الشحن -> تم التوصيل
// Terminal states (تم التوصيل / ملغي / مُرتجع) have NO quick advance,
// and destructive moves (إلغاء / مرتجع) never live in the row — they
// stay in the details panel where the admin chooses them explicitly.
// The actual mutation reuses PATCH /api/orders/[id] (same server
// validation, stock/coupon rules and admin auth as the details page);
// this file only decides WHAT the next step is and what the button
// and the WhatsApp message say.

import {
  fulfillmentStatus,
  type FulfillmentStatus,
} from "./order-status";
import { formatPrice } from "./format";

/** Next fulfillment status for the one-tap button, or null when the
 *  order is in a terminal state (no advance button in the row).
 *  Legacy payment states map through fulfillmentStatus() first, so a
 *  legacy «paid» row (displayed قيد التجهيز) advances to تم الشحن. */
export function nextFulfillmentStatus(
  status: string | null | undefined
): FulfillmentStatus | null {
  switch (fulfillmentStatus(status)) {
    case "pending_confirmation":
      return "preparing";
    case "preparing":
      return "shipped";
    case "shipped":
      return "delivered";
    default:
      return null; // delivered / cancelled / returned — terminal
  }
}

/** Row button label per current status — an ACTION verb, never the
 *  destination state name. «تم الشحن» on a preparing order read as
 *  current state to Mo (2026-12-28 screenshot); status chips keep
 *  state names, buttons keep verbs, never the same wording. */
export const QUICK_ADVANCE_LABELS: Partial<Record<FulfillmentStatus, string>> =
  {
    pending_confirmation: "بدء التجهيز",
    preparing: "شحن الطلب",
    shipped: "تأكيد التوصيل",
  };

export type WhatsAppOrderInfo = {
  orderNumber?: string | null;
  id?: string;
  customerName?: string | null;
  customerPhone?: string | null;
  phone?: string | null;
  status?: string | null;
  total?: number | null;
  paymentMethod?: string | null;
  isPaid?: boolean | null;
};

/** Egyptian mobile -> wa.me international digits (01x… -> 201x…).
 *  Already-international numbers pass through; empty stays empty. */
export function whatsAppDigits(phone: string | null | undefined): string {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("0020")) return digits.slice(2);
  if (digits.startsWith("0")) return `20${digits.slice(1)}`;
  return digits;
}

/**
 * Polite, honest Arabic WhatsApp text for the order's current
 * status. It only states facts already on the order (number, total,
 * COD when that is the method and it is not collected yet) and is
 * prefilled in wa.me so the admin can edit before sending — nothing
 * is ever sent automatically.
 */
export function whatsAppOrderMessage(order: WhatsAppOrderInfo): string {
  const name = order.customerName?.trim();
  const greeting = name ? `أهلًا ${name}،` : "أهلًا بيكي،";
  const number = order.orderNumber || order.id || "";
  const total =
    order.total && order.total > 0 ? formatPrice(order.total) : null;
  const codLine =
    order.paymentMethod !== "online" && !order.isPaid && total
      ? ` الإجمالي ${total} والدفع عند الاستلام.`
      : total
        ? ` الإجمالي ${total}.`
        : "";

  switch (fulfillmentStatus(order.status)) {
    case "pending_confirmation":
      return `${greeting} معاكي ZOMA. بنأكد طلبك رقم ${number}.${codLine} تمام نجهزه للشحن؟`;
    case "preparing":
      return `${greeting} معاكي ZOMA. طلبك رقم ${number} قيد التجهيز وهنشحنه قريب إن شاء الله.${codLine}`;
    case "shipped":
      return `${greeting} معاكي ZOMA. طلبك رقم ${number} اتشحن وفي الطريق ليكي.${codLine} خلي موبايلك قريب منك عشان المندوب يقدر يوصلك.`;
    case "delivered":
      return `${greeting} معاكي ZOMA. نتمنى طلبك رقم ${number} يكون وصل وعجبك. لو احتجتي أي حاجة أو تبديل مقاس، ابعتيلنا هنا.`;
    case "cancelled":
      return `${greeting} معاكي ZOMA بخصوص طلبك رقم ${number}.`;
    case "returned":
      return `${greeting} معاكي ZOMA بخصوص طلبك رقم ${number} والمرتجع بتاعه.`;
    default:
      return `${greeting} معاكي ZOMA بخصوص طلبك رقم ${number}.`;
  }
}

/** wa.me link with the status message prefilled (editable), or null
 *  when the order has no usable phone. */
export function whatsAppOrderHref(order: WhatsAppOrderInfo): string | null {
  const digits = whatsAppDigits(order.customerPhone || order.phone);
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(
    whatsAppOrderMessage(order)
  )}`;
}
