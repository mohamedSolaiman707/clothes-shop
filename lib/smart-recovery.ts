// Smart-recovery phase («استرجاع السلة والتنبيهات»): pure logic shared
// by the storefront, the admin queue and the unit checks. No DB, no
// secrets, no network here — server-only pieces (HMAC tokens, Prisma)
// live in lib/smart-recovery-server.ts.
//
// FREE-CONSTRAINT HONESTY: there is no WhatsApp Business API and no
// paid email in this store, so NOTHING here sends automatically. The
// system prepares a polite Egyptian-Arabic message + a wa.me link and
// the admin sends it with one tap from their own WhatsApp. The UI and
// the phase report say this plainly; nobody is promised auto-send.

import {
  EGYPTIAN_MOBILE_PATTERN,
  normalizeEgyptianMobile,
  roundMoney,
} from "./checkout";

export { normalizeEgyptianMobile };

export function isValidEgyptianMobile(value: unknown): value is string {
  return (
    typeof value === "string" &&
    EGYPTIAN_MOBILE_PATTERN.test(normalizeEgyptianMobile(value))
  );
}

/** 01012345678 -> 201012345678 (wa.me international format, no +). */
export function whatsappNumberFor(phone: string): string {
  const normalized = normalizeEgyptianMobile(phone);
  return normalized.startsWith("0") ? `20${normalized.slice(1)}` : normalized;
}

/** One-tap WhatsApp link with a prefilled message (admin presses send). */
export function whatsappLink(phone: string, message: string): string {
  return `https://wa.me/${whatsappNumberFor(phone)}?text=${encodeURIComponent(
    message
  )}`;
}

// ---------- Saved cart snapshot ----------

export interface SavedCartLine {
  productId: string;
  title: string;
  color: string | null;
  size: string | null;
  quantity: number;
  unitPrice: number;
  variantId: string | null;
}

export type SavedCartStatus = "pending" | "contacted" | "recovered" | "dismissed";

export const SAVED_CART_STATUSES: SavedCartStatus[] = [
  "pending",
  "contacted",
  "recovered",
  "dismissed",
];

export function isSavedCartStatus(value: unknown): value is SavedCartStatus {
  return (
    typeof value === "string" &&
    (SAVED_CART_STATUSES as string[]).includes(value)
  );
}

/** Stable signature so re-saving the same cart updates one row. */
export function cartSignature(lines: SavedCartLine[]): string {
  return lines
    .map(
      (line) =>
        `${line.productId}|${line.color ?? ""}|${line.size ?? ""}|${line.quantity}`
    )
    .sort()
    .join(";");
}

export function savedCartSubtotal(lines: SavedCartLine[]): number {
  return roundMoney(
    lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0)
  );
}

/** Clean a stored Json snapshot back into typed lines (defensive read). */
export function cleanSavedCartLines(value: unknown): SavedCartLine[] {
  if (!Array.isArray(value)) return [];
  const lines: SavedCartLine[] = [];
  for (const raw of value.slice(0, 50)) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    const productId = typeof item.productId === "string" ? item.productId : "";
    const title = typeof item.title === "string" ? item.title.slice(0, 160) : "";
    const quantity =
      typeof item.quantity === "number" && Number.isFinite(item.quantity)
        ? Math.min(99, Math.max(1, Math.floor(item.quantity)))
        : 1;
    const unitPrice =
      typeof item.unitPrice === "number" && Number.isFinite(item.unitPrice)
        ? Math.max(0, item.unitPrice)
        : 0;
    if (!productId || !title) continue;
    lines.push({
      productId,
      title,
      color: typeof item.color === "string" ? item.color.slice(0, 80) : null,
      size: typeof item.size === "string" ? item.size.slice(0, 40) : null,
      quantity,
      unitPrice,
      variantId: typeof item.variantId === "string" ? item.variantId : null,
    });
  }
  return lines;
}

// ---------- Stock (restock) alerts ----------

export type StockAlertStatus = "waiting" | "sent" | "dismissed";

export function isStockAlertStatus(value: unknown): value is StockAlertStatus {
  return value === "waiting" || value === "sent" || value === "dismissed";
}

/** One subscription per phone+product+color+size — re-subscribing is a no-op. */
export function stockAlertDedupeKey(input: {
  phone: string;
  productId: string;
  color?: string | null;
  size?: string | null;
}): string {
  return [
    normalizeEgyptianMobile(input.phone),
    input.productId,
    (input.color ?? "").trim(),
    (input.size ?? "").trim(),
  ].join("|");
}

/**
 * A waiting subscription becomes «جاهز للإرسال» only when the exact
 * variant the customer asked about genuinely has stock again.
 */
export function isRestockReady(input: {
  status: string;
  variantStock: number | null | undefined;
}): boolean {
  return (
    input.status === "waiting" &&
    typeof input.variantStock === "number" &&
    input.variantStock > 0
  );
}

// ---------- Wishlist price-drop alerts ----------

/**
 * A price drop worth telling the customer about: current selling price
 * is strictly below the price when she saved the piece, and below any
 * price we already notified her about (never nag twice for one drop).
 */
export function isPriceDrop(input: {
  priceAtAdd: number | null | undefined;
  currentPrice: number;
  alertSentPrice?: number | null;
}): boolean {
  const { priceAtAdd, currentPrice, alertSentPrice } = input;
  if (typeof priceAtAdd !== "number" || !(priceAtAdd > 0)) return false;
  if (!(currentPrice > 0) || currentPrice >= priceAtAdd) return false;
  if (
    typeof alertSentPrice === "number" &&
    alertSentPrice > 0 &&
    currentPrice >= alertSentPrice
  )
    return false;
  return true;
}

export function priceDropPercent(priceAtAdd: number, currentPrice: number): number {
  if (!(priceAtAdd > 0) || currentPrice >= priceAtAdd) return 0;
  return Math.round(((priceAtAdd - currentPrice) / priceAtAdd) * 100);
}

// ---------- Messages (polite Egyptian Arabic, honest, opt-out line) ----------

const OPT_OUT_LINE = "لو مش عايز توصلك تنبيهات مننا تاني، رد بـ «إيقاف» وهنوقفها فورًا.";

function firstName(name?: string | null): string {
  const clean = (name ?? "").trim().split(/\s+/)[0];
  return clean ? ` ${clean}` : "";
}

export function buildCartRecoveryMessage(input: {
  customerName?: string | null;
  lines: SavedCartLine[];
  subtotal: number;
  recoveryUrl: string;
  storeName: string;
}): string {
  const items = input.lines
    .map((line) => {
      const variant = [line.color, line.size].filter(Boolean).join(" / ");
      return `• ${line.title}${variant ? ` (${variant})` : ""}${
        line.quantity > 1 ? ` × ${line.quantity}` : ""
      }`;
    })
    .join("\n");
  return [
    `أهلًا بيكي${firstName(input.customerName)}، معاكي ${input.storeName} 👋`,
    `لاحظنا إن سلة الشراء اتسابت من غير إتمام الطلب، فحفظناها زي ما هي:`,
    items,
    `الإجمالي قبل الشحن: ${input.subtotal.toLocaleString("ar-EG")} ج.م`,
    `تقدر تكمّل طلبك من هنا في دقيقة: ${input.recoveryUrl}`,
    `والدفع عند الاستلام زي ما هو. لو محتاج أي مساعدة في المقاس أو الطلب، رد علينا هنا.`,
    OPT_OUT_LINE,
  ].join("\n");
}

export function buildRestockMessage(input: {
  productTitle: string;
  color?: string | null;
  size?: string | null;
  productUrl: string;
  storeName: string;
}): string {
  const variant = [input.color, input.size ? `مقاس ${input.size}` : null]
    .filter(Boolean)
    .join(" / ");
  return [
    `أهلًا بيكي، معاكي ${input.storeName} 👋`,
    `طلبتي نعلمك لما «${input.productTitle}»${variant ? ` (${variant})` : ""} يرجع، وهو متوفر دلوقتي.`,
    `تقدر تطلبيه من هنا: ${input.productUrl}`,
    `الكميات على حسب المتاح في الموقع وقت الطلب. لو محتاج مساعدة رد علينا هنا.`,
    OPT_OUT_LINE,
  ].join("\n");
}

export function buildPriceDropMessage(input: {
  productTitle: string;
  priceAtAdd: number;
  currentPrice: number;
  productUrl: string;
  storeName: string;
}): string {
  return [
    `أهلًا بيكي، معاكي ${input.storeName} 👋`,
    `القطعة اللي حفظتيها في المفضلة «${input.productTitle}» سعرها نزل من ${input.priceAtAdd.toLocaleString(
      "ar-EG"
    )} لـ ${input.currentPrice.toLocaleString("ar-EG")} ج.م.`,
    `تقدر تشوفها وتطلبها من هنا: ${input.productUrl}`,
    OPT_OUT_LINE,
  ].join("\n");
}

// ---------- Recovery restore matching (recover-fix phase) ----------
//
// Mo's live bug: a product with 5 pieces in stock sent the customer to
// a «القطع دي خلصت» dead-end. Two causes, both handled here:
//  1. Exact string matching — saved color/size vs variant color/size
//     differed only by whitespace/case, or the saved color was
//     null/«Default» while the variant carries a real name (or the
//     reverse). The piece existed; the strings didn't line up.
//  2. The exact color+size variant genuinely sold out while other
//     sizes/colors of the SAME product still have stock. That is not
//     «خلصت» — the customer picks an available alternative in one tap.

export interface RecoverableVariant {
  id?: string;
  color: string;
  size?: { name: string } | null;
  sizeName?: string | null;
  stock: number;
  price?: number | null;
}

export function variantSizeName(variant: RecoverableVariant): string {
  return variant.size?.name ?? variant.sizeName ?? "";
}

/** Trim + collapse spaces + case-fold, for color/size comparison. */
export function normalizeVariantLabel(value: string | null | undefined): string {
  return (value ?? "").trim().replace(/\s+/g, " ").toLowerCase();
}

const SIZE_ALIASES: Record<string, string> = {
  "2XL": "XXL",
  "3XL": "XXXL",
  "4XL": "XXXXL",
  "5XL": "XXXXXL",
};

/**
 * Canonical size key: «2xl» / «2 XL» / «XXL» are the same size.
 * ML deliberately stays ML (it is its own Egyptian market size,
 * not M or L).
 */
export function normalizeSizeLabel(value: string | null | undefined): string {
  const compact = (value ?? "").trim().replace(/\s+/g, "").toUpperCase();
  return SIZE_ALIASES[compact] ?? compact;
}

/** Null/empty/«Default» all mean «no real color was chosen». */
export function isUnspecifiedColor(value: string | null | undefined): boolean {
  const key = normalizeVariantLabel(value);
  return key === "" || key === "default";
}

function colorMatches(
  variantColor: string,
  savedColor: string | null | undefined,
  soleVariantColor: string | null
): boolean {
  if (isUnspecifiedColor(savedColor)) {
    // Saved line carries no color: it matches the product's only
    // color, or an unspecified-color variant — never a guess among
    // several real colors.
    return (
      isUnspecifiedColor(variantColor) ||
      (soleVariantColor !== null &&
        normalizeVariantLabel(variantColor) ===
          normalizeVariantLabel(soleVariantColor))
    );
  }
  if (isUnspecifiedColor(variantColor)) {
    // Variant has no real color but the saved line names one: only
    // forgiven when it is the product's sole color (size-only product
    // whose snapshot picked up a display color).
    return (
      soleVariantColor !== null &&
      isUnspecifiedColor(soleVariantColor)
    );
  }
  return (
    normalizeVariantLabel(variantColor) ===
    normalizeVariantLabel(savedColor)
  );
}

/**
 * Find the variant a saved line refers to, tolerating whitespace/case,
 * size aliases (2XL=XXL) and null/Default color on either side.
 * Returns the variant regardless of stock (caller checks stock), or
 * undefined when no variant corresponds to the saved combination.
 */
export function matchRecoveredVariant<T extends RecoverableVariant>(
  variants: T[] | null | undefined,
  savedColor: string | null | undefined,
  savedSize: string | null | undefined
): T | undefined {
  if (!variants || variants.length === 0) return undefined;
  const distinctColors = Array.from(
    new Set(variants.map((v) => normalizeVariantLabel(v.color)))
  );
  const soleVariantColor =
    distinctColors.length === 1 ? variants[0].color : null;
  const sizeKey = normalizeSizeLabel(savedSize);

  const colorOk = variants.filter((v) =>
    colorMatches(v.color, savedColor, soleVariantColor)
  );
  if (colorOk.length === 0) return undefined;
  if (!sizeKey) {
    // No saved size: only unambiguous when one variant fits the color.
    return colorOk.length === 1 ? colorOk[0] : undefined;
  }
  return colorOk.find(
    (v) => normalizeSizeLabel(variantSizeName(v)) === sizeKey
  );
}

/** In-stock color+size combinations of a product, deduped, for the
 *  «اختاري بديل متاح» picker. Same color first, then the rest. */
export function availableVariantOptions<T extends RecoverableVariant>(
  variants: T[] | null | undefined,
  savedColor?: string | null
): T[] {
  if (!variants) return [];
  const seen = new Set<string>();
  const options: T[] = [];
  for (const variant of variants) {
    if (!(variant.stock > 0)) continue;
    const key = `${normalizeVariantLabel(variant.color)}|${normalizeSizeLabel(
      variantSizeName(variant)
    )}`;
    if (seen.has(key)) continue;
    seen.add(key);
    options.push(variant);
  }
  const savedKey = normalizeVariantLabel(savedColor);
  return options.sort((a, b) => {
    const aSame = normalizeVariantLabel(a.color) === savedKey ? 0 : 1;
    const bSame = normalizeVariantLabel(b.color) === savedKey ? 0 : 1;
    return aSame - bSame;
  });
}

export type RecoveredItemState =
  | "ready" // exact variant in stock (or legacy product, no variants)
  | "alternative" // exact variant gone/sold out, other variants in stock
  | "unavailable"; // product exists but nothing purchasable at all

export function classifyRecoveredItem<T extends RecoverableVariant>(
  variants: T[] | null | undefined,
  savedColor: string | null | undefined,
  savedSize: string | null | undefined
): { state: RecoveredItemState; variant?: T; alternatives: T[] } {
  if (!variants || variants.length === 0) {
    return { state: "ready", alternatives: [] };
  }
  const variant = matchRecoveredVariant(variants, savedColor, savedSize);
  if (variant && variant.stock > 0) {
    return { state: "ready", variant, alternatives: [] };
  }
  const alternatives = availableVariantOptions(variants, savedColor);
  if (alternatives.length > 0) {
    return { state: "alternative", variant, alternatives };
  }
  return { state: "unavailable", variant, alternatives: [] };
}

// ---------- Age label for the admin queue ----------

export function ageLabel(createdAt: Date | string, now: Date = new Date()): string {
  const then = createdAt instanceof Date ? createdAt : new Date(createdAt);
  const minutes = Math.max(0, Math.floor((now.getTime() - then.getTime()) / 60000));
  if (minutes < 60) return minutes <= 1 ? "من دقيقة" : `من ${minutes} دقيقة`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? "من ساعة" : `من ${hours} ساعة`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "من يوم" : `من ${days} يوم`;
}

/** Recovery links live 14 days from the last save/contact update. */
export const RECOVERY_LINK_TTL_DAYS = 14;
export function isRecoveryExpired(
  updatedAt: Date | string,
  now: Date = new Date()
): boolean {
  const at = new Date(updatedAt).getTime();
  if (Number.isNaN(at)) return true;
  return now.getTime() - at > RECOVERY_LINK_TTL_DAYS * 24 * 60 * 60 * 1000;
}
