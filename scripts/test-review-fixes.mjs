// Review-fixes unit checks — run: node scripts/test-review-fixes.mjs
// Confidence levels, bracket guard, look hero dedupe, compound chip
// removal, sold-out search ranking, recovery link expiry.

import { readFileSync, writeFileSync, mkdtempSync } from "fs";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { fileURLToPath, pathToFileURL } from "url";
import ts from "typescript";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = mkdtempSync(join(tmpdir(), "review-fixes-"));
async function loadLib(name) {
  let source = readFileSync(join(root, "lib", `${name}.ts`), "utf8");
  source = source.split('"./checkout"').join('"./checkout.mjs"');
  source = source.split('"@/lib/governorates"').join('"./governorates.mjs"');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
  });
  const modulePath = join(dir, `${name}.mjs`);
  writeFileSync(modulePath, outputText);
  return import(pathToFileURL(modulePath).href);
}
const fit = await loadLib("fit-engine");
const copy = await loadLib("auto-copy");
const look = await loadLib("complete-look");
const search = await loadLib("smart-search");
await loadLib("checkout");
const recovery = await loadLib("smart-recovery");
await loadLib("governorates");
const shipping = await loadLib("shipping");

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; } else { failed++; console.error("FAIL:", name); }
}

// Confidence levels: no precise % shown, strong only at 85+.
check("confidence 92 strong", fit.confidenceLevel(92) === "strong");
check("confidence 85 strong", fit.confidenceLevel(85) === "strong");
check("confidence 84 medium", fit.confidenceLevel(84) === "medium");
check("confidence 70 medium", fit.confidenceLevel(70) === "medium");
check("confidence 69 approximate", fit.confidenceLevel(69) === "approximate");
check("confidence 40 approximate", fit.confidenceLevel(40) === "approximate");
check("level labels arabic", fit.CONFIDENCE_LEVEL_LABELS.strong === "ترشيح قوي");

// Bracket placeholder guard.
check("bracket detected", copy.hasBracketPlaceholder("قماش [اكتب نوع القماش هنا] مريح"));
check("no bracket clean", !copy.hasBracketPlaceholder("تيشيرت قطن مريح"));
check("bracket null safe", !copy.hasBracketPlaceholder(null));
check("bracket error mentions fill", copy.BRACKET_PLACEHOLDER_ERROR.includes("قوسين"));

// Hero already in cart: exact variant only.
const cart = [{ id: "h1", size: "XL", color: "أسود" }];
check("hero in cart exact", look.heroAlreadyInCart(cart, "h1", { sizeName: "XL", color: "أسود" }));
check("hero diff size not dup", !look.heroAlreadyInCart(cart, "h1", { sizeName: "L", color: "أسود" }));
check("hero diff color not dup", !look.heroAlreadyInCart(cart, "h1", { sizeName: "XL", color: "أبيض" }));
check("hero null selection", !look.heroAlreadyInCart(cart, "h1", null));

// Compound chip removal («سويت شيرت»).
const parsed = search.parseIntent("سويت شيرت اسود", []);
const hoodie = parsed.concepts.find((c) => c.label.includes("سويت") || c.id === "hoodie");
check("hoodie concept parsed", Boolean(hoodie));
if (hoodie) {
  const rest = search.removeConceptFromQuery("سويت شيرت اسود", hoodie);
  check("compound chip removed", !rest.includes("سويت") && rest.includes("اسود"));
}

// Sold-out deprioritized below in-stock with same match.
const products = [
  { id: "out", title: "تيشيرت أسود", category: "تيشيرتات", colors: ["أسود"], variants: [{ color: "أسود", stock: 0 }] },
  { id: "in", title: "تيشيرت أسود", category: "تيشيرتات", colors: ["أسود"], variants: [{ color: "أسود", stock: 3 }] },
];
const res = search.smartSearch(products, "تيشرت اسود");
check("in-stock ranks first", res.results[0]?.id === "in");
check("isSoldOut true", search.isSoldOut(products[0]));
check("isSoldOut false", !search.isSoldOut(products[1]));
check("legacy no variants available", !search.isSoldOut({ id: "x", title: "x" }));

// Suggestions return product titles.
const sugg = search.searchSuggestions("تيشيرت اسود", products);
check("suggestions include product", sugg.some((s) => s.includes("تيشيرت")));

// Recovery expiry: 14 days.
const now = new Date("2026-12-16T12:00:00Z");
check("recovery fresh", !recovery.isRecoveryExpired(new Date("2026-12-10T12:00:00Z"), now));
check("recovery 14d edge fresh", !recovery.isRecoveryExpired(new Date("2026-12-02T12:00:00Z"), now));
check("recovery expired", recovery.isRecoveryExpired(new Date("2026-11-20T12:00:00Z"), now));
check("recovery bad date expired", recovery.isRecoveryExpired("nope", now));

// Round 2: delivery estimate units + Arabic pluralization.
check("delivery 1 يوم", shipping.formatDeliveryEstimate("1") === "1 يوم");
check("delivery 2 يومين", shipping.formatDeliveryEstimate("2") === "2 يومين");
check("delivery 3 أيام", shipping.formatDeliveryEstimate("3") === "3 أيام");
check("delivery range 2-5 أيام", shipping.formatDeliveryEstimate("2-5") === "2-5 أيام");
check("delivery 14 يوم", shipping.formatDeliveryEstimate("14") === "14 يوم");
check("delivery text untouched", shipping.formatDeliveryEstimate("3 أيام عمل") === "3 أيام عمل");
check("delivery empty", shipping.formatDeliveryEstimate("") === "");

// Round 2: underwear excluded from intent search unless explicit.
const summerCatalog = [
  { id: "boxer", title: "بكسر شورت رجالي قطن", category: "بكسرات", variants: [{ color: "أسود", stock: 5 }] },
  { id: "tee", title: "تيشيرت قطن صيفي", category: "تيشيرتات", variants: [{ color: "أبيض", stock: 5 }] },
];
const summer = search.smartSearch(summerCatalog, "حاجه للصيف");
check("summer excludes boxer", !summer.results.some((r) => r.id === "boxer"));
check("summer includes tee", summer.results.some((r) => r.id === "tee"));
const explicit = search.smartSearch(summerCatalog, "بوكسر");
check("explicit boxer search works", explicit.results.some((r) => r.id === "boxer"));
check("isUnderwearProduct", search.isUnderwearProduct(summerCatalog[0]) && !search.isUnderwearProduct(summerCatalog[1]));

// Round 2: sold-out dropped from strong results when in-stock exists,
// shown honestly when everything matching is out.
check("sold-out dropped when in-stock strong", res.results.length === 1 && res.results[0].id === "in");
const allOut = search.smartSearch([products[0]], "تيشرت اسود");
check("all sold-out still shown", allOut.results.length === 1);

// Round 2: saved fit profile values validate as-is (prefilled state).
const saved = fit.validateFitProfile({ mode: "height_weight", preference: "exact", heightCm: 165, weightKg: 60 });
check("saved profile validates", saved.ok && saved.profile.heightCm === 165 && saved.profile.weightKg === 60);

console.log(`review-fixes: ${passed}/${passed + failed} passed`);
if (failed > 0) process.exit(1);
