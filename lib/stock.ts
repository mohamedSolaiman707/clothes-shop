import { db } from "@/lib/db";
import { CartItem } from "@/hooks/use-cart";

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
// Variants are always resolved HERE from (product id + color + size name)
// against the database — a variant id or stock figure sent by the browser
// is never trusted.

export interface StockReservation {
  variantId: string;
  quantity: number;
  productTitle: string;
}

export interface ResolvedCartLine {
  item: CartItem;
  quantity: number;
  /** Server-resolved variant id, or null for legacy products (no variants). */
  variantId: string | null;
}

type ResolveResult =
  | {
      ok: true;
      lines: ResolvedCartLine[];
      /** One entry per distinct variant, quantities aggregated. */
      wanted: StockReservation[];
    }
  | { ok: false; productTitle: string };

/**
 * Resolve every cart line to its database variant (when the product has
 * variants) and aggregate the wanted quantity per variant. A line whose
 * product HAS variants but whose (color, size) no longer resolves fails
 * the whole resolution — selling an untracked variant silently would
 * defeat the guard. Legacy products (no variants at all) carry no stock
 * figure anywhere in the schema, so they resolve to variantId = null and
 * stay outside the guard, exactly as before this phase.
 */
export async function resolveCartLines(
  items: CartItem[]
): Promise<ResolveResult> {
  const productIds = Array.from(new Set(items.map((item) => item.id)));
  const products = await db.product.findMany({
    where: { id: { in: productIds } },
    include: { variants: { include: { size: true } } },
  });
  const productById = new Map<string, any>(
    products.map((product: any) => [product.id, product])
  );

  const lines: ResolvedCartLine[] = [];
  const wantedByVariant = new Map<string, StockReservation>();

  for (const item of items) {
    const quantity = Math.max(1, Math.floor(item.quantity) || 1);
    const product = productById.get(item.id);
    const variants: any[] = product?.variants ?? [];

    let variantId: string | null = null;
    if (variants.length > 0 && item.color) {
      const variant = variants.find(
        (v: any) => v.color === item.color && v.size?.name === item.size
      );
      if (!variant) {
        return { ok: false, productTitle: item.title };
      }
      const resolvedVariantId: string = variant.id;
      variantId = resolvedVariantId;
      const entry = wantedByVariant.get(resolvedVariantId);
      if (entry) {
        entry.quantity += quantity;
      } else {
        wantedByVariant.set(resolvedVariantId, {
          variantId: resolvedVariantId,
          quantity,
          productTitle: item.title,
        });
      }
    }

    lines.push({ item, quantity, variantId });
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
