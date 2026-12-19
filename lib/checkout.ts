// Checkout COD phase: shared checkout shapes + validation.
// Used by the checkout page (inline errors) and the order API (the real
// gate — the server re-validates everything and never trusts the client).

export const EGYPTIAN_MOBILE_PATTERN = /^01\d{9}$/;

export function normalizeEgyptianMobile(value: string): string {
  return value.replace(/[\s-]/g, "");
}

export interface CheckoutCustomerInput {
  customerName: string;
  customerPhone: string;
  governorate: string;
  address: string;
  notes?: string;
}

export type CheckoutFieldErrors = Partial<
  Record<keyof CheckoutCustomerInput, string>
>;

/**
 * Field-level Arabic validation shared by client and server.
 * Governorate membership in the fixed list is checked by the caller
 * (it needs lib/governorates); here we only require a value.
 */
export function validateCheckoutCustomer(
  input: CheckoutCustomerInput
): CheckoutFieldErrors {
  const errors: CheckoutFieldErrors = {};

  const name = input.customerName?.trim() ?? "";
  if (name.length < 2) {
    errors.customerName = "اكتب الاسم بالكامل.";
  } else if (name.length > 80) {
    errors.customerName = "الاسم طويل جدًا.";
  }

  const phone = normalizeEgyptianMobile(input.customerPhone ?? "");
  if (!EGYPTIAN_MOBILE_PATTERN.test(phone)) {
    errors.customerPhone =
      "اكتب رقم موبايل مصري صحيح من 11 رقم ويبدأ بـ 01.";
  }

  if (!input.governorate?.trim()) {
    errors.governorate = "اختر المحافظة.";
  }

  const address = input.address?.trim() ?? "";
  if (address.length < 5) {
    errors.address = "اكتب العنوان بالتفصيل (المنطقة والشارع ورقم العمارة).";
  } else if (address.length > 300) {
    errors.address = "العنوان طويل جدًا.";
  }

  if ((input.notes?.trim().length ?? 0) > 500) {
    errors.notes = "الملاحظات طويلة جدًا.";
  }

  return errors;
}

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cod: "الدفع عند الاستلام",
  online: "دفع أونلاين",
};

/** Round money to piasters so stored totals never carry float dust. */
export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export interface OrderTotals {
  discountedSubtotal: number;
  isFreeShipping: boolean;
  shippingCost: number;
  giftWrapFee: number;
  total: number;
}

/**
 * Hardening Group C: the money path as one pure function (unit-tested
 * in test-hardening). Rules, unchanged from the checkout route:
 * discount comes off the goods subtotal; the free-shipping threshold
 * is judged AFTER the discount; shipping is the priced governorate
 * rate unless free shipping applies; total = discounted + shipping.
 * Callers must reject unpriced rates BEFORE calling (shippingPrice
 * here is assumed priced — see isPricedShippingRate).
 */
export function computeOrderTotals(input: {
  subtotal: number;
  discountAmount: number;
  shippingPrice: number;
  freeShippingThreshold: number;
  /** Kids theme: server-read gift wrap fee (0 when not chosen/free).
   *  Added after shipping; never counts toward free-shipping. */
  giftWrapFee?: number;
}): OrderTotals {
  const discountedSubtotal = roundMoney(
    Math.max(0, input.subtotal - Math.max(0, input.discountAmount))
  );
  const isFreeShipping =
    input.freeShippingThreshold > 0 &&
    discountedSubtotal >= input.freeShippingThreshold;
  const shippingCost = isFreeShipping
    ? 0
    : roundMoney(Math.max(0, input.shippingPrice));
  const giftWrapFee = roundMoney(Math.max(0, input.giftWrapFee ?? 0));
  return {
    discountedSubtotal,
    isFreeShipping,
    shippingCost,
    giftWrapFee,
    total: roundMoney(discountedSubtotal + shippingCost + giftWrapFee),
  };
}

// Unambiguous alphabet (no 0/O, 1/I) for human-readable order numbers.
const ORDER_NUMBER_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

/** e.g. ZOMA-7K4P9Q — generated on the server only. Legacy orders
 *  keep their old prefix and stay readable in tracking/admin. */
export function generateOrderNumber(): string {
  let suffix = "";
  const bytes = new Uint8Array(6);
  globalThis.crypto.getRandomValues(bytes);
  for (let i = 0; i < bytes.length; i++) {
    suffix += ORDER_NUMBER_ALPHABET[bytes[i] % ORDER_NUMBER_ALPHABET.length];
  }
  return `ZOMA-${suffix}`;
}

export interface PlacedOrderSummary {
  orderNumber: string;
  // Order-tracking phase: secret tracking-link token, computed on the
  // server at order creation and merged into the checkout response (not
  // by toPlacedOrderSummary — signing needs a server secret). Null when
  // no secret is configured; the /track form still works without it.
  trackingToken?: string | null;
  status: string;
  paymentMethod: string;
  governorate: string;
  subtotal: number;
  shippingCost: number;
  total: number;
  // Coupons phase: snapshot shown on the confirmation page.
  couponCode: string | null;
  discountAmount: number;
  giftWrap: boolean;
  giftWrapFee: number;
  items: Array<{
    productName: string;
    color: string | null;
    size: string | null;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
}

/**
 * The only order shape ever returned to the browser after checkout:
 * enough for the confirmation page, no customer PII echoed back.
 */
export function toPlacedOrderSummary(order: any): PlacedOrderSummary {
  return {
    orderNumber: order.orderNumber,
    status: order.status ?? "pending_confirmation",
    paymentMethod: order.paymentMethod ?? "cod",
    governorate: order.governorate ?? "",
    subtotal: Number(order.subtotal ?? 0),
    shippingCost: Number(order.shippingCost ?? 0),
    total: Number(order.total ?? 0),
    couponCode: order.couponCode ?? null,
    discountAmount: Number(order.discountAmount ?? 0),
    giftWrap: Boolean(order.giftWrap),
    giftWrapFee: Number(order.giftWrapFee ?? 0),
    items: (order.orderItems ?? []).map((item: any) => ({
      productName: item.productName,
      color: item.color ?? null,
      size: item.size ?? null,
      quantity: item.quantity ?? 1,
      unitPrice: Number(item.unitPrice ?? 0),
      lineTotal: roundMoney(
        Number(item.unitPrice ?? 0) * (item.quantity ?? 1)
      ),
    })),
  };
}

/** sessionStorage key holding the just-placed order for /checkout/confirmation. */
export const LAST_ORDER_STORAGE_KEY = "zoma-last-order";
