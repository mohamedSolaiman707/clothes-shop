import { auth } from "@clerk/nextjs/server";
import { NOT_ARCHIVED_WHERE } from "@/lib/hardening";
import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { effectivePrice } from "@/lib/variants";
import { isPriceDrop } from "@/lib/smart-recovery";
import { isAdultCategoryName } from "@/lib/kids-theme";
import { logSafeError } from "@/lib/resilient";

// Wishlist phase: account favorites («المفضلة») for signed-in customers.
// Guests keep favorites in browser localStorage (hooks/use-favorites.tsx)
// and merge them here on sign-in via POST { productIds: [...] }.
//
// Security contract (AGENTS.md rules 2-3): every handler requires a
// Clerk session (401 JSON for guests), the browser sends product IDs
// only, and product details/prices always come from the database —
// nothing price-like from the client is ever trusted or stored.

const MAX_MERGE_IDS = 200;

// NOTE: the generated Prisma client in this environment predates the
// Favorite model (prisma generate runs on Mo's machine as part of the
// merge steps), so the delegate is accessed through this minimal typed
// view instead of `db.favorite` directly. Runtime behavior is identical
// once the client is regenerated; the shapes below mirror schema.prisma.
interface FavoriteRow {
  id: string;
  userId: string;
  productId: string;
  // Smart-recovery phase: price snapshot at save time (null on rows
  // saved before the phase — no drop is ever claimed for them).
  priceAtAdd: number | null;
  alertSentPrice: number | null;
  // Hardening: explicit price-drop alert opt-in (default false).
  alertOptIn?: boolean | null;
  createdAt: Date;
  product: unknown;
}

interface FavoriteDelegate {
  findMany: (args: unknown) => Promise<FavoriteRow[]>;
  upsert: (args: unknown) => Promise<FavoriteRow>;
  updateMany: (args: unknown) => Promise<{ count: number }>;
  deleteMany: (args: unknown) => Promise<{ count: number }>;
}

const favorites = (db as unknown as { favorite: FavoriteDelegate }).favorite;

// Same product shape the storefront cards already consume
// (GET /api/product): variants with size names + legacy productSizes,
// so price/discount/stock shown on /favorites are always current.
const productInclude = {
  variants: { include: { size: { select: { name: true } } } },
  productSizes: true,
};

async function requireUserId(): Promise<string | null> {
  try {
    return (await auth())?.userId ?? null;
  } catch {
    return null;
  }
}

function unauthorized() {
  return NextResponse.json(
    { error: "سجّل دخولك عشان توصل لمفضلتك." },
    { status: 401 }
  );
}

/** Full account list, newest first, with fresh product details.
 *  Rows whose product was deleted are pruned instead of erroring
 *  (the schema cascades on delete; this also covers legacy orphans). */
async function queryFavoriteRows(userId: string): Promise<FavoriteRow[]> {
  try {
    return await favorites.findMany({
      where: { userId },
      include: { product: { include: productInclude } },
      orderBy: { createdAt: "desc" },
    });
  } catch (error) {
    // Legacy Favorite docs may predate priceAtAdd/alertOptIn (alertOptIn
    // is non-null in schema; missing field in Mongo can fail Prisma
    // reads), or generated client may lag schema. Degrade to ids +
    // product basics instead of 500/crashing signed-in favorites.
    logSafeError("FAVORITES_LIST_FALLBACK", error);
    const rows = await favorites.findMany({
      where: { userId },
      select: {
        id: true,
        userId: true,
        productId: true,
        createdAt: true,
        product: {
          select: {
            id: true, title: true, category: true, price: true,
            finalPrice: true, archivedAt: true, imageURLs: true,
            images: true, colors: true,
            variants: { include: { size: { select: { name: true } } } },
            productSizes: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });
    return rows.map((row) => ({
      ...row,
      priceAtAdd: row.priceAtAdd ?? null,
      alertSentPrice: row.alertSentPrice ?? null,
      alertOptIn: row.alertOptIn ?? false,
    }));
  }
}

async function listFavorites(userId: string) {
  const rows = await queryFavoriteRows(userId);

  // Hardening: archived products hide from favorites (the row stays,
  // so restoring the product brings the favorite back).
  const alive = rows.filter((row) => {
    const product = row.product as
      | {
          id?: unknown;
          title?: unknown;
          category?: unknown;
          price?: unknown;
          archivedAt?: Date | null;
        }
      | null;
    return Boolean(
      product &&
        typeof product.id === "string" &&
        product.id &&
        typeof product.title === "string" &&
        product.title &&
        Number.isFinite(Number(product.price)) &&
        !product.archivedAt &&
        !isAdultCategoryName(product.category)
    );
  });
  const orphanIds = rows
    .filter((row) => !row.product)
    .map((row) => row.productId);
  if (orphanIds.length > 0) {
    try {
      await favorites.deleteMany({
        where: { userId, productId: { in: orphanIds } },
      });
    } catch (error) {
      logSafeError("FAVORITES_ORPHAN_PRUNE", error);
    }
  }

  // Smart-recovery phase: honest «نزل سعره» data for the favorites
  // page badge — snapshot vs CURRENT selling price, computed here.
  const priceDrops = alive
    .filter((row) => {
      const product = row.product as
        | { price: number; finalPrice: number | null }
        | null;
      return (
        product &&
        isPriceDrop({
          priceAtAdd: row.priceAtAdd,
          currentPrice: effectivePrice(product, null),
          alertSentPrice: row.alertSentPrice,
        })
      );
    })
    .map((row) => {
      const product = row.product as {
        price: number;
        finalPrice: number | null;
      };
      return {
        productId: row.productId,
        priceAtAdd: Number(row.priceAtAdd),
        currentPrice: effectivePrice(product, null),
      };
    });

  return {
    productIds: alive.map((row) => row.productId),
    products: alive.map((row) => row.product),
    priceDrops,
    // Hardening: per-product alert opt-in state for the toggle UI.
    alertOptIns: Object.fromEntries(
      alive.map((row) => [row.productId, row.alertOptIn === true])
    ) as Record<string, boolean>,
  };
}

export async function GET() {
  const userId = await requireUserId();
  if (!userId) return unauthorized();

  try {
    return NextResponse.json(await listFavorites(userId));
  } catch (error) {
    logSafeError("FAVORITES_GET", error);
    return NextResponse.json(
      { error: "حصلت مشكلة واحنا بنجيب المفضلة. حاول مرة أخرى." },
      { status: 500 }
    );
  }
}

// POST { productId }          → save one product (idempotent)
// POST { productIds: [...] }  → merge guest favorites on sign-in (dedupe)
export async function POST(req: Request) {
  const userId = await requireUserId();
  if (!userId) return unauthorized();

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "بيانات غير صالحة. حدّث الصفحة وحاول مرة أخرى." },
      { status: 400 }
    );
  }

  const rawIds: unknown[] = Array.isArray(body?.productIds)
    ? body.productIds
    : typeof body?.productId === "string"
      ? [body.productId]
      : [];

  const requestedIds = Array.from(
    new Set(
      rawIds
        .filter((id): id is string => typeof id === "string")
        .map((id) => id.trim())
        .filter(Boolean)
    )
  ).slice(0, MAX_MERGE_IDS);

  if (requestedIds.length === 0) {
    return NextResponse.json(
      { error: "اختر منتجًا صالحًا." },
      { status: 400 }
    );
  }

  try {
    // Only products that actually exist can be favorited — stale guest
    // IDs (deleted products) are silently dropped during merge.
    const existing = await db.product.findMany({
      where: { id: { in: requestedIds }, AND: [NOT_ARCHIVED_WHERE] } as never,
      select: { id: true, price: true, finalPrice: true },
    });
    const existingIds = new Set(
      existing.map((p: { id: string }) => p.id)
    );
    // Smart-recovery phase: snapshot the CURRENT selling price when a
    // piece first enters the account wishlist (guest merges snapshot
    // at merge time — that is when the account save happens, stated
    // honestly in the report). Re-saving never moves the snapshot.
    const priceById = new Map(
      existing.map((p: { id: string; price: number; finalPrice: number | null }) => [
        p.id,
        effectivePrice(p, null),
      ])
    );

    if (existingIds.size === 0) {
      return NextResponse.json(
        { error: "المنتج ده مش موجود." },
        { status: 404 }
      );
    }

    // Idempotent save, MongoDB-safe: createMany+skipDuplicates is NOT
    // supported by Prisma on MongoDB (runtime PrismaClientValidationError,
    // confirmed live), so upsert each product on the @@unique([userId,
    // productId]) compound key instead. Re-saving an already-favorited
    // product is a no-op (update writes the same productId back and
    // leaves createdAt untouched), which preserves the old semantics for
    // both the single-save and the guest-merge paths. P2002 is tolerated
    // for the race where two identical saves land at the same moment.
    await Promise.all(
      requestedIds
        .filter((id) => existingIds.has(id))
        .map(async (productId) => {
          try {
            try {
              await favorites.upsert({
                where: { userId_productId: { userId, productId } },
                create: {
                  userId,
                  productId,
                  priceAtAdd: priceById.get(productId) ?? null,
                },
                update: { productId },
              });
            } catch (error) {
              if ((error as { code?: string })?.code === "P2002") throw error;
              logSafeError("FAVORITES_UPSERT_FALLBACK", error);
              await favorites.upsert({
                where: { userId_productId: { userId, productId } },
                create: { userId, productId },
                update: { productId },
              });
            }
          } catch (error) {
            if ((error as { code?: string })?.code !== "P2002") throw error;
          }
        })
    );

    return NextResponse.json(await listFavorites(userId));
  } catch (error) {
    logSafeError("FAVORITES_POST", error);
    return NextResponse.json(
      { error: "حصلت مشكلة واحنا بنحفظ في المفضلة. حاول مرة أخرى." },
      { status: 500 }
    );
  }
}

// DELETE /api/favorites?productId=... (body { productId } also accepted)
export async function DELETE(req: Request) {
  const userId = await requireUserId();
  if (!userId) return unauthorized();

  let productId = new URL(req.url).searchParams.get("productId")?.trim() ?? "";
  if (!productId) {
    try {
      const body = await req.json();
      if (typeof body?.productId === "string") {
        productId = body.productId.trim();
      }
    } catch {
      // No/invalid body — handled by the check below.
    }
  }

  if (!productId) {
    return NextResponse.json(
      { error: "اختر منتجًا صالحًا." },
      { status: 400 }
    );
  }

  try {
    await favorites.deleteMany({ where: { userId, productId } });
    return NextResponse.json(await listFavorites(userId));
  } catch (error) {
    logSafeError("FAVORITES_DELETE", error);
    return NextResponse.json(
      { error: "حصلت مشكلة واحنا بنشيل من المفضلة. حاول مرة أخرى." },
      { status: 500 }
    );
  }
}

// Hardening phase: PATCH { productId, alertOptIn } — explicit opt-in
// toggle for price-drop WhatsApp alerts. Default is OFF; nothing is
// ever queued for a favorite whose owner did not turn this on.
export async function PATCH(req: Request) {
  const userId = await requireUserId();
  if (!userId) return unauthorized();

  const body = await req.json().catch(() => null);
  const productId =
    typeof body?.productId === "string" ? body.productId.trim() : "";
  if (!productId || typeof body?.alertOptIn !== "boolean") {
    return NextResponse.json(
      { error: "بيانات غير صالحة." },
      { status: 400 }
    );
  }

  try {
    const updated = await favorites.updateMany({
      where: { userId, productId },
      data: { alertOptIn: body.alertOptIn },
    });
    if (updated.count === 0) {
      return NextResponse.json(
        { error: "المنتج ده مش في مفضلتك." },
        { status: 404 }
      );
    }
    return NextResponse.json(await listFavorites(userId));
  } catch (error) {
    logSafeError("FAVORITES_PATCH", error);
    return NextResponse.json(
      { error: "حصلت مشكلة واحنا بنحدّث التنبيهات. حاول مرة أخرى." },
      { status: 500 }
    );
  }
}
