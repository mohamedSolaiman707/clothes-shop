// Smart-admin unit checks — run: node scripts/test-smart-admin.mjs
// Forecast velocity/states/quantities/low-data + fact-only auto copy.

import { readFileSync, writeFileSync, mkdtempSync } from "fs";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { fileURLToPath, pathToFileURL } from "url";
import ts from "typescript";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = mkdtempSync(join(tmpdir(), "smart-admin-"));
async function loadLib(name) {
  const source = readFileSync(join(root, "lib", `${name}.ts`), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
  });
  const modulePath = join(dir, `${name}.mjs`);
  writeFileSync(modulePath, outputText);
  return import(pathToFileURL(modulePath).href);
}
const fc = await loadLib("inventory-forecast");
const copy = await loadLib("auto-copy");

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; } else { failed++; console.error("FAIL:", name); }
}
const settings = { leadTimeDays: 7, coverDays: 30 };
const sale = (qty, daysAgo, size = "L") => ({ productId: "p1", quantity: qty, daysAgo, size });
const variant = (size, stock) => ({ size, color: "أسود", stock });

// Velocity weighting: recent sales count more.
check("velocity zero without sales", fc.dailyVelocity(0, 0, 0) === 0);
check("velocity recent > stale", fc.dailyVelocity(7, 7, 7) > fc.dailyVelocity(0, 0, 30));

// Fast seller, low stock → order now with quantity.
const fast = fc.forecastProduct({
  productId: "p1", title: "تيشيرت", settings,
  variants: [variant("L", 5), variant("XL", 5)],
  sales: [sale(14, 2), sale(14, 10), sale(14, 25)],
});
check("fast seller order_now", fast.state === "order_now");
check("fast seller suggested qty > 0", fast.suggestedQty > 20);
check("days left computed", fast.daysLeft !== null && fast.daysLeft < 14);
check("not low data", fast.lowData === false);

// Sold out but selling.
const out = fc.forecastProduct({
  productId: "p1", title: "فستان", settings,
  variants: [variant("M", 0)],
  sales: [sale(10, 3, "M")],
});
check("sold out selling state", out.state === "sold_out_selling");
check("sold out urgent", fc.isUrgent(out));

// Stagnant: stock, no sales.
const stag = fc.forecastProduct({
  productId: "p1", title: "جاكيت", settings,
  variants: [variant("L", 40)], sales: [],
});
check("stagnant state", stag.state === "stagnant");
check("stagnant no reorder qty", stag.suggestedQty === 0);

// Plenty of stock, slow sales → ok.
const ok = fc.forecastProduct({
  productId: "p1", title: "بنطلون", settings,
  variants: [variant("32", 200)],
  sales: [sale(10, 5, "32"), sale(10, 20, "32")],
});
check("ok state", ok.state === "ok");

// Order soon window.
const soon = fc.forecastProduct({
  productId: "p1", title: "قميص", settings,
  variants: [variant("L", 30)],
  sales: [sale(14, 2), sale(14, 12), sale(14, 25)],
});
check("order soon or now", ["order_soon", "order_now"].includes(soon.state));

// Low data labeled.
const low = fc.forecastProduct({
  productId: "p1", title: "شورت", settings,
  variants: [variant("L", 3)], sales: [sale(2, 2)],
});
check("low data flagged", low.lowData === true);
check("low data note honest", low.note.includes("بيانات قليلة"));

// Per-size: size running out first listed first with qty.
const sized = fc.forecastProduct({
  productId: "p1", title: "تيشيرت", settings,
  variants: [variant("M", 50), variant("XL", 2)],
  sales: [sale(20, 2, "XL"), sale(5, 2, "M")],
});
check("size XL first", sized.sizes[0].size === "XL");
check("size XL qty > 0", sized.sizes[0].suggestedQty > 0);

// Settings validation.
check("settings valid", fc.validateForecastSettings({ leadTimeDays: 10, coverDays: 45 }).ok);
check("settings reject lead 0", !fc.validateForecastSettings({ leadTimeDays: 0, coverDays: 30 }).ok);
check("settings parse garbage = defaults", fc.parseForecastSettings("x").leadTimeDays === 7);

// WhatsApp + CSV exports.
const wa = fc.reorderWhatsAppText([fast, stag]);
check("whatsapp includes qty", wa.includes("تيشيرت") && wa.includes("قطعة"));
check("whatsapp empty honest", fc.reorderWhatsAppText([ok]).includes("مفيش"));
check("csv has BOM + header", fc.reorderCsv([fast]).startsWith("\uFEFF"));

// Sort: urgent first.
const sorted = fc.sortForecasts([ok, stag, out, fast]);
check("sort urgent first", sorted[0].state === "sold_out_selling");

// ---- Auto copy: fact-only, no invention ----
const gen = copy.generateCopy({
  id: "prod-1", title: "تيشيرت بولو أحمر", category: "تيشيرتات",
  colors: ["أحمر", "أبيض"], sizes: ["M", "L", "XL"], price: 680,
  fitDeviation: "small",
});
check("copy mentions title", gen.description.includes("تيشيرت بولو أحمر"));
check("copy mentions colors", gen.description.includes("أحمر"));
check("copy mentions sizes", gen.description.includes("XL"));
check("copy deviation advice", gen.description.includes("خدي الأكبر"));
check("copy fabric is prompt not invented", gen.description.includes("[اكتب نوع القماش"));
check("copy no invented cotton claim", !gen.description.includes("قطن 100%") || gen.description.includes("["));
check("copy no origin claim", !gen.description.includes("صناعة") && !gen.description.includes("مستورد"));
check("seo title length", gen.seoTitle.length <= copy.SEO_TITLE_MAX);
check("seo desc length", gen.seoDescription.length <= copy.SEO_DESC_MAX);
check("seo desc price fact", gen.seoDescription.includes("680"));
check("keywords present", gen.keywords.length >= 3);
check("alt text present", gen.altText.includes("تيشيرت بولو"));
check("prompts listed", gen.prompts.length >= 1);

// Deterministic per product.
const gen2 = copy.generateCopy({
  id: "prod-1", title: "تيشيرت بولو أحمر", category: "تيشيرتات",
  colors: ["أحمر", "أبيض"], sizes: ["M", "L", "XL"], price: 680, fitDeviation: "small",
});
check("copy deterministic", gen.description === gen2.description);

// Minimal facts still works, no crash, no invented price.
const bare = copy.generateCopy({ id: "x", title: "منتج" });
check("bare copy works", bare.description.length > 20);
check("bare no price invented", !bare.seoDescription.includes("جنيه"));

// Existing owner sentence preserved.
const withExisting = copy.generateCopy({
  id: "y", title: "فستان", existingDescription: "فستان سهرة بتطريز يدوي على الصدر. تفاصيل تانية.",
});
check("existing sentence kept", withExisting.description.includes("تطريز يدوي"));

// needsCopy logic.
check("needs copy thin desc", copy.needsCopy({ description: "حلو", seoTitle: "x", seoDescription: "y" }));
check("needs copy missing seo", copy.needsCopy({ description: "و".repeat(80) }));
check("complete copy ok", !copy.needsCopy({ description: "و".repeat(80), seoTitle: "t", seoDescription: "d" }));

console.log(`smart-admin: ${passed}/${passed + failed} passed`);
if (failed > 0) process.exit(1);
