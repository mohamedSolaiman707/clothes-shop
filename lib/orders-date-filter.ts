// Orders date-filter phase: ONE definition of the admin orders
// «من تاريخ / إلى تاريخ» range, shared by the on-screen list
// (GET /api/orders), the CSV export, and the client warning — so the
// list, the status-chip counts and the export can never disagree.
//
// Semantics (same as the export since the analytics phase):
// - Filters on order createdAt.
// - Inclusive full Cairo days: `from` starts at Cairo midnight,
//   `to` covers its whole day (exclusive start of the next day).
// - Empty/missing bound = open on that side; both empty = no filter.
// - from > to is an INVALID range (caller shows an Arabic warning /
//   returns 400) instead of silently returning zero orders.

import { cairoDateKey, cairoDayStart } from "./analytics";

export const INVALID_DATE_RANGE_MESSAGE =
  "تاريخ «من» بعد تاريخ «إلى» — عدّل التواريخ عشان تظهر الطلبات";
export const INVALID_DATE_FORMAT_MESSAGE =
  "صيغة التاريخ غير صحيحة — اختر التاريخ من التقويم";

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** True only for a real calendar day key (rejects 2026-02-31). */
export function isValidDateKey(value: string): boolean {
  if (!DATE_KEY_RE.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return (
    t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d
  );
}

/** Exclusive end instant of a Cairo calendar day (next Cairo midnight). */
export function cairoDayEndExclusive(dateKey: string): Date {
  // +36h from day start always lands inside the next Cairo day
  // (Cairo days are 23–25h); read its key and take that day's start.
  const next = new Date(cairoDayStart(dateKey).getTime() + 36 * 3600_000);
  return cairoDayStart(cairoDateKey(next));
}

export type OrdersDateRange =
  | { ok: true; createdAt?: { gte?: Date; lt?: Date } }
  | { ok: false; error: string };

/**
 * Parse `from`/`to` query params (YYYY-MM-DD, either may be empty).
 * Returns a Prisma-ready createdAt filter, or an Arabic error for a
 * malformed date / inverted range.
 */
export function parseOrdersDateRange(
  fromParam: string | null | undefined,
  toParam: string | null | undefined
): OrdersDateRange {
  const from = fromParam?.trim() || null;
  const to = toParam?.trim() || null;
  if ((from && !isValidDateKey(from)) || (to && !isValidDateKey(to))) {
    return { ok: false, error: INVALID_DATE_FORMAT_MESSAGE };
  }
  // YYYY-MM-DD keys compare correctly as strings.
  if (from && to && from > to) {
    return { ok: false, error: INVALID_DATE_RANGE_MESSAGE };
  }
  if (!from && !to) return { ok: true };
  const createdAt: { gte?: Date; lt?: Date } = {};
  if (from) createdAt.gte = cairoDayStart(from);
  if (to) createdAt.lt = cairoDayEndExclusive(to);
  return { ok: true, createdAt };
}

/** Client-side mirror: is the typed range inverted? (both set only) */
export function isInvertedDateRange(from: string, to: string): boolean {
  return Boolean(from && to && isValidDateKey(from) && isValidDateKey(to) && from > to);
}
