import { db } from "@/lib/db";
import { DEFAULT_COLOR, effectivePrice } from "@/lib/variants";

// Stock-guard phase: server-side variant stock reservation.
//
// Why this exists: the cart caps quantities in the browser only, so two
// customers could both check out the last piece of a (color x size)
// variant, and nothing ever decremented stock after an order.
//
// Mechanism: every decrement is a SINGLE conditional update —
//   updateMany({ where: { id, stock: { gte: qty } },
//                data:  { stock: { decrement: qty } } })
// A single-document update in MongoDB is atomic, so when two requests
// race for the last piece exactly one of them matches (count === 1) and
// the other matches nothing (count === 0) and is rejected. No locks, no
// read-then-write window.
//
// Checkout COD phase: resolution now starts from identifiers only
// (product id + color + size + quantity). Product title, variant and
// unit price all come from the database here — nothing price- or
// title-shaped sent by the browser is ever trusted (AGENTS.md rule 3).

export interface StockReservation {
  variantId: string;
  quantity: number;
  productTitle: string;
}

/** The only per-item data checkout accepts from the browser. */
export interface CheckoutItemInput {
  productId: string;
  color?: string | null;
  size?: string | null;
  quantity: number;
}

export interface ResolvedCartLine {
  productId: string;
  productTitle: string;
  quantity: number;
  color: string | null;
  size: string | null;
  /** Server-resolved variant id, or null for legacy products (no variants). */
  variantId: string | null;
  /** Server-computed unit price (variant override / discount / base). */
  unitPrice: number;
}

type ResolveResult =
  | {
      ok: true;
      lines: ResolvedCartLine[];
      /** One entry per distinct variant, quantities aggregated. */
      wanted: StockReservation[];
    }
  | { ok: false; status: number; error: string; productTitle?: string };

/**
 * Resolve every checkout line against the database and aggregate the
 * wanted quantity per variant.
 *
 * - Unknown product -> 400 (the cart is stale/tampered).
 * - Product WITH variants: color+size must resolve to a real variant.
 *   A missing color is only forgiven when the product has exactly one
 *   variant color (the implicit size-only "Default" case). An
 *   unresolvable combination -> 409 naming the product, because selling
 *   an untracked variant silently would defeat the guard.
 * - Legacy product (no variants at all): no stock figure exists anywhere
 *   in the schema, so it stays outside the guard exactly as before, but
 *   its size is still validated against the product's declared sizes.
 */
export async function resolveCartLines(
  items: CheckoutItemInput[]
): Promise<ResolveResult> {
  const productIds = Array.from(new Set(items.map((item) => item.productId)));
  const products = await db.product.findMany({
    where: { id: { in: productIds } },
    include: {
      variants: { include: { size: true } },
      productSizes: { include: { size: true } },
    },
  });
  const productById = new Map<string, any>(
    products.map((product: any) => [product.id, product])
  );

  const lines: ResolvedCartLine[] = [];
  const wantedByVariant = new Map<string, StockReservation>();

  for (const item of items) {
    const product = productById.get(item.productId);
    // Hardening: archived products cannot be ordered (stale cart).
    if (!product || product.archivedAt) {
      return {
        ok: false,
        status: 400,
        error:
          "فيه منتج في سلتك لم يعد متاحًا. راجع السلة وحاول مرة أخرى.",
      };
    }

    const quantity = item.quantity;
    const variants: any[] = product.variants ?? [];
    let variant: any = null;
    let color: string | null = item.color?.trim() || null;
    let size: string | null = item.size?.trim() || null;

    if (variants.length > 0) {
      const variantColors = Array.from(
        new Set(variants.map((v: any) => v.color as string))
      );
      if (!color && variantColors.length === 1) {
        color = variantColors[0];
      }
      if (!color || !size) {
        return {
          ok: false,
          status: 400,
          error: `اختر ${!color ? "اللون" : "المقاس"} لمنتج «${product.title}» قبل إتمام الطلب.`,
          productTitle: product.title,
        };
      }
      variant = variants.find(
        (v: any) => v.color === color && v.size?.name === size
      );
      if (!variant) {
        return {
          ok: false,
          status: 409,
          error: stockConflictMessage(product.title),
          productTitle: product.title,
        };
      }
      const entry = wantedByVariant.get(variant.id);
      if (entry) {
        entry.quantity += quantity;
      } else {
        wantedByVariant.set(variant.id, {
          variantId: variant.id,
          quantity,
          productTitle: product.title,
        });
      }
    } else {
      const declaredSizes: string[] = (product.productSizes ?? [])
        .map((ps: any) => ps.size?.name ?? ps.name)
        .filter(Boolean);
      if (declaredSizes.length > 0 && (!size || !declaredSizes.includes(size))) {
        return {
          ok: false,
          status: 400,
          error: `اختر مقاسًا متاحًا لمنتج «${product.title}» قبل إتمام الطلب.`,
          productTitle: product.title,
        };
      }
      // Legacy products carry no variant color; never store a color the
      // product does not declare.
      const declaredColors: string[] = product.colors ?? [];
      if (!color || !declaredColors.includes(color)) color = null;
    }

    lines.push({
      productId: product.id,
      productTitle: product.title,
      quantity,
      color: color === DEFAULT_COLOR ? null : color,
      size,
      variantId: variant?.id ?? null,
      unitPrice: effectivePrice(product, variant),
    });
  }

  return { ok: true, lines, wanted: Array.from(wantedByVariant.values()) };
}

/**
 * Atomically take every wanted reservation. All-or-nothing: if any single
 * conditional update matches nothing (not enough stock), every decrement
 * already made in this call is incremented back before returning.
 */
export async function tryDecrementStock(
  wanted: StockReservation[]
): Promise<{ ok: true } | { ok: false; productTitle: string }> {
  const done: StockReservation[] = [];
  for (const entry of wanted) {
    const result = await db.productVariant.updateMany({
      where: { id: entry.variantId, stock: { gte: entry.quantity } },
      data: { stock: { decrement: entry.quantity } },
    });
    if (result.count !== 1) {
      await releaseStock(done);
      return { ok: false, productTitle: entry.productTitle };
    }
    done.push(entry);
  }
  return { ok: true };
}

/** Return previously taken reservations to stock (compensation / cancel). */
export async function releaseStock(
  reservations: StockReservation[]
): Promise<void> {
  for (const entry of reservations) {
    try {
      await db.productVariant.update({
        where: { id: entry.variantId },
        data: { stock: { increment: entry.quantity } },
      });
    } catch (error) {
      // The variant may have been deleted after the order was placed;
      // there is nothing to restore into, and one missing variant must
      // not block restoring the rest.
      console.error(
        `Failed to restore stock for variant ${entry.variantId}:`,
        error
      );
    }
  }
}

/** Build reservation entries from stored order items (cancel / re-activate). */
export function reservationsFromOrderItems(
  orderItems: Array<{
    variantId: string | null;
    quantity: number;
    productName: string;
  }>
): StockReservation[] {
  const byVariant = new Map<string, StockReservation>();
  for (const item of orderItems) {
    if (!item.variantId) continue;
    const quantity = Math.max(1, Math.floor(item.quantity) || 1);
    const entry = byVariant.get(item.variantId);
    if (entry) {
      entry.quantity += quantity;
    } else {
      byVariant.set(item.variantId, {
        variantId: item.variantId,
        quantity,
        productTitle: item.productName,
      });
    }
  }
  return Array.from(byVariant.values());
}

/** Arabic customer-facing message for a stock conflict (HTTP 409). */
export function stockConflictMessage(productTitle: string): string {
  return `للأسف، منتج «${productTitle}» نفدت كميته المتاحة من لحظات. راجع سلتك وحاول مرة أخرى.`;
}
