// Complete-look unit checks — run: node scripts/test-complete-look.mjs
// Transpiles lib/complete-look.ts with the project's own typescript
// devDependency (no new packages) and exercises the pure logic:
// classification, complement rules, audience guard, ranking by real
// sales/rating/newest, diversification, cart suggestion, totals,
// free-shipping crossing honesty, real-scarcity note, dismiss key.

import { readFileSync, writeFileSync, mkdtempSync } from "fs";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { fileURLToPath, pathToFileURL } from "url";
import ts from "typescript";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = mkdtempSync(join(tmpdir(), "complete-look-"));
const source = readFileSync(join(root, "lib", "complete-look.ts"), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2020,
  },
});
const modulePath = join(dir, "complete-look.mjs");
writeFileSync(modulePath, outputText);
const look = await import(pathToFileURL(modulePath).href);

let passed = 0;
let failed = 0;
function check(name, condition) {
  if (condition) {
    passed += 1;
  } else {
    failed += 1;
    console.error(`FAIL: ${name}`);
  }
}
function eq(name, actual, expected) {
  check(
    `${name} (got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)})`,
    JSON.stringify(actual) === JSON.stringify(expected)
  );
}

const {
  classifyGarment,
  classifySubtype,
  isExcludedFromLook,
  classifyAudience,
  complementKinds,
  audiencesCompatible,
  selectAutoLook,
  selectCartSuggestion,
  lookTotal,
  crossesFreeShipping,
  lowStockNote,
  cartSuggestionDismissKey,
} = look;

// --- Classification (Arabic + English, order matters) ---
eq("t-shirt is top", classifyGarment("رجالي", "تيشيرت بولو أبيض"), "top");
eq("jeans is bottom", classifyGarment("رجالي", "بنطلون جينز"), "bottom");
eq("dress wins over top words", classifyGarment("حريمي", "فستان صيفي"), "dress");
eq("abaya is dress", classifyGarment("حريمي", "عباية سوداء"), "dress");
eq("cardigan is outer", classifyGarment("حريمي", "كارديجان كتان"), "outer");
eq("set wins", classifyGarment("حريمي", "طقم قطعتين"), "set");
eq("bag is accessory", classifyGarment("حريمي", "شنطة جلد"), "accessory");
eq("english hoodie", classifyGarment("Men", "Relaxed hoodie"), "top");
eq("unknown stays unknown", classifyGarment("عام", "منتج غامض"), "unknown");
eq("empty is unknown", classifyGarment("", ""), "unknown");

// --- Audience ---
eq("kids audience", classifyAudience("أطفال", "تيشيرت أولادي"), "kids");
eq("girls is kids not women", classifyAudience("بناتي", "فستان"), "kids");
eq("women audience", classifyAudience("حريمي", "بلوزة"), "women");
eq("men audience", classifyAudience("رجالي", "قميص"), "men");
check("kids vs men incompatible", !audiencesCompatible("kids", "men"));
check("unknown mixes with anyone", audiencesCompatible("unknown", "women"));
check("same audience ok", audiencesCompatible("women", "women"));

// --- Complement rules ---
eq("top complements", complementKinds("top"), ["bottom", "outer", "accessory"]);
eq("dress complements", complementKinds("dress"), ["outer", "accessory"]);
eq("unknown complements none", complementKinds("unknown"), []);

// --- Auto look selection ---
const hero = { id: "hero", title: "تيشيرت بولو", category: "رجالي" };
const cand = (id, title, category, extra = {}) => ({
  id,
  title,
  category,
  variants: [{ stock: 5 }],
  ...extra,
});
const pool = [
  cand("jeans", "بنطلون جينز", "رجالي", { soldQuantity: 10 }),
  cand("shorts", "شورت صيفي", "رجالي", { soldQuantity: 30 }),
  cand("jacket", "جاكيت جينز", "رجالي", { soldQuantity: 5 }),
  cand("tee2", "تيشيرت أسود", "رجالي", { soldQuantity: 99 }),
  cand("dress", "فستان", "حريمي", { soldQuantity: 99 }),
  cand("kids-pants", "بنطلون أطفال", "أطفال", { soldQuantity: 99 }),
  cand("soldout", "بنطلون قماش", "رجالي", {
    soldQuantity: 99,
    variants: [{ stock: 0 }],
  }),
  cand("hero", "تيشيرت بولو", "رجالي", { soldQuantity: 99 }),
];
const auto = selectAutoLook(hero, pool);
eq(
  "auto look: diversified complements, best sellers first",
  auto.map((p) => p.id),
  ["shorts", "jacket", "jeans"]
);
check("auto look never same-kind top", !auto.some((p) => p.id === "tee2"));
check("auto look never cross-audience", !auto.some((p) => p.id === "dress"));
check("auto look never kids for men", !auto.some((p) => p.id === "kids-pants"));
check("auto look never sold out", !auto.some((p) => p.id === "soldout"));
check("auto look never hero itself", !auto.some((p) => p.id === "hero"));

// Ranking tie-breaks: rating, then newest. All one complement kind
// (bottom), so the look caps at 2 strong items — never padded to 3.
const tiePool = [
  cand("old", "بنطلون أ", "رجالي", {
    soldQuantity: 5,
    ratingSummary: { score: 4 },
    createdAt: "2026-01-01T00:00:00Z",
  }),
  cand("new", "شورت ب", "رجالي", {
    soldQuantity: 5,
    ratingSummary: { score: 4 },
    createdAt: "2026-12-01T00:00:00Z",
  }),
  cand("rated", "جيبة ج", "رجالي", {
    soldQuantity: 5,
    ratingSummary: { score: 4.8 },
    createdAt: "2026-01-01T00:00:00Z",
  }),
];
eq(
  "ranking: sales > rating > newest, one kind caps at 2",
  selectAutoLook(hero, tiePool, 3).map((p) => p.id),
  ["rated", "new"]
);

// Unknown hero kind → no auto look (honest similar fallback upstream).
eq(
  "unknown hero gets no auto look",
  selectAutoLook({ id: "x", title: "منتج", category: "عام" }, pool),
  []
);
// Dress hero wants outer/accessory, not bottoms.
eq(
  "dress look is layer + accessory",
  selectAutoLook(
    { id: "d", title: "فستان سهرة", category: "حريمي" },
    [
      cand("cardigan", "كارديجان", "حريمي", { soldQuantity: 3 }),
      cand("bag", "شنطة", "حريمي", { soldQuantity: 2 }),
      cand("skirt", "جيبة", "حريمي", { soldQuantity: 50 }),
    ]
  ).map((p) => p.id),
  ["cardigan", "bag"]
);
// Legacy product without variants counts as available.
eq(
  "legacy no-variant candidate eligible",
  selectAutoLook(hero, [
    { id: "legacy", title: "بنطلون", category: "رجالي" },
  ]).map((p) => p.id),
  ["legacy"]
);

// --- Underwear/loungewear exclusion + subtype dedupe (Mo screenshot:
// sweatshirt hero suggested jeans + slim jeans + boxer shorts) ---
check("boxer excluded", isExcludedFromLook("رجالي", "بوكسر قطن"));
check("misspelled بكسر excluded", isExcludedFromLook("رجالي", "بكسر شورت رجالي"));
check("pajama excluded", isExcludedFromLook("حريمي", "بيجامة شتوي"));
check("underwear excluded", isExcludedFromLook("Men", "Cotton underwear"));
check("briefs excluded", isExcludedFromLook("Men", "Briefs pack"));
check("pyjama excluded", isExcludedFromLook("Women", "Pyjama set"));
check("jeans not excluded", !isExcludedFromLook("رجالي", "بنطلون جينز"));
eq("jeans subtype", classifySubtype("رجالي", "بنطلون جينز سليم فيت"), "long-bottom");
eq("fabric pants same subtype as jeans", classifySubtype("رجالي", "بنطلون قماش"), "long-bottom");
eq("shorts own subtype", classifySubtype("رجالي", "شورت صيفي"), "shorts");
eq("denim jacket is jacket not bottom", classifySubtype("رجالي", "جاكيت جينز"), "jacket");
eq(
  "screenshot case: one jeans only, no boxer, no padding",
  selectAutoLook(
    { id: "sweat", title: "Sweatshirts Relaxed fit printed", category: "رجالي" },
    [
      cand("jeans1", "بنطلون جينز", "رجالي", { soldQuantity: 50 }),
      cand("jeans2", "بنطلون جينز سليم فيت", "رجالي", { soldQuantity: 40 }),
      cand("boxer", "بكسر شورت رجالي", "رجالي", { soldQuantity: 99 }),
    ]
  ).map((p) => p.id),
  ["jeans1"]
);
eq(
  "underwear never in look even as best seller",
  selectAutoLook(hero, [
    cand("boxer", "بوكسر", "رجالي", { soldQuantity: 99 }),
    cand("pajama", "بيجامة رجالي", "رجالي", { soldQuantity: 98 }),
    cand("jeans", "بنطلون جينز", "رجالي", { soldQuantity: 1 }),
  ]).map((p) => p.id),
  ["jeans"]
);
eq(
  "boxer hero gets no look",
  selectAutoLook({ id: "b", title: "بوكسر قطن", category: "رجالي" }, pool),
  []
);
eq(
  "two long bottoms deduped, shorts fills instead",
  selectAutoLook(hero, [
    cand("jeans", "بنطلون جينز", "رجالي", { soldQuantity: 50 }),
    cand("pants", "بنطلون قماش", "رجالي", { soldQuantity: 49 }),
    cand("shorts", "شورت", "رجالي", { soldQuantity: 1 }),
    cand("jacket", "جاكيت", "رجالي", { soldQuantity: 1 }),
  ]).map((p) => p.id),
  ["jeans", "jacket", "shorts"]
);
eq(
  "cart suggestion never underwear",
  selectCartSuggestion(
    [{ id: "tee", title: "تيشيرت", category: "رجالي" }],
    [
      cand("boxer", "بوكسر", "رجالي", { soldQuantity: 99 }),
      cand("jeans", "بنطلون جينز", "رجالي", { soldQuantity: 1 }),
    ]
  )?.id,
  "jeans"
);

// --- Cart suggestion ---
eq(
  "cart suggestion complements, excludes in-cart",
  selectCartSuggestion(
    [{ id: "jeans", title: "بنطلون جينز", category: "رجالي" }],
    pool
  )?.id,
  "tee2"
);
eq(
  "cart suggestion null when nothing complements",
  selectCartSuggestion(
    [{ id: "x", title: "منتج غامض", category: "عام" }],
    pool
  ),
  null
);

// --- Totals ---
eq(
  "look total sums included only",
  lookTotal([
    { price: 500, included: true },
    { price: 700, included: false },
    { price: 300, included: true },
  ]),
  800
);
eq("look total empty", lookTotal([]), 0);

// --- Free-shipping crossing honesty ---
check("crossing true when item reaches threshold", crossesFreeShipping(800, 250, 1000));
check("no crossing when still short", !crossesFreeShipping(800, 100, 1000));
check("no line when already free", !crossesFreeShipping(1200, 100, 1000));
check("no line without threshold", !crossesFreeShipping(800, 500, 0));

// --- Real scarcity only ---
eq("stock 1 note", lowStockNote(1), "باقي قطعة واحدة بس");
eq("stock 3 note", lowStockNote(3), "باقي 3 بس");
eq("stock 4 silent", lowStockNote(4), null);
eq("stock 0 silent", lowStockNote(0), null);
eq("stock unknown silent", lowStockNote(undefined), null);

// --- Dismiss key ---
eq(
  "dismiss key per product",
  cartSuggestionDismissKey("abc"),
  "look-suggestion-dismissed:abc"
);

// --- Look picker photo follows selected color (lib/images) ---
const transpile = (file) =>
  ts.transpileModule(readFileSync(join(root, "lib", file), "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2020,
    },
  }).outputText;
writeFileSync(join(dir, "ai-model-shared.mjs"), transpile("ai-model-shared.ts"));
writeFileSync(
  join(dir, "images.mjs"),
  transpile("images.ts").replace(
    "@/lib/ai-model-shared",
    "./ai-model-shared.mjs"
  )
);
const { imageUrlForColor } = await import(
  pathToFileURL(join(dir, "images.mjs")).href
);
const polo = {
  imageURLs: ["generic.jpg", "white.jpg", "red.jpg"],
  images: [
    { url: "generic.jpg", color: null },
    { url: "white.jpg", color: "أبيض" },
    { url: "red.jpg", color: "أحمر" },
  ],
};
eq("tagged color photo wins over generic first", imageUrlForColor(polo, "أحمر"), "red.jpg");
eq("other tagged color", imageUrlForColor(polo, "أبيض"), "white.jpg");
eq("untagged color falls back to generic", imageUrlForColor(polo, "أزرق"), "generic.jpg");
eq("no color selected shows generic", imageUrlForColor(polo, null), "generic.jpg");
eq(
  "legacy product without tags stays generic",
  imageUrlForColor({ imageURLs: ["a.jpg", "b.jpg"] }, "أحمر"),
  "a.jpg"
);
eq(
  "all tagged, unknown color falls back to first",
  imageUrlForColor(
    { images: [{ url: "r.jpg", color: "أحمر" }] },
    "أزرق"
  ),
  "r.jpg"
);
eq("no photos is null", imageUrlForColor({ imageURLs: [] }, "أحمر"), null);

console.log(`\ncomplete-look: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
