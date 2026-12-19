// ZOMA scale phase: rebuild every denormalized Product field
// (searchText, displayPrice, inStock, soldCount, ratingSum/Count/
// Avg/Score) from the source rows. Idempotent and chunked — safe to
// re-run any time counters might have drifted (it is also the
// required one-time step after `prisma db push` for this phase,
// BEFORE pushing to production, so legacy products get their fields).
//
//   node scripts/backfill-scale-counters.mjs
//
// Uses DATABASE_URL from the environment / .env (Prisma default).
// No secrets are printed. Progress is logged per chunk.
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const CHUNK = 200;

// Mirrors lib/smart-search normalizeArabic (kept in sync manually —
// this script must run standalone without the TS build).
function normalizeArabic(text) {
  return (text ?? "")
    .toLowerCase()
    .replace(/[ً-ٰٟ]/g, "")
    .replace(/ـ/g, "")
    .replace(/[إأآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/[^a-z0-9؀-ۿ\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Mirrors lib/variants effectivePrice/priceDisplay.
function effectivePrice(product, variant) {
  if (variant && variant.price != null) return Number(variant.price);
  if (
    product.finalPrice &&
    product.finalPrice > 0 &&
    product.finalPrice < Number(product.price)
  ) {
    return Number(product.finalPrice);
  }
  return Number(product.price);
}
function displayPrice(product, variants) {
  if (!variants.length) return effectivePrice(product, null);
  const inStock = variants.filter((v) => (v.stock ?? 0) > 0);
  const pool = inStock.length ? inStock : variants;
  return Math.min(...pool.map((v) => effectivePrice(product, v)));
}

// Mirrors lib/reviews weightedRatingScore (prior mean 3.5, weight 5).
function ratingAggregates(sum, count) {
  const safeSum = Math.max(0, Math.round(sum) || 0);
  const safeCount = Math.max(0, Math.round(count) || 0);
  return {
    ratingSum: safeSum,
    ratingCount: safeCount,
    ratingAvg: safeCount > 0 ? safeSum / safeCount : 0,
    ratingScore:
      safeCount > 0 ? (safeSum + 5 * 3.5) / (safeCount + 5) : 0,
  };
}

async function soldQuantities() {
  // Chunked scan of order items with their order status; cancelled/
  // returned orders are not sales (legacy status-less orders count).
  const sold = new Map();
  let cursor;
  let scanned = 0;
  for (;;) {
    const rows = await db.orderItem.findMany({
      take: CHUNK,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
      orderBy: { id: "asc" },
      select: {
        id: true,
        productId: true,
        quantity: true,
        order: { select: { status: true } },
      },
    });
    if (rows.length === 0) break;
    for (const row of rows) {
      const status = row.order?.status;
      if (status === "cancelled" || status === "returned") continue;
      sold.set(
        row.productId,
        (sold.get(row.productId) ?? 0) + (row.quantity ?? 1)
      );
    }
    scanned += rows.length;
    cursor = rows[rows.length - 1].id;
    if (rows.length < CHUNK) break;
  }
  console.log(`order items scanned: ${scanned}`);
  return sold;
}

async function ratingSums() {
  const grouped = await db.review.groupBy({
    by: ["productId"],
    where: { status: "approved" },
    _sum: { rating: true },
    _count: { _all: true },
  });
  const map = new Map();
  for (const row of grouped) {
    map.set(row.productId, {
      sum: row._sum?.rating ?? 0,
      count: row._count?._all ?? 0,
    });
  }
  console.log(`products with approved reviews: ${map.size}`);
  return map;
}

async function main() {
  const [sold, ratings] = await Promise.all([soldQuantities(), ratingSums()]);
  let cursor;
  let updated = 0;
  for (;;) {
    const products = await db.product.findMany({
      take: CHUNK,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
      orderBy: { id: "asc" },
      select: {
        id: true,
        title: true,
        category: true,
        description: true,
        price: true,
        finalPrice: true,
        colors: true,
        gender: true,
        importCode: true,
        variants: { select: { color: true, price: true, stock: true } },
      },
    });
    if (products.length === 0) break;
    for (const product of products) {
      const variants = product.variants ?? [];
      const rating = ratings.get(product.id) ?? { sum: 0, count: 0 };
      await db.product.update({
        where: { id: product.id },
        data: {
          searchText: normalizeArabic(
            [
              product.title,
              product.category ?? "",
              product.description ?? "",
              ...(product.colors ?? []),
              ...variants.map((v) => v.color),
              product.gender ?? "",
              product.importCode ?? "",
            ].join(" ")
          ).slice(0, 2000),
          displayPrice: displayPrice(product, variants),
          inStock:
            variants.length === 0
              ? true
              : variants.some((v) => (v.stock ?? 0) > 0),
          soldCount: sold.get(product.id) ?? 0,
          ...ratingAggregates(rating.sum, rating.count),
        },
      });
      updated += 1;
    }
    cursor = products[products.length - 1].id;
    console.log(`products updated: ${updated}`);
    if (products.length < CHUNK) break;
  }
  console.log(`done. ${updated} products backfilled.`);
}

main()
  .catch((error) => {
    console.error("backfill failed:", error?.message ?? error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
