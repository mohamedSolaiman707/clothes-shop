// Complete-look phase: pure «كمّل اللوك» cross-sell logic.
//
// Psychology, honestly: shoppers buy a pictured outfit, not an isolated
// garment (Zara-style complete-the-look), a short curated set beats a
// long list (choice overload), and a free-shipping threshold gives a
// rational reason to add one more piece. NO fake countdowns, fake
// scarcity, fake was-prices or fake social proof anywhere in this
// module — every number it surfaces (stock, totals, threshold
// crossing) is computed from real data passed in.
//
// The admin does nothing: when he picks no manual look, suggestions
// are derived from conservative category-complement rules below,
// ranked by REAL sold quantities, then real rating score, then
// newest. Manual picks always override (handled by the caller).
// Dependency-free so it unit-checks in plain Node.

export type GarmentKind =
  | "top"
  | "bottom"
  | "dress"
  | "outer"
  | "set"
  | "accessory"
  | "unknown";

export type Audience = "men" | "women" | "kids" | "unknown";

/** Age/gender facet a look piece may carry (kids/ZOMA). */
export interface LookAgeGender {
  ageMinMonths?: number | null;
  ageMaxMonths?: number | null;
  gender?: string | null;
}

/** Minimal product shape the suggestion logic needs. */
export interface LookCandidate extends LookAgeGender {
  id: string;
  title: string;
  category: string;
  createdAt?: string | null;
  variants?: { stock?: number | null }[] | null;
  /** REAL units sold (cancelled/returned excluded by the caller). */
  soldQuantity?: number | null;
  ratingSummary?: { score?: number | null } | null;
}

// Keyword tables, Arabic + English. Order of checks in classifyGarment
// matters: a «فستان» is a dress even though it covers the top, a
// «طقم» is a set even though it contains a top, and «جاكيت» is
// outerwear even over a shirt. Matching is substring on the
// normalized (lowercased) category + title text.
const KIND_KEYWORDS: { kind: GarmentKind; words: string[] }[] = [
  {
    kind: "set",
    words: ["طقم", "سوت", "suit", "set", "تريننج", "بيجامة", "بيجاما", "pajama"],
  },
  {
    kind: "dress",
    words: [
      "فستان",
      "دريس",
      "dress",
      "عباية",
      "عبايه",
      "abaya",
      "اسدال",
      "إسدال",
      "جلابية",
      "جلابيه",
      "قفطان",
      "caftan",
      "jumpsuit",
      "جمبسوت",
      "سالوبيت",
    ],
  },
  {
    kind: "outer",
    words: [
      "جاكيت",
      "جاكت",
      "jacket",
      "كارديجان",
      "cardigan",
      "بالطو",
      "coat",
      "معطف",
      "فيست",
      "vest",
      "بليزر",
      "blazer",
      "كيمونو",
      "kimono",
    ],
  },
  {
    kind: "bottom",
    words: [
      "بنطلون",
      "pants",
      "trousers",
      "جينز",
      "jeans",
      "شورت",
      "shorts",
      "جيبة",
      "جيبه",
      "تنورة",
      "تنوره",
      "skirt",
      "ليجن",
      "legging",
      "برمودا",
    ],
  },
  {
    kind: "accessory",
    words: [
      "شنطة",
      "شنطه",
      "حقيبة",
      "bag",
      "حزام",
      "belt",
      "كاب",
      "cap",
      "طاقية",
      "شال",
      "scarf",
      "طرحة",
      "حجاب",
      "hijab",
      "شراب",
      "socks",
      "حذاء",
      "شوز",
      "shoes",
      "sneakers",
      "ساعة",
      "watch",
      "نضارة",
      "sunglasses",
    ],
  },
  {
    kind: "top",
    words: [
      "تيشيرت",
      "تي شيرت",
      "t-shirt",
      "tshirt",
      "tee",
      "قميص",
      "shirt",
      "بلوزة",
      "بلوزه",
      "blouse",
      "بولو",
      "polo",
      "هودي",
      "hoodie",
      "سويت شيرت",
      "sweatshirt",
      "sweater",
      "بلوفر",
      "توب",
      "top",
      "كروب",
      "crop",
      "شميز",
      "chemise",
      "تونك",
      "tunic",
      "كنزة",
      "تريكو",
      "knit",
    ],
  },
];

const AUDIENCE_KEYWORDS: { audience: Audience; words: string[] }[] = [
  {
    audience: "kids",
    words: ["أطفال", "اطفال", "kids", "kid", "children", "أولادي", "بناتي", "baby", "بيبي"],
  },
  {
    audience: "women",
    words: ["حريمي", "نسائي", "women", "woman", "ladies", "female", "بنات"],
  },
  {
    audience: "men",
    words: ["رجالي", "men", "man", "male", "شبابي"],
  },
];

function haystack(category?: string | null, title?: string | null): string {
  return `${category ?? ""} ${title ?? ""}`.toLowerCase();
}

// Underwear / loungewear is NEVER an outfit complement: suggesting a
// boxer next to a sweatshirt (Mo's screenshot) reads as a mistake and
// kills trust in the whole module. Checked before everything else,
// for candidates AND for the hero (a boxer hero gets no look).
// «بكسر» is the common misspelling of «بوكسر» seen in real catalogs.
const EXCLUDED_KEYWORDS = [
  "بوكسر",
  "بكسر",
  "اندر",
  "أندر",
  "ملابس داخلية",
  "ملابس داخليه",
  "داخلية",
  "داخليه",
  "بيجامة",
  "بيجاما",
  "بجامة",
  "بجاما",
  "لانجري",
  "كلسون",
  "boxer",
  "underwear",
  "briefs",
  "brief",
  "pajama",
  "pyjama",
  "loungewear",
  "lingerie",
];

/** True for underwear/loungewear — excluded from every look. */
export function isExcludedFromLook(
  category?: string | null,
  title?: string | null
): boolean {
  const text = haystack(category, title);
  return EXCLUDED_KEYWORDS.some((w) => text.includes(w));
}

// Garment subtype for diversification: a look holds at most ONE item
// per subtype, so two jeans (or a jeans + fabric pants) never sit
// side by side pretending to be an outfit. Long bottoms are one
// subtype on purpose; shorts/skirt are their own. Order matters:
// «بنطلون جينز» is long-bottom, «شورت جينز» is shorts (checked
// first), «جاكيت جينز» is jacket (checked before bottoms).
const SUBTYPE_KEYWORDS: { subtype: string; words: string[] }[] = [
  { subtype: "shorts", words: ["شورت", "shorts", "برمودا", "bermuda"] },
  { subtype: "skirt", words: ["جيبة", "جيبه", "تنورة", "تنوره", "skirt"] },
  {
    subtype: "jacket",
    words: ["جاكيت", "جاكت", "jacket", "بالطو", "coat", "معطف", "بليزر", "blazer"],
  },
  {
    subtype: "cardigan",
    words: ["كارديجان", "cardigan", "كيمونو", "kimono"],
  },
  { subtype: "vest", words: ["فيست", "vest"] },
  {
    subtype: "long-bottom",
    words: [
      "بنطلون",
      "جينز",
      "jeans",
      "denim",
      "pants",
      "trousers",
      "ليجن",
      "legging",
    ],
  },
  { subtype: "dress", words: ["فستان", "دريس", "dress"] },
  {
    subtype: "abaya",
    words: ["عباية", "عبايه", "abaya", "اسدال", "إسدال", "جلابية", "جلابيه", "قفطان", "caftan"],
  },
  { subtype: "set", words: ["طقم", "سوت", "suit", "تريننج"] },
  {
    subtype: "hoodie",
    words: ["هودي", "hoodie", "سويت شيرت", "sweatshirt", "sweater", "بلوفر"],
  },
  { subtype: "polo", words: ["بولو", "polo"] },
  {
    subtype: "shirt",
    words: ["قميص", "shirt", "شميز", "chemise", "بلوزة", "بلوزه", "blouse"],
  },
  {
    subtype: "tshirt",
    words: ["تيشيرت", "تي شيرت", "t-shirt", "tshirt", "tee", "توب", "top", "كروب", "crop"],
  },
  { subtype: "bag", words: ["شنطة", "شنطه", "حقيبة", "bag"] },
  { subtype: "belt", words: ["حزام", "belt"] },
  { subtype: "cap", words: ["كاب", "cap", "طاقية"] },
  {
    subtype: "scarf",
    words: ["شال", "scarf", "طرحة", "حجاب", "hijab"],
  },
  {
    subtype: "shoes",
    words: ["حذاء", "شوز", "shoes", "sneakers"],
  },
  { subtype: "socks", words: ["شراب", "socks"] },
  { subtype: "watch", words: ["ساعة", "watch"] },
  { subtype: "sunglasses", words: ["نضارة", "sunglasses"] },
];

/** Subtype key for dedupe; falls back to the garment kind so two
 *  unclassifiable complements of the same kind still dedupe. */
export function classifySubtype(
  category?: string | null,
  title?: string | null
): string {
  const text = haystack(category, title);
  for (const { subtype, words } of SUBTYPE_KEYWORDS) {
    if (words.some((w) => text.includes(w))) return subtype;
  }
  return classifyGarment(category, title);
}

/** Classify a garment from its category + title keywords. */
export function classifyGarment(
  category?: string | null,
  title?: string | null
): GarmentKind {
  const text = haystack(category, title);
  if (!text.trim()) return "unknown";
  for (const { kind, words } of KIND_KEYWORDS) {
    if (words.some((w) => text.includes(w))) return kind;
  }
  return "unknown";
}

/** Who the garment is for, when the text says so. Kids wins first so
 *  «بناتي» (girls) is never read as women via «بنات». */
export function classifyAudience(
  category?: string | null,
  title?: string | null
): Audience {
  const text = haystack(category, title);
  if (!text.trim()) return "unknown";
  for (const { audience, words } of AUDIENCE_KEYWORDS) {
    if (words.some((w) => text.includes(w))) return audience;
  }
  return "unknown";
}

/**
 * Conservative complements, in preference order. A top wants a bottom
 * first; a dress wants a layer over it, not another dress; a set is
 * already an outfit, so only a layer/accessory makes sense. Unknown
 * gets nothing — the caller falls back to honest «منتجات مشابهة».
 */
export function complementKinds(kind: GarmentKind): GarmentKind[] {
  switch (kind) {
    case "top":
      return ["bottom", "outer", "accessory"];
    case "bottom":
      return ["top", "outer", "accessory"];
    case "dress":
      return ["outer", "accessory"];
    case "outer":
      return ["top", "bottom", "dress"];
    case "set":
      return ["outer", "accessory"];
    case "accessory":
      return ["top", "dress", "bottom"];
    default:
      return [];
  }
}

/** Audiences may mix only when one side is unknown or both agree —
 *  never suggest a kids' piece with an adult look or vice versa. */
export function audiencesCompatible(a: Audience, b: Audience): boolean {
  return a === "unknown" || b === "unknown" || a === b;
}

/** In stock = some variant has stock; legacy products (no variants)
 *  count as available, matching productHasStock in creative-display. */
export function candidateHasStock(candidate: {
  variants?: { stock?: number | null }[] | null;
}): boolean {
  const variants = candidate.variants ?? [];
  if (variants.length === 0) return true;
  return variants.some((v) => (v.stock ?? 0) > 0);
}


/**
 * ZOMA-ready age/gender compatibility for a complete-look/bundle
 * piece against its hero:
 * - age ranges must OVERLAP (a 4-8y piece never joins a newborn
 *   bundle); when the hero carries an age range, a candidate with
 *   NO age data is excluded — we never guess a child's age;
 * - a newborn hero (max ≤ 6 months) only takes newborn pieces
 *   (starts ≤ 3 months, ends ≤ 12 months);
 * - gender must match or be unisex: a girls' dress never gets boys'
 *   items and vice versa. Gender comes from the facet, falling back
 *   to بناتي/فستان vs ولادي wording; an unset candidate (e.g. a
 *   neutral accessory) is allowed.
 */
export function lookGenderOf(product: {
  gender?: string | null;
  title?: string | null;
  category?: string | null;
}): "girls" | "boys" | "unisex" | null {
  if (
    product.gender === "girls" ||
    product.gender === "boys" ||
    product.gender === "unisex"
  ) {
    return product.gender;
  }
  const text = haystack(product.category, product.title);
  if (/بناتي|للبنات|فستان|girls/.test(text)) return "girls";
  if (/ولادي|أولادي|اولادي|للولاد|boys/.test(text)) return "boys";
  return null;
}

export function ageRangesOverlap(
  a: LookAgeGender,
  b: LookAgeGender
): boolean {
  if (
    a.ageMinMonths == null ||
    a.ageMaxMonths == null ||
    b.ageMinMonths == null ||
    b.ageMaxMonths == null
  ) {
    return false;
  }
  return a.ageMinMonths < b.ageMaxMonths && b.ageMinMonths < a.ageMaxMonths;
}

export function lookAgeGenderCompatible(
  hero: LookAgeGender & { title?: string | null; category?: string | null },
  candidate: LookAgeGender & {
    title?: string | null;
    category?: string | null;
  }
): boolean {
  const heroGender = lookGenderOf(hero);
  const candidateGender = lookGenderOf(candidate);
  if (
    (heroGender === "girls" || heroGender === "boys") &&
    candidateGender !== null &&
    candidateGender !== "unisex" &&
    candidateGender !== heroGender
  ) {
    return false;
  }
  const heroHasAge = hero.ageMinMonths != null && hero.ageMaxMonths != null;
  if (!heroHasAge) return true;
  if (!ageRangesOverlap(hero, candidate)) return false;
  // Newborn bundle: only newborn pieces, never a wide toddler range
  // that merely overlaps the first months.
  if ((hero.ageMaxMonths as number) <= 6) {
    return (
      (candidate.ageMinMonths as number) <= 3 &&
      (candidate.ageMaxMonths as number) <= 12
    );
  }
  return true;
}

/**
 * Ranking: real units sold first, then real Bayesian rating score,
 * then newest. Zero/unknown sales sink; ties keep input order
 * (Array.sort is stable).
 */
export function compareLookCandidates(
  a: LookCandidate,
  b: LookCandidate
): number {
  const sold = (b.soldQuantity ?? 0) - (a.soldQuantity ?? 0);
  if (sold !== 0) return sold;
  const rating =
    (b.ratingSummary?.score ?? 0) - (a.ratingSummary?.score ?? 0);
  if (rating !== 0) return rating;
  const aTime = a.createdAt ? Date.parse(a.createdAt) : 0;
  const bTime = b.createdAt ? Date.parse(b.createdAt) : 0;
  return (Number.isNaN(bTime) ? 0 : bTime) - (Number.isNaN(aTime) ? 0 : aTime);
}

export const AUTO_LOOK_MAX = 3;

/**
 * Auto complete-the-look for one hero product: complement kinds only,
 * audience-compatible, in stock somewhere, never the hero itself,
 * never underwear/loungewear, at most ONE item per garment subtype
 * (no two jeans side by side), diversified across complement kinds.
 * Two strong complements beat three padded ones: when only one
 * complement kind honestly exists, the look caps at 2 items instead
 * of filling the third slot with a near-duplicate. Returns [] when
 * nothing honestly complements — the caller then shows same-category
 * «منتجات مشابهة» instead.
 */
export function selectAutoLook<T extends LookCandidate>(
  hero: { id: string; title: string; category: string } & LookAgeGender,
  candidates: T[],
  limit = AUTO_LOOK_MAX
): T[] {
  if (isExcludedFromLook(hero.category, hero.title)) return [];
  const heroKind = classifyGarment(hero.category, hero.title);
  const complements = complementKinds(heroKind);
  if (complements.length === 0 || limit <= 0) return [];
  const heroAudience = classifyAudience(hero.category, hero.title);

  const eligible = candidates.filter((candidate) => {
    if (candidate.id === hero.id) return false;
    if (isExcludedFromLook(candidate.category, candidate.title)) return false;
    if (!candidateHasStock(candidate)) return false;
    const kind = classifyGarment(candidate.category, candidate.title);
    if (!complements.includes(kind)) return false;
    if (!lookAgeGenderCompatible(hero, candidate)) return false;
    return audiencesCompatible(
      heroAudience,
      classifyAudience(candidate.category, candidate.title)
    );
  });

  // One honest complement kind only → hero + up to 2, never padded.
  const kindsPresent = new Set(
    eligible.map((c) => classifyGarment(c.category, c.title))
  );
  const effectiveLimit =
    kindsPresent.size <= 1 ? Math.min(limit, 2) : limit;

  const ranked = [...eligible].sort(compareLookCandidates);
  const picked: T[] = [];
  const pickedIds = new Set<string>();
  const pickedSubtypes = new Set<string>();

  const tryPick = (candidate: T): boolean => {
    if (picked.length >= effectiveLimit) return false;
    if (pickedIds.has(candidate.id)) return false;
    const subtype = classifySubtype(candidate.category, candidate.title);
    if (pickedSubtypes.has(subtype)) return false;
    picked.push(candidate);
    pickedIds.add(candidate.id);
    pickedSubtypes.add(subtype);
    return true;
  };

  // First pass: best of each complement kind, in preference order.
  for (const kind of complements) {
    if (picked.length >= effectiveLimit) break;
    const best = ranked.find(
      (c) =>
        !pickedIds.has(c.id) &&
        !pickedSubtypes.has(classifySubtype(c.category, c.title)) &&
        classifyGarment(c.category, c.title) === kind
    );
    if (best) tryPick(best);
  }
  // Second pass: fill remaining slots by overall ranking, still one
  // per subtype — a slot stays empty rather than repeat a subtype.
  for (const candidate of ranked) {
    if (picked.length >= effectiveLimit) break;
    tryPick(candidate);
  }
  return picked;
}

/**
 * One complementary suggestion for the cart: try each cart line as
 * the hero (most recent last-added first is the caller's order),
 * never suggest something already in the cart. Returns null when
 * nothing honestly complements — no suggestion beats a random one.
 */
export function selectCartSuggestion<T extends LookCandidate>(
  cartLines: ({ id: string; title: string; category: string } & LookAgeGender)[],
  candidates: T[]
): T | null {
  const inCart = new Set(cartLines.map((line) => line.id));
  const pool = candidates.filter((c) => !inCart.has(c.id));
  for (const line of cartLines) {
    const [suggestion] = selectAutoLook(line, pool, 1);
    if (suggestion) return suggestion;
  }
  return null;
}

/** Combined total of the included look items (display only — the
 *  server recomputes every price at checkout). */
export function lookTotal(
  items: { price: number; included: boolean }[]
): number {
  return items.reduce(
    (sum, item) => sum + (item.included ? Math.max(0, item.price || 0) : 0),
    0
  );
}

/**
 * True only when adding this item genuinely crosses a configured
 * free-shipping threshold — the one honest urgency line we show
 * («ضيفيه ويبقى الشحن مجاني»). Already-free or still-short carts
 * return false; no threshold configured returns false.
 */
export function crossesFreeShipping(
  subtotal: number,
  itemPrice: number,
  threshold: number
): boolean {
  if (!threshold || threshold <= 0) return false;
  if (subtotal >= threshold) return false;
  return subtotal + Math.max(0, itemPrice || 0) >= threshold;
}

/**
 * Real scarcity only: a genuinely low variant stock (1–3) may say
 * «باقي X بس» with the true count. Anything else says nothing.
 */
export function lowStockNote(stock: number | null | undefined): string | null {
  if (stock == null || stock <= 0 || stock > 3) return null;
  return stock === 1 ? "باقي قطعة واحدة بس" : `باقي ${stock} بس`;
}

/** Session-dismiss key for the cart suggestion (per suggested
 *  product, so dismissing one never hides a different future one
 *  forever, and nothing nags within the session). */
export function cartSuggestionDismissKey(productId: string): string {
  return `look-suggestion-dismissed:${productId}`;
}

/** True when the hero piece is already in the cart in the exact
 *  color/size the look would add — adding the look must not silently
 *  bump its quantity. */
export function heroAlreadyInCart(
  cartItems: { id: string; size?: string | null; color?: string | null }[],
  heroId: string,
  selection: { sizeName: string; color: string } | null
): boolean {
  if (!selection) return false;
  return cartItems.some(
    (item) =>
      item.id === heroId &&
      (item.size ?? "") === selection.sizeName &&
      (item.color ?? "") === (selection.color ?? "")
  );
}

// ---------------------------------------------------------------------
// Include-checkbox defaults (least-confusing rule, documented):
// NOTHING is checked until the shopper has chosen the hero piece's
// size — a pre-checked look total before they picked their own size
// read as a price they had already committed to. The moment the hero
// size is chosen, hero + complements check together ONCE (the look
// is the offer), the total counts checked pieces only, and from
// then on every toggle is the shopper's alone: changing the hero
// size again never re-checks a piece they unchecked.
// ---------------------------------------------------------------------

/** Initial included map: all unchecked unless hero size already chosen. */
export function initialLookIncluded(
  itemIds: string[],
  heroSizeChosen: boolean
): Record<string, boolean> {
  return Object.fromEntries(itemIds.map((id) => [id, heroSizeChosen]));
}

/**
 * The one-time auto-check when the hero size first gets chosen.
 * Already auto-checked (or hero size not chosen) → current map
 * unchanged, so manual unchecks are never overridden.
 */
export function lookIncludedAfterHeroSizeChosen(
  itemIds: string[],
  current: Record<string, boolean>,
  heroSizeChosen: boolean,
  alreadyAutoChecked: boolean
): Record<string, boolean> {
  if (!heroSizeChosen || alreadyAutoChecked) return current;
  return Object.fromEntries(itemIds.map((id) => [id, true]));
}
