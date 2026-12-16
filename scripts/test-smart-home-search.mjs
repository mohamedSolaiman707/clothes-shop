// Smart package 2 unit checks — run: node scripts/test-smart-home-search.mjs
// Transpiles lib/smart-search.ts + lib/taste-profile.ts with the
// project's own typescript devDependency (no new packages) and
// exercises: Arabic normalization, dialect synonyms, intent parsing,
// fuzzy spelling correction, attribute ranking, relaxed closest
// matches, suggestions, taste scoring/decay/size-first/diversify/clear.

import { readFileSync, writeFileSync, mkdtempSync } from "fs";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { fileURLToPath, pathToFileURL } from "url";
import ts from "typescript";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = mkdtempSync(join(tmpdir(), "smart-home-search-"));
async function loadLib(name) {
  const source = readFileSync(join(root, "lib", `${name}.ts`), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2020,
    },
  });
  const modulePath = join(dir, `${name}.mjs`);
  writeFileSync(modulePath, outputText);
  return import(pathToFileURL(modulePath).href);
}
const search = await loadLib("smart-search");
const taste = await loadLib("taste-profile");

let passed = 0;
let failed = 0;
function check(name, condition) {
  if (condition) passed += 1;
  else {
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

// ---- Normalization ----
eq("normalize ة/إ/ى", search.normalizeArabic("عباية إسدال على"), "عبايه اسدال علي");
eq("normalize diacritics/tatweel", search.normalizeArabic("تيشـيرتٌ"), "تيشيرت");
eq("normalize latin lower", search.normalizeArabic("T-Shirt XL"), "t shirt xl");

// ---- Intent parsing: dialect ----
const catalog = [
  { id: "1", title: "تيشيرت قطن أسود واسع", category: "تيشيرتات", colors: ["أسود"], fitType: "oversize", variants: [{ color: "أسود", stock: 5, size: { name: "XL" } }] },
  { id: "2", title: "تيشيرت أبيض سليم", category: "تيشيرتات", colors: ["أبيض"], fitType: "slim", variants: [{ color: "أبيض", stock: 3, size: { name: "M" } }] },
  { id: "3", title: "فستان صيفي وردي", category: "فساتين", colors: ["وردي"], variants: [{ color: "وردي", stock: 2, size: { name: "L" } }] },
  { id: "4", title: "هودي شتوي تقيل كحلي", category: "سويت شيرتات", colors: ["كحلي"], variants: [{ color: "كحلي", stock: 4, size: { name: "XL" } }] },
  { id: "5", title: "بنطلون جينز أزرق", category: "بناطيل", colors: ["أزرق"], variants: [{ color: "أزرق", stock: 6, size: { name: "32" } }] },
  { id: "6", title: "عباية محجبات سوداء طويلة", category: "عبايات", colors: ["أسود"], variants: [{ color: "أسود", stock: 2, size: { name: "L" } }] },
  { id: "7", title: "شورت صيفي بيج", category: "شورتات", colors: ["بيج"], variants: [{ color: "بيج", stock: 0, size: { name: "M" } }] },
];

const intent1 = search.parseIntent("تيشرت اسود واسع");
eq(
  "dialect intent garment+color+fit",
  intent1.concepts.map((c) => c.id),
  ["tshirt", "black", "wide"]
);

const intent2 = search.parseIntent("حاجه للصيف");
eq("summer intent, stopword dropped", intent2.concepts.map((c) => c.id), ["summer"]);
eq("summer free terms empty", intent2.freeTerms, []);

const intent3 = search.parseIntent("دريس محجبات");
check("دريس = فستان", intent3.concepts.some((c) => c.id === "dress"));
check("محجبات audience", intent3.concepts.some((c) => c.id === "hijab"));

const intent4 = search.parseIntent("سويت شيرت");
eq("phrase سويت شيرت = هودي", intent4.concepts.map((c) => c.id), ["hoodie"]);

// ---- Fuzzy spelling correction ----
const intent5 = search.parseIntent("تيشيرط اسود");
check("misspelled تيشيرط corrected to tshirt", intent5.concepts.some((c) => c.id === "tshirt"));
check("correction reported", !!intent5.correction);
eq("edit distance 1", search.editDistance("تيشيرط", "تيشيرت"), 1);

// ---- Ranking ----
const r1 = search.smartSearch(catalog, "تيشرت اسود واسع");
eq("exact attribute match first", r1.results[0]?.id, "1");
check("exact search not relaxed", r1.relaxed === false);

const r2 = search.smartSearch(catalog, "حاجه للصيف");
check("summer finds dress/short", r2.results.some((p) => p.id === "3"));

const r3 = search.smartSearch(catalog, "فستان اسود");
check("no exact dress+black -> relaxed closest", r3.relaxed === true && r3.results.length > 0);

const r4 = search.smartSearch(catalog, "xyzqq");
eq("gibberish -> empty, not fake", r4.results, []);

const r5 = search.smartSearch(catalog, "هودي");
eq("hoodie found", r5.results[0]?.id, "4");

const suggestions = search.searchSuggestions("تيش", catalog);
check("suggestions include تيشيرت", suggestions.includes("تيشيرت"));

// ---- Taste profile ----
let profile = taste.emptyTasteProfile(1000);
check("cold start: not enough signal", !taste.hasEnoughTasteSignal(profile));

const dress = { id: "d1", category: "فساتين", colors: ["وردي"] };
profile = taste.recordTasteSignal(profile, dress, "view", { now: 2000 });
profile = taste.recordTasteSignal(profile, { id: "d2", category: "فساتين", colors: ["أسود"] }, "view", { now: 3000 });
profile = taste.recordTasteSignal(profile, { id: "d3", category: "فساتين", colors: ["وردي"] }, "view", { now: 4000 });
check("3 views = enough signal", taste.hasEnoughTasteSignal(profile));
check("category learned", profile.categories["فساتين"] > 2.9);

profile = taste.recordTasteSignal(
  profile,
  { id: "d9", category: "فساتين", colors: ["وردي"] },
  "purchase",
  { size: "XL", color: "وردي", now: 5000 }
);
eq("purchased size learned", taste.topTasteKey(profile.sizes), "XL");
check("purchased id stored", profile.purchasedIds.includes("d9"));

// Decay: 28 days later category weight roughly quarters.
const later = 5000 + 28 * 24 * 60 * 60 * 1000;
const decayed = taste.recordTasteSignal(profile, { id: "x", category: "بناطيل" }, "view", { now: later });
check("decay reduces old taste", decayed.categories["فساتين"] < profile.categories["فساتين"] / 2);

// Ranking: her category + her size first, purchased excluded, sold-out excluded.
const shop = [
  { id: "d9", category: "فساتين", colors: ["وردي"], variants: [{ color: "وردي", stock: 2, size: { name: "XL" } }] },
  { id: "d10", category: "فساتين", colors: ["وردي"], variants: [{ color: "وردي", stock: 2, size: { name: "XL" } }] },
  { id: "d11", category: "فساتين", colors: ["أزرق"], variants: [{ color: "أزرق", stock: 2, size: { name: "S" } }] },
  { id: "p1", category: "بناطيل", colors: ["أسود"], variants: [{ color: "أسود", stock: 2, size: { name: "XL" } }] },
  { id: "d12", category: "فساتين", colors: ["وردي"], variants: [{ color: "وردي", stock: 0, size: { name: "XL" } }] },
];
const ranked = taste.rankForTaste(shop, profile, { limit: 8 });
eq("taste rank: category+color+size first", ranked[0]?.id, "d10");
check("purchased excluded", !ranked.some((p) => p.id === "d9"));
check("sold-out excluded", !ranked.some((p) => p.id === "d12"));

// Fit size overrides learned size.
const rankedFit = taste.rankForTaste(shop, profile, { fitSize: "S", limit: 8 });
check("fit size boosts S dress", rankedFit.some((p) => p.id === "d11"));

// Clear = empty profile, cold start again.
const cleared = taste.emptyTasteProfile();
check("cleared profile cold", !taste.hasEnoughTasteSignal(cleared));
eq("cleared ranking empty-ish", taste.rankForTaste(shop, cleared), []);

console.log(`smart-home-search: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
