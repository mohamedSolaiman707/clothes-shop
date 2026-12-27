// Orders quick-actions phase: ONE definition of the admin orders
// instant search, shared by the on-screen list (GET /api/orders) and
// the CSV export — so searching «0101234» or «DD4UBK» or a customer
// name shows exactly the same orders everywhere, server-side in
// MongoDB (never client-side filtering of the current page only).
//
// Matches (partial, case-insensitive):
// - orderNumber  («ZOMA-DD4UBK», «DD4UBK», «dd4ubk» all hit)
// - customerName («محمد», partial name)
// - customerPhone + legacy phone, with Egyptian format tolerance:
//   «01012345678», «+201012345678», «201012345678», «00201012345678»
//   and partials like «0101234» / «+20101234» all match the stored
//   local «01x…» number. Arabic-Indic digits (٠١٢٣) are folded to
//   Western digits first, so a phone typed on an Arabic keyboard hits.

const ARABIC_INDIC = "٠١٢٣٤٥٦٧٨٩";
const EASTERN_ARABIC_INDIC = "۰۱۲۳۴۵۶۷۸۹";

/** Fold Arabic-Indic digits to 0-9, trim, collapse spaces, cap length. */
export function normalizeOrdersSearchQuery(
  raw: string | null | undefined
): string {
  if (!raw) return "";
  const folded = raw.replace(/[٠-٩۰-۹]/g, (ch) => {
    const arabic = ARABIC_INDIC.indexOf(ch);
    if (arabic >= 0) return String(arabic);
    return String(EASTERN_ARABIC_INDIC.indexOf(ch));
  });
  return folded.replace(/\s+/g, " ").trim().slice(0, 80);
}

/**
 * Phone-number spellings worth matching for a digit query. The stored
 * number is local («01012345678»); the admin may type it local,
 * international («+20…» / «0020…»), without the leading zero, or as a
 * partial of any of those. Every variant is matched with `contains`,
 * so partials work in both directions that matter.
 */
export function phoneSearchVariants(query: string): string[] {
  const digits = query.replace(/\D/g, "");
  if (digits.length < 3) return [];
  const variants = new Set<string>([digits]);
  if (digits.startsWith("0020")) {
    variants.add(digits.slice(2)); // 20…
    variants.add(`0${digits.slice(4)}`); // 01x…
  } else if (digits.startsWith("20") && digits.length >= 5) {
    variants.add(`0${digits.slice(2)}`); // 01x… (also partial +20101 → 0101)
  } else if (digits.startsWith("0")) {
    variants.add(`20${digits.slice(1)}`); // stored international, just in case
  } else if (digits.startsWith("1")) {
    variants.add(`0${digits}`); // 1012345678 → 01012345678
  }
  return Array.from(variants).filter((v) => v.length >= 3);
}

import type { Prisma } from "@prisma/client";

/**
 * The search filter IS a Prisma where input — typed as the real
 * generated type, never a hand-rolled structural mirror. A mirror
 * (`Record<string, …>` OR entries, `AND?: Array<… | undefined>`)
 * passed type-checking only where the generated Prisma client was
 * stale, then failed Mo's real build (2026-12-28, export route:
 * «Type 'undefined' is not assignable to type 'OrderWhereInput'»).
 * Type-only import: erased at runtime, this module stays safe to
 * import from server routes only (its only callers).
 */
export type OrdersSearchWhere = Prisma.OrderWhereInput;

/**
 * Prisma-ready OR filter for the search box, or undefined when the
 * query is empty (no filtering). Callers must only add it to an AND
 * array when defined — never `AND: [maybeUndefined]`.
 */
export function buildOrdersSearchWhere(
  raw: string | null | undefined
): OrdersSearchWhere | undefined {
  const query = normalizeOrdersSearchQuery(raw);
  if (!query) return undefined;

  const contains = (value: string) => ({
    contains: value,
    mode: "insensitive" as const,
  });

  const or: Prisma.OrderWhereInput[] = [
    { orderNumber: contains(query) },
    { customerName: contains(query) },
  ];

  // A phone-ish query (mostly digits / + / spaces / dashes) also
  // matches both phone fields under every Egyptian spelling. The
  // digit-only form is matched too, so «01014 250577» hits the
  // stored «01012345678».
  const digitsOnly = query.replace(/\D/g, "");
  const looksLikePhone =
    digitsOnly.length >= 3 && /^[\d+\s()-]+$/.test(query);
  if (looksLikePhone) {
    for (const variant of phoneSearchVariants(query)) {
      or.push({ customerPhone: contains(variant) });
      or.push({ phone: contains(variant) });
    }
  } else if (digitsOnly.length >= 3) {
    // Mixed query (e.g. name + digits): still try the phone fields
    // with the digit part so nothing reasonable is missed.
    for (const variant of phoneSearchVariants(digitsOnly)) {
      or.push({ customerPhone: contains(variant) });
      or.push({ phone: contains(variant) });
    }
  }

  return { OR: or };
}
