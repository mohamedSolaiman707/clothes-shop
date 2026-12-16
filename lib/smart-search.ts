// Smart package 2: Egyptian-dialect search understanding.
//
// Pure, dependency-free logic (unit-tested in
// scripts/test-smart-home-search.mjs): Arabic normalization,
// colloquial synonym/intent parsing (garment + color + fit + season
// + audience + occasion), fuzzy spelling correction against the
// catalog vocabulary, and attribute-first ranking. No paid APIs —
// the "intelligence" is the store's own catalog vocabulary plus the
// synonym map below, which is exactly how Egyptian shoppers talk:
// «تيشرت اسود واسع», «حاجه للصيف», «دريس محجبات».

export interface SearchableProduct {
  id: string;
  title: string;
  category?: string | null;
  description?: string | null;
  colors?: string[] | null;
  fitType?: string | null;
  variants?: { color: string; stock: number }[] | null;
}

export type ConceptKind =
  | "garment"
  | "color"
  | "fit"
  | "season"
  | "audience"
  | "occasion";

export interface SearchConcept {
  id: string;
  kind: ConceptKind;
  /** Display chip label, e.g. «تيشيرت». */
  label: string;
  /** Query words (normalized) that mean this concept. */
  queryTerms: string[];
  /** Words looked for in product title/category/description/colors. */
  matchTerms: string[];
}

export interface ParsedIntent {
  raw: string;
  concepts: SearchConcept[];
  /** Unmatched meaningful tokens, searched literally. */
  freeTerms: string[];
  /** Spelling correction applied, if any: «قصدك: تيشيرت؟» */
  correction: { from: string; to: string } | null;
}

/** Arabic normalization: ة/ه، ي/ى، إأآ/ا، diacritics, tatweel, ؤ/ئ. */
export function normalizeArabic(text: string): string {
  return (text ?? "")
    .toLowerCase()
    .replace(/[ً-ٰٟ]/g, "") // diacritics
    .replace(/ـ/g, "") // tatweel
    .replace(/[إأآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/[^a-z0-9؀-ۿ\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function tokenize(text: string): string[] {
  const normalized = normalizeArabic(text);
  return normalized ? normalized.split(" ") : [];
}

// Words shoppers say that carry no product meaning.
const STOPWORDS = new Set(
  [
    "حاجه", "حاجة", "عايز", "عايزه", "عاوز", "عاوزه", "محتاج", "محتاجه",
    "لي", "في", "من", "علي", "على", "عندك", "عندكم", "فيه", "فيها",
    "ايه", "اي", "كده", "كدا", "بس", "او", "و", "مع", "لو", "سمحت",
    "هدوم", "لبس", "ملابس", "قطعه", "قطعة", "موديل", "شكل", "حلو",
    "حلوه", "جديد", "جديده", "شيك", "انيق", "مريح", "مريحه",
  ].map(normalizeArabic)
);

const C = (
  id: string,
  kind: ConceptKind,
  label: string,
  queryTerms: string[],
  matchTerms?: string[]
): SearchConcept => ({
  id,
  kind,
  label,
  queryTerms: queryTerms.map(normalizeArabic),
  matchTerms: (matchTerms ?? queryTerms).map(normalizeArabic),
});

export const SEARCH_CONCEPTS: SearchConcept[] = [
  // ---- Garments (Egyptian names first) ----
  C("tshirt", "garment", "تيشيرت", ["تيشيرت", "تيشرت", "تشيرت", "تي شيرت", "tshirt", "t-shirt", "تيشيرتات"]),
  C("shirt", "garment", "قميص", ["قميص", "شميز", "قمصان", "shirt"]),
  C("pants", "garment", "بنطلون", ["بنطلون", "بنطال", "بناطيل", "pants", "بنطلونات"]),
  C("jeans", "garment", "جينز", ["جينز", "جينزات", "jeans", "دنيم"]),
  C("shorts", "garment", "شورت", ["شورت", "شورتات", "shorts", "برمودا"]),
  C("dress", "garment", "فستان", ["فستان", "دريس", "فساتين", "dress", "سواريه"]),
  C("abaya", "garment", "عباية", ["عباية", "عبايه", "عبايات", "اسدال", "إسدال", "ملحفة", "ملحفه"]),
  C("skirt", "garment", "جيبة", ["جيبة", "جيبه", "جيبات", "تنورة", "تنوره", "skirt"]),
  C("hoodie", "garment", "هودي", ["هودي", "هوديز", "hoodie", "سويت شيرت", "سويتشيرت", "سويتشرت", "سويت شيرتات"]),
  C("jacket", "garment", "جاكيت", ["جاكيت", "جاكت", "جواكت", "جاكيتات", "jacket", "بالطو", "معطف"]),
  C("cardigan", "garment", "كارديجان", ["كارديجان", "كاردجان", "cardigan", "كيمونو"]),
  C("blouse", "garment", "بلوزة", ["بلوزة", "بلوزه", "بلوزات", "blouse", "توب", "top"]),
  C("pajama", "garment", "بيجامة", ["بيجامة", "بيجامه", "بجامة", "بجامه", "بيجامات", "pajama", "هوم وير", "لبس بيت"]),
  C("set", "garment", "طقم", ["طقم", "اطقم", "أطقم", "سوت", "set", "ترنج", "ترينج"]),
  C("underwear", "garment", "ملابس داخلية", ["بوكسر", "بكسر", "اندر", "أندر", "داخلي", "داخلية", "boxer"]),
  C("vest", "garment", "صديري", ["صديري", "فيست", "vest", "جيليه"]),
  // ---- Colors (dialect spellings) ----
  C("black", "color", "أسود", ["اسود", "أسود", "سودا", "black"]),
  C("white", "color", "أبيض", ["ابيض", "أبيض", "بيضا", "white", "اوف وايت", "أوف وايت"]),
  C("red", "color", "أحمر", ["احمر", "أحمر", "حمرا", "red"]),
  C("blue", "color", "أزرق", ["ازرق", "أزرق", "زرقا", "blue", "جينزي"]),
  C("navy", "color", "كحلي", ["كحلي", "navy"]),
  C("beige", "color", "بيج", ["بيج", "beige", "كريمي", "سكري"]),
  C("brown", "color", "بني", ["بني", "brown", "كافيه", "جملي", "هافان"]),
  C("gray", "color", "رمادي", ["رمادي", "رصاصي", "gray", "grey", "فضي"]),
  C("green", "color", "أخضر", ["اخضر", "أخضر", "خضرا", "green", "زيتي", "منت", "نعناعي"]),
  C("yellow", "color", "أصفر", ["اصفر", "أصفر", "صفرا", "yellow", "خردلي"]),
  C("pink", "color", "وردي", ["وردي", "بينك", "pink", "روز"]),
  C("purple", "color", "بنفسجي", ["بنفسجي", "موف", "purple", "لافندر"]),
  C("burgundy", "color", "نبيتي", ["نبيتي", "عنابي", "burgundy", "خمري"]),
  C("orange", "color", "برتقالي", ["برتقالي", "اورانج", "orange", "مرجاني"]),
  // ---- Fit ----
  C("wide", "fit", "واسع", ["واسع", "واسعة", "اوفرسايز", "أوفرسايز", "اوفر سايز", "فضفاض", "فضفاضة", "مريح واسع", "oversize", "relaxed", "بوي فريند"],
    ["واسع", "اوفرسايز", "فضفاض", "oversize", "relaxed", "وايد"]),
  C("slim", "fit", "سليم", ["سليم", "ضيق", "ضيقة", "مظبوط علي الجسم", "slim", "سكيني", "skinny"],
    ["سليم", "ضيق", "slim", "سكيني", "skinny"]),
  C("regular", "fit", "عادي", ["عادي", "ريجولر", "regular", "مظبوط"], ["عادي", "regular"]),
  // ---- Season ----
  C("summer", "season", "صيفي", ["صيفي", "صيفية", "للصيف", "الصيف", "خفيف", "خفيفة", "نص كم", "نصف كم", "summer"],
    ["صيفي", "صيف", "خفيف", "نص كم", "شورت", "قطن"]),
  C("winter", "season", "شتوي", ["شتوي", "شتوية", "للشتا", "للشتاء", "الشتا", "تقيل", "ثقيل", "دافي", "winter"],
    ["شتوي", "شتا", "تقيل", "صوف", "جوخ", "هودي", "سويت", "فرو", "مبطن"]),
  // ---- Audience ----
  C("women", "audience", "حريمي", ["حريمي", "نسائي", "ستاتي", "بنات", "women", "ladies"],
    ["حريمي", "نسائي", "بناتي", "فستان", "عباية", "جيبة", "بلوزة"]),
  C("men", "audience", "رجالي", ["رجالي", "شبابي", "رجال", "men", "شباب"],
    ["رجالي", "شبابي", "رجال"]),
  C("kids", "audience", "أطفال", ["اطفال", "أطفال", "عيال", "اولادي", "أولادي", "kids", "بيبي", "رضع"],
    ["اطفال", "اولادي", "بيبي", "kids"]),
  C("hijab", "audience", "محجبات", ["محجبات", "محجبة", "محتشم", "محتشمة", "طويل", "طويلة", "شرعي"],
    ["محجبات", "محتشم", "عباية", "اسدال", "طويل"]),
  // ---- Occasion ----
  C("outing", "occasion", "خروج", ["خروج", "للخروج", "سهرة", "سهره", "مناسبة", "مناسبه", "فرح", "خطوبة"],
    ["خروج", "سهرة", "مناسبة", "سواريه"]),
  C("home", "occasion", "بيت", ["بيت", "للبيت", "نوم", "استرخاء"],
    ["بيت", "بيجامة", "هوم"]),
  C("sport", "occasion", "رياضي", ["رياضي", "رياضية", "جيم", "تمرين", "سبورت", "sport"],
    ["رياضي", "جيم", "سبورت", "ترنج"]),
];

const conceptByQueryTerm = new Map<string, SearchConcept>();
for (const concept of SEARCH_CONCEPTS) {
  for (const term of concept.queryTerms) {
    if (!conceptByQueryTerm.has(term)) conceptByQueryTerm.set(term, concept);
  }
}

/** Levenshtein edit distance, capped early for speed. */
export function editDistance(a: string, b: string, cap = 3): number {
  if (Math.abs(a.length - b.length) > cap) return cap + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
      rowMin = Math.min(rowMin, cur[j]);
    }
    if (rowMin > cap) return cap + 1;
    prev = cur;
  }
  return prev[b.length];
}

function fuzzyConcept(
  token: string,
  catalogVocab: string[]
): { concept: SearchConcept | null; correctedTo: string | null } {
  if (token.length < 3) return { concept: null, correctedTo: null };
  const maxDist = token.length >= 6 ? 2 : 1;
  let best: { term: string; dist: number } | null = null;
  const consider = (term: string) => {
    if (term.includes(" ")) return;
    const dist = editDistance(token, term, maxDist);
    if (dist > 0 && dist <= maxDist && (!best || dist < best.dist)) {
      best = { term, dist };
    }
  };
  for (const term of Array.from(conceptByQueryTerm.keys())) consider(term);
  if (!best) for (const term of catalogVocab) consider(term);
  if (!best) return { concept: null, correctedTo: null };
  const found = best as { term: string; dist: number };
  return {
    concept: conceptByQueryTerm.get(found.term) ?? null,
    correctedTo: found.term,
  };
}

/**
 * Parse a shopper query into concepts + free terms.
 * Multi-word phrases («سويت شيرت», «اوفر سايز») match first, then
 * single tokens, then fuzzy correction for what is left.
 */
export function parseIntent(
  query: string,
  catalogVocab: string[] = []
): ParsedIntent {
  const normalized = normalizeArabic(query);
  const concepts: SearchConcept[] = [];
  const seen = new Set<string>();
  const addConcept = (concept: SearchConcept) => {
    if (!seen.has(concept.id)) {
      seen.add(concept.id);
      concepts.push(concept);
    }
  };

  let rest = ` ${normalized} `;
  // Phrase terms first (longest first so «سويت شيرت» beats «شيرت»).
  const phrases = Array.from(conceptByQueryTerm.entries())
    .filter(([term]) => term.includes(" "))
    .sort((a, b) => b[0].length - a[0].length);
  for (const [term, concept] of phrases) {
    if (rest.includes(` ${term} `)) {
      addConcept(concept);
      rest = rest.replace(` ${term} `, " ");
    }
  }

  const freeTerms: string[] = [];
  let correction: ParsedIntent["correction"] = null;
  for (const token of tokenize(rest)) {
    if (STOPWORDS.has(token)) continue;
    const concept = conceptByQueryTerm.get(token);
    if (concept) {
      addConcept(concept);
      continue;
    }
    const fuzzy = fuzzyConcept(token, catalogVocab);
    if (fuzzy.concept) {
      addConcept(fuzzy.concept);
      if (!correction && fuzzy.correctedTo) {
        correction = { from: token, to: fuzzy.concept.label };
      }
      continue;
    }
    if (fuzzy.correctedTo) {
      freeTerms.push(fuzzy.correctedTo);
      if (!correction) correction = { from: token, to: fuzzy.correctedTo };
      continue;
    }
    freeTerms.push(token);
  }

  return { raw: query, concepts, freeTerms, correction };
}

function productText(product: SearchableProduct): string {
  return normalizeArabic(
    [
      product.title,
      product.category ?? "",
      product.description ?? "",
      ...(product.colors ?? []),
      ...(product.variants ?? []).map((v) => v.color),
    ].join(" ")
  );
}

const KIND_WEIGHT: Record<ConceptKind, number> = {
  garment: 50,
  color: 30,
  audience: 18,
  fit: 20,
  season: 15,
  occasion: 12,
};

export function scoreProduct(
  product: SearchableProduct,
  intent: ParsedIntent
): number {
  const text = productText(product);
  const title = normalizeArabic(product.title);
  const titleCategory = normalizeArabic(
    `${product.title} ${product.category ?? ""}`
  );
  // Exact garment type beats related: what the product IS (title /
  // category garment) outranks a garment merely mentioned in the
  // description. A sweatshirt whose description says «يتلبس فوق
  // تيشيرت» is not a تيشيرت result — description-only garment matches
  // score weakly (never "strong"), and a title/category that clearly
  // names a DIFFERENT garment demotes the product below exact types.
  const queryGarments = intent.concepts.filter((c) => c.kind === "garment");
  const titleGarments = SEARCH_CONCEPTS.filter(
    (c) =>
      c.kind === "garment" &&
      c.matchTerms.some((term) => titleCategory.includes(term))
  );
  const conflictingGarment =
    queryGarments.length > 0 &&
    titleGarments.length > 0 &&
    !titleGarments.some((c) => queryGarments.some((q) => q.id === c.id));

  let score = 0;
  for (const concept of intent.concepts) {
    const inTitleCategory = concept.matchTerms.some((term) =>
      titleCategory.includes(term)
    );
    let matched = concept.matchTerms.some((term) => text.includes(term));
    if (!matched && concept.kind === "fit") {
      if (concept.id === "wide" && product.fitType === "oversize") matched = true;
      if (concept.id === "slim" && product.fitType === "slim") matched = true;
      if (concept.id === "regular" && (!product.fitType || product.fitType === "regular")) matched = true;
    }
    if (matched) {
      if (concept.kind === "garment" && !inTitleCategory) {
        // Related mention only (description/colors): weak signal.
        score += 15;
      } else {
        score += KIND_WEIGHT[concept.kind];
        if (concept.matchTerms.some((term) => title.includes(term))) score += 8;
      }
    }
  }
  if (conflictingGarment) score -= 40;
  for (const term of intent.freeTerms) {
    if (title.includes(term)) score += 25;
    else if (text.includes(term)) score += 10;
  }
  return score;
}

export interface SmartSearchResult<T extends SearchableProduct> {
  results: T[];
  intent: ParsedIntent;
  /** True when exact intent found nothing and closest matches show. */
  relaxed: boolean;
}

/**
 * Rank catalog by parsed intent. Exact attribute matches first;
 * when nothing matches the full intent, relax the weakest concept
 * instead of returning a bare empty page.
 */
export function smartSearch<T extends SearchableProduct>(
  products: T[],
  query: string
): SmartSearchResult<T> {
  const vocab = new Set<string>();
  for (const p of products) {
    for (const token of tokenize(`${p.title} ${p.category ?? ""}`)) {
      if (token.length >= 3) vocab.add(token);
    }
  }
  const intent = parseIntent(query, Array.from(vocab));
  // Review-fixes-2: underwear never surfaces for season/intent
  // searches («حاجه للصيف») — only when explicitly asked for.
  const wantsUnderwear = intent.concepts.some((c) => c.id === "underwear");
  const pool = wantsUnderwear
    ? products
    : products.filter((product) => !isUnderwearProduct(product));
  const scored = pool
    .map((product) => ({ product, score: scoreProduct(product, intent) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => {
      const aOut = isSoldOut(a.product) ? 1 : 0;
      const bOut = isSoldOut(b.product) ? 1 : 0;
      if (aOut !== bOut) return aOut - bOut;
      return b.score - a.score;
    });

  const maxScore =
    intent.concepts.reduce((sum, c) => sum + KIND_WEIGHT[c.kind] + 8, 0) +
    intent.freeTerms.length * 25;
  const strong = scored.filter((e) => e.score >= Math.max(20, maxScore * 0.65));

  if (strong.length > 0) {
    // Sold-out below ALL in-stock; shown only when nothing in stock.
    const inStock = strong.filter((e) => !isSoldOut(e.product));
    const chosen = inStock.length > 0 ? inStock : strong;
    return { results: chosen.map((e) => e.product), intent, relaxed: false };
  }
  // Closest matches: anything with a real partial match, best first.
  return {
    results: scored.slice(0, 12).map((e) => e.product),
    intent,
    relaxed: scored.length > 0,
  };
}

/** Dropdown suggestions: concept labels + product titles matching prefix. */
export function searchSuggestions(
  query: string,
  products: SearchableProduct[],
  limit = 6
): string[] {
  const q = normalizeArabic(query);
  if (q.length < 2) return [];
  const out: string[] = [];
  const push = (value: string) => {
    if (value && !out.includes(value) && out.length < limit) out.push(value);
  };
  for (const concept of SEARCH_CONCEPTS) {
    if (
      concept.queryTerms.some((term) => term.startsWith(q)) ||
      normalizeArabic(concept.label).startsWith(q)
    ) {
      push(concept.label);
    }
  }
  const qTokens = q.split(" ").filter(Boolean);
  for (const product of products) {
    const title = normalizeArabic(product.title);
    const category = normalizeArabic(product.category ?? "");
    if (
      title.includes(q) ||
      qTokens.every((token) => title.includes(token) || category.includes(token))
    ) {
      push(product.title);
    }
    if (out.length >= limit) break;
  }
  return out;
}

const UNDERWEAR_TERMS = ["بوكسر", "بكسر", "اندر", "ملابس داخليه", "داخلي", "boxer", "underwear", "brief"].map(normalizeArabic);

/** Underwear by title/category (excluded unless explicitly searched). */
export function isUnderwearProduct(product: SearchableProduct): boolean {
  const text = normalizeArabic(`${product.title} ${product.category ?? ""}`);
  return UNDERWEAR_TERMS.some((term) => text.includes(term));
}

/** Sold out everywhere (legacy no-variant products count as available). */
export function isSoldOut(product: SearchableProduct): boolean {
  const variants = product.variants ?? [];
  return variants.length > 0 && variants.every((v) => (v.stock ?? 0) <= 0);
}

/** Remove one intent concept from the raw query — compound phrases
 *  («سويت شيرت») included, not just single words. */
export function removeConceptFromQuery(
  query: string,
  concept: SearchConcept
): string {
  let rest = ` ${normalizeArabic(query)} `;
  const phrases = [concept.label, ...concept.queryTerms]
    .map(normalizeArabic)
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  for (const phrase of phrases) {
    rest = rest.split(` ${phrase} `).join(" ");
  }
  return rest.replace(/\s+/g, " ").trim();
}
