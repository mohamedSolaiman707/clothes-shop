// Fit Engine phase: SERVER-ONLY size-exchange data layer.
// Never import from a client component (pulls Prisma + secrets).
//
// TRUST BOUNDARY (same as reviews): an exchange request can only be
// filed for a DELIVERED order line, by that order's owner — signed-in
// Clerk userId matches order.userId, OR the signed tracking-link token
// for that exact order number, OR the tracking form's order-number +
// mobile pair re-verified here. Product/from-size snapshots are derived
// from the order line on the server; the browser only chooses toSize,
// which is validated against the product's current sizes.
//
// STOCK RULE: nothing here touches variant stock — see lib/exchange.ts.

import { auth } from "@clerk/nextjs/server";

import { db } from "@/lib/db";
import {
  canRequestExchange,
  type ExchangeRequestInput,
  type ExchangeStatus,
  type PublicExchangeRequest,
} from "@/lib/exchange";
import { normalizeFitSizeLabel, sortFitSizes } from "@/lib/fit-engine";
import {
  normalizeOrderNumberInput,
  normalizePhoneForTracking,
} from "@/lib/tracking";
import { verifyTrackingToken } from "@/lib/tracking-token";

// NOTE: stub Prisma client in the build VM predates ExchangeRequest
// (prisma generate runs on Mo's machine) — typed delegate view, same
// pattern as app/api/profile.
export interface ExchangeRequestRow {
  id: string;
  orderId: string;
  orderItemId: string;
  productName: string;
  color: string | null;
  fromSize: string | null;
  toSize: string;
  note: string | null;
  status: string;
  userId: string | null;
  createdAt: Date;
  updatedAt: Date;
  decidedAt: Date | null;
}

interface ExchangeRequestDelegate {
  findMany: (args: unknown) => Promise<ExchangeRequestRow[]>;
  findFirst: (args: unknown) => Promise<ExchangeRequestRow | null>;
  create: (args: unknown) => Promise<ExchangeRequestRow>;
  update: (args: unknown) => Promise<ExchangeRequestRow>;
}

export const exchangeRequests = (
  db as unknown as { exchangeRequest: ExchangeRequestDelegate }
).exchangeRequest;

export type { PublicExchangeRequest };

export function toPublicExchangeRequest(
  row: ExchangeRequestRow
): PublicExchangeRequest {
  return {
    id: row.id,
    orderItemId: row.orderItemId,
    toSize: row.toSize,
    status: (row.status as ExchangeStatus) ?? "pending",
    createdAt: new Date(row.createdAt).toISOString(),
  };
}

/** Exchange requests for one order (tracking / my-orders display). */
export async function getExchangeRequestsForOrderServer(
  orderId: string
): Promise<PublicExchangeRequest[]> {
  const rows = await exchangeRequests.findMany({
    where: { orderId },
    orderBy: { createdAt: "desc" },
  });
  return rows.map(toPublicExchangeRequest);
}

export interface ExchangeCredentials {
  trackingToken?: unknown;
  orderNumber?: unknown;
  phone?: unknown;
}

async function currentUserId(): Promise<string | null> {
  try {
    return (await auth())?.userId ?? null;
  } catch {
    return null;
  }
}

/**
 * Load an order item + its order and verify the caller owns the order
 * (account match, signed tracking token, or order-number + mobile).
 * Returns null for anything unowned/missing — callers answer with one
 * generic Arabic error so order lines cannot be enumerated.
 */
export async function loadOwnedOrderItem(
  orderItemId: string,
  credentials: ExchangeCredentials
): Promise<{ item: any; order: any; userId: string | null } | null> {
  const item = await db.orderItem.findUnique({
    where: { id: orderItemId },
    include: { order: true },
  });
  if (!item || !(item as any).order) return null;
  const order = (item as any).order;

  const userId = await currentUserId();
  if (userId && order.userId && order.userId === userId) {
    return { item, order, userId };
  }

  const tokenOrderNumber = verifyTrackingToken(credentials.trackingToken);
  if (tokenOrderNumber && tokenOrderNumber === order.orderNumber) {
    return { item, order, userId };
  }

  const formOrderNumber = normalizeOrderNumberInput(credentials.orderNumber);
  const formPhone = normalizePhoneForTracking(credentials.phone);
  const storedPhone = normalizePhoneForTracking(
    order.customerPhone || order.phone || ""
  );
  if (
    formOrderNumber &&
    formOrderNumber === order.orderNumber &&
    /^01\d{9}$/.test(formPhone) &&
    storedPhone === formPhone
  ) {
    return { item, order, userId };
  }

  return null;
}

/** Sizes the product is currently sold in (for the exchange picker). */
export async function availableSizesForProduct(
  productId: string
): Promise<string[]> {
  const product = await db.product.findUnique({
    where: { id: productId },
    include: {
      variants: { include: { size: { select: { name: true } } } },
      productSizes: true,
    },
  });
  if (!product) return [];
  const names = [
    ...((product as any).variants ?? []).map((v: any) => v.size?.name ?? ""),
    ...((product as any).productSizes ?? []).map((ps: any) => ps.name ?? ""),
  ]
    .map((name: string) => String(name).trim())
    .filter(Boolean);
  return sortFitSizes(Array.from(new Set(names)));
}

export type CreateExchangeResult =
  | { ok: true; request: PublicExchangeRequest }
  | { ok: false; status: number; error: string };

/** Create an exchange request after ownership + policy checks. */
export async function createExchangeRequest(
  input: ExchangeRequestInput,
  credentials: ExchangeCredentials
): Promise<CreateExchangeResult> {
  const owned = await loadOwnedOrderItem(input.orderItemId, credentials);
  if (!owned) {
    return {
      ok: false,
      status: 404,
      error: "مش لاقيين القطعة دي في طلبك — حدّث الصفحة وحاول مرة أخرى.",
    };
  }
  const { item, order, userId } = owned;

  const policy = canRequestExchange(order);
  if (!policy.ok) return { ok: false, status: 400, error: policy.error };

  if (
    item.size &&
    normalizeFitSizeLabel(item.size) === normalizeFitSizeLabel(input.toSize)
  ) {
    return {
      ok: false,
      status: 400,
      error: "ده نفس مقاس القطعة اللي استلمتها — اختار مقاس مختلف.",
    };
  }

  const sizes = await availableSizesForProduct(item.productId);
  const canonicalToSize = sizes.find(
    (size) => normalizeFitSizeLabel(size) === normalizeFitSizeLabel(input.toSize)
  );
  if (sizes.length > 0 && !canonicalToSize) {
    return {
      ok: false,
      status: 400,
      error: "المقاس ده مش من مقاسات القطعة — اختار من المقاسات المعروضة.",
    };
  }

  const pending = await exchangeRequests.findFirst({
    where: { orderItemId: item.id, status: "pending" },
  });
  if (pending) {
    return {
      ok: false,
      status: 409,
      error:
        "فيه طلب تبديل مقاس للقطعة دي لسه بانتظار المراجعة — هنرد عليك قريب.",
    };
  }

  const row = await exchangeRequests.create({
    data: {
      orderId: order.id,
      orderItemId: item.id,
      productName: item.productName,
      color: item.color ?? null,
      fromSize: item.size ?? null,
      toSize: canonicalToSize ?? input.toSize,
      note: input.note,
      status: "pending",
      userId,
    },
  });
  return { ok: true, request: toPublicExchangeRequest(row) };
}
