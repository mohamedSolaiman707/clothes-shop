// Sizes-admin phase: shared size-name logic for the admin sizes page and
// the sizes APIs.
//
// How sizes relate to the rest of the store (verified in schema.prisma):
// - Size is its own record ({ id, name }). Products reference it by id:
//   ProductVariant.sizeId (color x size stock rows, @@unique
//   [productId, color, sizeId]), the legacy ProductSize join
//   (productId + sizeId + a name snapshot), and CategorySize
//   (categoryId + sizeId — which sizes a category offers in the product
//   form). OrderItem.size is a plain string snapshot, so orders never
//   depend on Size records and are untouched by renames/merges.
// - The ONLY size-creation path is POST /api/sizes (admin "add sizes to a
//   category" form), which used to create a brand-new Size row on every
//   submit — that is how the live store ended up with 14 sizes and XL
//   twice. Product create/edit and CSV import only reference existing
//   size ids/names.
//
// There is deliberately NO @unique on Size.name yet: existing duplicate
// rows would make `prisma db push` fail on MongoDB before they are
// cleaned up. Uniqueness is enforced in the APIs (normalized comparison
// below) and the admin merge tool removes the historical duplicates;
// after that cleanup a unique index can be added safely.

/** Display form of a size name: trimmed, inner whitespace collapsed. */
export function cleanSizeName(name: string): string {
  return String(name ?? "")
    .trim()
    .replace(/\s+/g, " ");
}

/**
 * Comparison key for duplicate detection: " XL ", "xl" and "Xl" are the
 * same size. Also folds the common numeric aliases (2XL = XXL, 3XL =
 * XXXL, 4XL = XXXXL) so they cannot coexist as separate sizes.
 */
export function normalizeSizeName(name: string): string {
  const key = cleanSizeName(name).toLowerCase();
  const aliases: Record<string, string> = {
    "2xl": "xxl",
    "3xl": "xxxl",
    "4xl": "xxxxl",
    "2xs": "xxs",
  };
  return aliases[key] ?? key;
}

// Logical clothing-size order. Anything not listed here and not numeric
// sorts alphabetically after numeric sizes.
const LETTER_SIZE_ORDER = [
  "xxs",
  "xs",
  "s",
  "m",
  "ml",
  "l",
  "xl",
  "xxl",
  "xxxl",
  "xxxxl",
  "xxxxxl",
];

/**
 * Sort key: [group, rank] where group 0 = known letter sizes (logical
 * order), 1 = numeric sizes (ascending, e.g. shoe/waist 38 < 40 < 42),
 * 2 = everything else (alphabetical).
 */
export function sizeSortKey(name: string): [number, number, string] {
  const key = normalizeSizeName(name);
  const letterRank = LETTER_SIZE_ORDER.indexOf(key);
  if (letterRank !== -1) return [0, letterRank, key];
  const numeric = Number(key.replace(",", "."));
  if (key !== "" && Number.isFinite(numeric)) return [1, numeric, key];
  // Explicit markers ("eu 42", "w32") sort by their number too.
  const marked = key.match(/^(?:eu|w)[\s-]?(\d+(?:\.\d+)?)$/);
  if (marked) return [1, Number(marked[1]), key];
  return [2, 0, key];
}

/** Comparator for size names (or objects with a name) in logical order. */
export function compareSizeNames(a: string, b: string): number {
  const [groupA, rankA, keyA] = sizeSortKey(a);
  const [groupB, rankB, keyB] = sizeSortKey(b);
  if (groupA !== groupB) return groupA - groupB;
  if (rankA !== rankB) return rankA - rankB;
  return keyA.localeCompare(keyB);
}

export type SizeLike = {
  id: string;
  name: string;
  createdAt?: string | Date | null;
  /** Total references (variants + productSizes + categorySizes). */
  referenceCount?: number;
};

export type DuplicateGroup<T extends SizeLike> = {
  /** Normalized name shared by every record in the group. */
  key: string;
  /** The record that survives the merge. */
  canonical: T;
  /** Records that get repointed to the canonical and then deleted. */
  duplicates: T[];
};

/**
 * Group size records by normalized name and return only the groups that
 * actually have duplicates. The canonical survivor is the most-referenced
 * record (fewest rows to repoint, and the one products most likely
 * already use); ties break to the oldest record, then id, so the choice
 * is deterministic and re-running the merge is a no-op.
 */
export function groupDuplicateSizes<T extends SizeLike>(
  sizes: T[]
): DuplicateGroup<T>[] {
  const byKey = new Map<string, T[]>();
  for (const size of sizes) {
    const key = normalizeSizeName(size.name);
    if (!key) continue;
    const group = byKey.get(key);
    if (group) group.push(size);
    else byKey.set(key, [size]);
  }

  const groups: DuplicateGroup<T>[] = [];
  byKey.forEach((records, key) => {
    if (records.length < 2) return;
    const sorted = [...records].sort((a, b) => {
      const refs = (b.referenceCount ?? 0) - (a.referenceCount ?? 0);
      if (refs !== 0) return refs;
      const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      if (timeA !== timeB) return timeA - timeB;
      return a.id.localeCompare(b.id);
    });
    groups.push({ key, canonical: sorted[0], duplicates: sorted.slice(1) });
  });
  return groups.sort((a, b) => compareSizeNames(a.key, b.key));
}

/** How many extra records the merge tool would remove. */
export function countDuplicateSizes(sizes: SizeLike[]): number {
  return groupDuplicateSizes(sizes).reduce(
    (total, group) => total + group.duplicates.length,
    0
  );
}

export type SizeGroupKey = "letter" | "waist" | "eu" | "other";

export interface SizeGroup {
  key: SizeGroupKey;
  /** Arabic heading shown above the group in the shop filter. */
  label: string;
  sizes: string[];
}

const SIZE_GROUP_LABELS: Record<SizeGroupKey, string> = {
  letter: "مقاسات حرفية",
  waist: "مقاس الخصر",
  eu: "مقاسات أوروبية (EU)",
  other: "مقاسات أخرى",
};

/**
 * Which filter group a size belongs to. Explicit markers win
 * ("EU 42", "42 EU", "W32"); bare numbers use the store's convention:
 * 26–34 are waist inches (jeans), 35+ are EU clothing/shoe sizes
 * (38/40/42…). A bare number cannot be told apart with certainty —
 * this is the least surprising split for an Egyptian clothing store,
 * and admins can force a group with the explicit marker.
 */
export function sizeGroupKey(name: string): SizeGroupKey {
  const raw = cleanSizeName(name);
  const key = normalizeSizeName(raw);
  if (LETTER_SIZE_ORDER.includes(key)) return "letter";
  if (/^eu[\s-]?\d/i.test(raw) || /\d\s*eu$/i.test(raw)) return "eu";
  if (/^w[\s-]?\d/i.test(raw)) return "waist";
  const numeric = Number(key.replace(",", "."));
  if (key !== "" && Number.isFinite(numeric)) {
    return numeric <= 34 ? "waist" : "eu";
  }
  return "other";
}

/**
 * Group size names for the shop filter: letter / waist / EU / other,
 * each group in logical wearing order, empty groups omitted.
 * Duplicates (normalized) collapse to the first display form.
 */
export function groupSizeNames(sizes: string[]): SizeGroup[] {
  const seen = new Set<string>();
  const byGroup = new Map<SizeGroupKey, string[]>();
  for (const size of sizes) {
    const display = cleanSizeName(size);
    if (!display) continue;
    const dedupeKey = normalizeSizeName(display);
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    const group = sizeGroupKey(display);
    const list = byGroup.get(group) ?? [];
    list.push(display);
    byGroup.set(group, list);
  }
  const order: SizeGroupKey[] = ["letter", "waist", "eu", "other"];
  return order
    .filter((key) => (byGroup.get(key)?.length ?? 0) > 0)
    .map((key) => ({
      key,
      label: SIZE_GROUP_LABELS[key],
      sizes: (byGroup.get(key) ?? []).sort(compareSizeNames),
    }));
}
