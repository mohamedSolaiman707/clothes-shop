// Smart-recovery phase: SERVER ONLY helpers — HMAC recovery tokens,
// Prisma delegates, basic abuse guard, and the admin queue builder.
// Never import from a client component (reads server secrets).
//
// Token design mirrors lib/tracking-token.ts: HMAC-SHA256 over the
// SavedCart id with a dedicated context string, secret from
// ORDER_TRACKING_SECRET or CLERK_SECRET_KEY. Whoever holds the link
// can restore that one cart (identifiers + titles only, no address or
// payment data) or delete it (opt-out) — exactly the courier-link
// trust model the store already uses for order tracking.

import { createHmac, timingSafeEqual } from "crypto";
import { NOT_ARCHIVED_WHERE } from "@/lib/hardening";

import { db } from "@/lib/db";
import { STORE_NAME } from "@/lib/brand";
import { absoluteUrl } from "@/lib/seo";
import { effectivePrice } from "@/lib/variants";
import {
  ageLabel,
  buildCartRecoveryMessage,
  buildPriceDropMessage,
  buildRestockMessage,
  cleanSavedCartLines,
  isRecoveryExpired,
  isPriceDrop,
  isRestockReady,
  whatsappLink,
  type SavedCartLine,
} from "@/lib/smart-recovery";

// NOTE: the generated Prisma client in this environment predates the
// SavedCart/StockAlert models (prisma generate runs on Mo's machine in
// the merge steps), so delegates are accessed through minimal typed
// views — same pattern as favorites/exchange. Runtime behavior is
// identical once the client is regenerated.
export interface SavedCartRow {
  id: string;
  phone: string;
  customerName: string | null;
  userId: string | null;
  source: string;
  items: unknown;
  subtotal: number;
  signature: string;
  status: string;
  contactedAt: Date | null;
  recoveredAt: Date | null;
  recoveredOrderNumber: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface StockAlertRow {
  id: string;
  productId: string;
  productName: string;
  variantId: string | null;
  color: string | null;
  size: string | null;
  phone: string;
  userId: string | null;
  dedupeKey: string;
  status: string;
  sentAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

interface Delegate<Row> {
  findMany: (args: unknown) => Promise<Row[]>;
  findUnique: (args: unknown) => Promise<Row | null>;
  findFirst: (args: unknown) => Promise<Row | null>;
  create: (args: unknown) => Promise<Row>;
  update: (args: unknown) => Promise<Row>;
  updateMany: (args: unknown) => Promise<{ count: number }>;
  deleteMany: (args: unknown) => Promise<{ count: number }>;
  count: (args: unknown) => Promise<number>;
}

export const savedCarts = (
  db as unknown as { savedCart: Delegate<SavedCartRow> }
).savedCart;
export const stockAlerts = (
  db as unknown as { stockAlert: Delegate<StockAlertRow> }
).stockAlert;

// ---------- Recovery tokens ----------

const TOKEN_CONTEXT = "zayy-cart-recovery-v1:";

function recoverySecret(): string | null {
  const secret =
    process.env.ORDER_TRACKING_SECRET || process.env.CLERK_SECRET_KEY;
  return secret && secret.length >= 16 ? secret : null;
}

function sign(savedCartId: string, secret: string): Buffer {
  return createHmac("sha256", secret)
    .update(`${TOKEN_CONTEXT}${savedCartId}`)
    .digest();
}

export function createRecoveryToken(savedCartId: string): string | null {
  const secret = recoverySecret();
  if (!secret || !savedCartId) return null;
  const payload = Buffer.from(savedCartId, "utf8").toString("base64url");
  const signature = sign(savedCartId, secret).toString("base64url");
  return `${payload}.${signature}`;
}

export function verifyRecoveryToken(token: unknown): string | null {
  const secret = recoverySecret();
  if (!secret || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, signature] = parts;
  if (!payload || !signature) return null;
  let savedCartId: string;
  let providedSignature: Buffer;
  try {
    savedCartId = Buffer.from(payload, "base64url").toString("utf8");
    providedSignature = Buffer.from(signature, "base64url");
  } catch {
    return null;
  }
  if (!savedCartId || savedCartId.length > 64) return null;
  const expected = sign(savedCartId, secret);
  if (providedSignature.length !== expected.length) return null;
  if (
    !timingSafeEqual(
      new Uint8Array(providedSignature),
      new Uint8Array(expected)
    )
  )
    return null;
  return savedCartId;
}

export function recoveryUrlFor(savedCartId: string): string | null {
  const token = createRecoveryToken(savedCartId);
  return token ? absoluteUrl(`/recover/${token}`) : null;
}

// ---------- Basic abuse guard ----------
// In-memory sliding window per key (phone). Per-instance only — on
// serverless each warm instance counts separately, which is fine for
// a basic guard against form spam; the DB dedupe rules are the real
// protection against duplicate rows.
const rateBuckets = new Map<string, number[]>();

export function rateLimitOk(
  key: string,
  limit: number,
  windowMs = 60 * 60 * 1000
): boolean {
  const now = Date.now();
  const hits = (rateBuckets.get(key) ?? []).filter(
    (at) => now - at < windowMs
  );
  if (hits.length >= limit) {
    rateBuckets.set(key, hits);
    return false;
  }
  hits.push(now);
  rateBuckets.set(key, hits);
  return true;
}

export function clientIp(req: Request): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    "unknown"
  );
}

// ---------- Auto-recover on order ----------

/**
 * When an order is placed, every still-open saved cart for that phone
 * is done — mark recovered so the admin never messages someone who
 * already bought. Best-effort: callers must not fail the order on it.
 */
export async function markSavedCartsRecovered(
  phone: string,
  orderNumber: string
): Promise<void> {
  await savedCarts.updateMany({
    where: { phone, status: { in: ["pending", "contacted"] } },
    data: {
      status: "recovered",
      recoveredAt: new Date(),
      recoveredOrderNumber: orderNumber,
    },
  });
}

// ---------- Admin queue ----------

export interface RecoveryQueue {
  savedCarts: Array<{
    id: string;
    phone: string;
    customerName: string | null;
    source: string;
    status: string;
    lines: SavedCartLine[];
    subtotal: number;
    age: string;
    createdAt: string;
    whatsappUrl: string | null;
    recoveryUrl: string | null;
  }>;
  restockReady: Array<{
    id: string;
    phone: string;
    productId: string;
    productName: string;
    color: string | null;
    size: string | null;
    stock: number;
    age: string;
    whatsappUrl: string;
  }>;
  restockWaitingCount: number;
  priceDrops: Array<{
    favoriteId: string;
    userId: string;
    phone: string | null;
    productId: string;
    productName: string;
    priceAtAdd: number;
    currentPrice: number;
    age: string;
    whatsappUrl: string | null;
  }>;
  counts: { savedCarts: number; restockReady: number; priceDrops: number; total: number };
}

interface FavoritePriceRow {
  id: string;
  userId: string;
  productId: string;
  priceAtAdd: number | null;
  alertSentPrice: number | null;
  createdAt: Date;
  product: {
    id: string;
    title: string;
    price: number;
    finalPrice: number | null;
    archivedAt?: Date | null;
  } | null;
}

const favoritePriceDelegate = (
  db as unknown as { favorite: Delegate<FavoritePriceRow> }
).favorite;

const customerProfileDelegate = (
  db as unknown as {
    customerProfile: Delegate<{ userId: string; phone: string; name: string }>;
  }
).customerProfile;

export async function buildRecoveryQueue(): Promise<RecoveryQueue> {
  const now = new Date();

  const cartRows = await savedCarts.findMany({
    where: { status: { in: ["pending", "contacted"] } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  const cartQueue = cartRows
    .filter((row) => !isRecoveryExpired(row.updatedAt, now))
    .map((row) => {
    const lines = cleanSavedCartLines(row.items);
    const recoveryUrl = recoveryUrlFor(row.id);
    return {
      id: row.id,
      phone: row.phone,
      customerName: row.customerName,
      source: row.source,
      status: row.status,
      lines,
      subtotal: Number(row.subtotal ?? 0),
      age: ageLabel(row.createdAt, now),
      createdAt: row.createdAt.toISOString(),
      recoveryUrl,
      whatsappUrl: recoveryUrl
        ? whatsappLink(
            row.phone,
            buildCartRecoveryMessage({
              customerName: row.customerName,
              lines,
              subtotal: Number(row.subtotal ?? 0),
              recoveryUrl,
              storeName: STORE_NAME,
            })
          )
        : null,
    };
  });

  // Restock: waiting subscriptions whose exact variant is back.
  const waiting = await stockAlerts.findMany({
    where: { status: "waiting" },
    orderBy: { createdAt: "asc" },
    take: 200,
  });
  const productIds = Array.from(new Set(waiting.map((row) => row.productId)));
  const products =
    productIds.length > 0
      ? await db.product.findMany({
          where: { id: { in: productIds }, AND: [NOT_ARCHIVED_WHERE] } as never,
          select: {
            id: true,
            title: true,
            variants: {
              select: {
                id: true,
                color: true,
                stock: true,
                size: { select: { name: true } },
              },
            },
          },
        })
      : [];
  const productById = new Map(products.map((p: any) => [p.id, p]));
  const restockReady: RecoveryQueue["restockReady"] = [];
  for (const row of waiting) {
    const product: any = productById.get(row.productId);
    if (!product) continue;
    const variant = (product.variants ?? []).find(
      (v: any) =>
        (row.variantId && v.id === row.variantId) ||
        ((v.color ?? "") === (row.color ?? "") &&
          (v.size?.name ?? "") === (row.size ?? ""))
    );
    const stock = variant ? Number(variant.stock ?? 0) : null;
    if (!isRestockReady({ status: row.status, variantStock: stock })) continue;
    restockReady.push({
      id: row.id,
      phone: row.phone,
      productId: row.productId,
      productName: product.title,
      color: row.color,
      size: row.size,
      stock: stock as number,
      age: ageLabel(row.createdAt, now),
      whatsappUrl: whatsappLink(
        row.phone,
        buildRestockMessage({
          productTitle: product.title,
          color: row.color,
          size: row.size,
          productUrl: absoluteUrl(`/product/${row.productId}`),
          storeName: STORE_NAME,
        })
      ),
    });
  }

  // Wishlist price drops: snapshot vs current selling price. Phone
  // comes from the saved delivery profile when the customer left one;
  // without it the row still shows (badge on her favorites page) but
  // there is no WhatsApp button — never invent a number.
  const favoriteRows = await favoritePriceDelegate.findMany({
    // Hardening: price-drop alerts queue ONLY for explicit opt-ins.
    // Catalog-fix audit (missing-field filters): SAFE as-is, unlike
    // archivedAt. `alertOptIn: true` — a legacy Favorite without the
    // field genuinely never opted in, so not matching is correct
    // (UI reads `=== true` the same way). `priceAtAdd: { not: null }`
    // — a row without a snapshot has no baseline to compare, so
    // excluding it is also correct. No isSet branch wanted here.
    where: { priceAtAdd: { not: null }, alertOptIn: true },
    include: {
      product: {
        select: {
          id: true,
          title: true,
          price: true,
          finalPrice: true,
          archivedAt: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 300,
  });
  const drops = favoriteRows.filter(
    (row) =>
      row.product &&
      !(row.product as { archivedAt?: Date | null }).archivedAt &&
      isPriceDrop({
        priceAtAdd: row.priceAtAdd,
        currentPrice: effectivePrice(row.product, null),
        alertSentPrice: row.alertSentPrice,
      })
  );
  const profiles =
    drops.length > 0
      ? await customerProfileDelegate.findMany({
          where: { userId: { in: Array.from(new Set(drops.map((d) => d.userId))) } },
        })
      : [];
  const phoneByUser = new Map(profiles.map((p) => [p.userId, p.phone]));
  const priceDrops = drops.map((row) => {
    const currentPrice = effectivePrice(row.product as any, null);
    const phone = phoneByUser.get(row.userId) ?? null;
    return {
      favoriteId: row.id,
      userId: row.userId,
      phone,
      productId: row.productId,
      productName: (row.product as any).title as string,
      priceAtAdd: Number(row.priceAtAdd),
      currentPrice,
      age: ageLabel(row.createdAt, now),
      whatsappUrl: phone
        ? whatsappLink(
            phone,
            buildPriceDropMessage({
              productTitle: (row.product as any).title,
              priceAtAdd: Number(row.priceAtAdd),
              currentPrice,
              productUrl: absoluteUrl(`/product/${row.productId}`),
              storeName: STORE_NAME,
            })
          )
        : null,
    };
  });

  const counts = {
    savedCarts: cartQueue.length,
    restockReady: restockReady.length,
    priceDrops: priceDrops.length,
    total: cartQueue.length + restockReady.length + priceDrops.length,
  };

  return {
    savedCarts: cartQueue,
    restockReady,
    restockWaitingCount: waiting.length - restockReady.length,
    priceDrops,
    counts,
  };
}
