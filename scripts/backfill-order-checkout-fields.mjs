// Checkout COD phase — one-time legacy backfill, run BEFORE
// `npx prisma db push` (see PHASE_CHECKOUT_COD_REPORT.md).
//
// Why: orderNumber and idempotencyKey are @unique. On MongoDB a unique
// index treats a missing field as null and allows only ONE such
// document, so creating those indexes fails if several pre-existing
// orders lack the new fields. This script stamps every legacy order
// that is missing them with a unique value derived from its own id.
// It is idempotent: orders that already have values are untouched, and
// re-running it is a no-op. It never prints the database URL.

import { readFileSync, existsSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

function databaseUrlFromEnvFile() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  if (!existsSync(".env")) return undefined;
  const line = readFileSync(".env", "utf8")
    .split(/\r?\n/)
    .find((entry) => entry.trim().startsWith("DATABASE_URL="));
  if (!line) return undefined;
  return line
    .slice(line.indexOf("=") + 1)
    .trim()
    .replace(/^["']|["']$/g, "");
}

const url = databaseUrlFromEnvFile();
const db = url
  ? new PrismaClient({ datasources: { db: { url } } })
  : new PrismaClient();

async function backfill(field, valueExpression) {
  const result = await db.$runCommandRaw({
    update: "Order",
    updates: [
      {
        q: { $or: [{ [field]: { $exists: false } }, { [field]: null }] },
        u: [{ $set: { [field]: valueExpression } }],
        multi: true,
      },
    ],
  });
  return result?.nModified ?? result?.n ?? 0;
}

try {
  const orderNumbers = await backfill("orderNumber", {
    $concat: ["ZAYY-LEGACY-", { $toString: "$_id" }],
  });
  const idempotencyKeys = await backfill("idempotencyKey", {
    $concat: ["legacy-", { $toString: "$_id" }],
  });
  console.log(
    `Backfill done: orderNumber stamped on ${orderNumbers} legacy order(s), ` +
      `idempotencyKey stamped on ${idempotencyKeys} legacy order(s).`
  );
} finally {
  await db.$disconnect();
}
