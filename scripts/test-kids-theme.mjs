// Kids theme «حضن الأم» unit checks — run: node scripts/test-kids-theme.mjs
import { readFileSync, writeFileSync, mkdtempSync } from "fs";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { fileURLToPath, pathToFileURL } from "url";
import ts from "typescript";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = mkdtempSync(join(tmpdir(), "kids-theme-"));
async function loadLib(name) {
  let source = readFileSync(join(root, "lib", `${name}.ts`), "utf8");
  source = source
    .split('"./kids-theme"').join('"./kids-theme.mjs"')
    .split('"./sizes"').join('"./sizes.mjs"')
    .split('"./fit-engine"').join('"./fit-engine.mjs"');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
  });
  const modulePath = join(dir, `${name}.mjs`);
  writeFileSync(modulePath, outputText);
  return import(pathToFileURL(modulePath).href);
}
const k = await loadLib("kids-theme");
const checkout = await loadLib("checkout");
await loadLib("sizes");
await loadLib("fit-engine");
const easyImport = await loadLib("easy-import");

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) passed++;
  else { failed++; console.error("FAIL:", name); }
}

// Theme parsing: ZOMA is the default/only storefront.
check("theme kids", k.parseStoreTheme("kids") === "kids");
check("theme street maps to zoma", k.parseStoreTheme("street") === "zoma");
check("theme garbage -> zoma", k.parseStoreTheme("x") === "zoma");
check("theme missing -> zoma", k.parseStoreTheme(undefined) === "zoma");

// Gift fee parsing/validation.
check("gift fee 50", k.parseGiftWrapFee("50") === 50);
check("gift fee missing -> 0", k.parseGiftWrapFee(undefined) === 0);
check("gift fee negative -> 0", k.parseGiftWrapFee("-5") === 0);
check("gift fee garbage -> 0", k.parseGiftWrapFee("abc") === 0);
check("gift fee valid", k.isValidGiftWrapFee(0) && k.isValidGiftWrapFee(1000));
check("gift fee invalid", !k.isValidGiftWrapFee(-1) && !k.isValidGiftWrapFee(1001) && !k.isValidGiftWrapFee("50"));
check("gift message trim/cap", k.cleanGiftMessage("  مبروك  ") === "مبروك" && k.cleanGiftMessage("x".repeat(300)).length === 200);
check("gift message empty -> null", k.cleanGiftMessage("  ") === null && k.cleanGiftMessage(5) === null);

// Age presets + overlap.
const newborn = k.agePresetById("newborn");
check("newborn preset", newborn.minMonths === 0 && newborn.maxMonths === 3);
check("unknown preset null", k.agePresetById("nope") === null);
check("newborn product matches newborn", k.productMatchesAgePreset({ ageMinMonths: 0, ageMaxMonths: 3 }, newborn));
check("newborn product not 3-6m", !k.productMatchesAgePreset({ ageMinMonths: 0, ageMaxMonths: 3 }, k.agePresetById("3-6m")));
check("0-6 product matches both", k.productMatchesAgePreset({ ageMinMonths: 0, ageMaxMonths: 6 }, newborn) && k.productMatchesAgePreset({ ageMinMonths: 0, ageMaxMonths: 6 }, k.agePresetById("3-6m")));
check("no age data never matches", !k.productMatchesAgePreset({}, newborn) && !k.productMatchesAgePreset({ ageMinMonths: null, ageMaxMonths: null }, newborn));
check("preset id roundtrip", k.agePresetIdForRange(12, 24) === "1-2y" && k.agePresetIdForRange(null, null) === "");
check("cleanAgeRange ok", k.cleanAgeRange(0, 3).ageMaxMonths === 3);
check("cleanAgeRange inverted -> nulls", k.cleanAgeRange(6, 3).ageMinMonths === null);
check("age label preset", k.ageRangeLabel({ ageMinMonths: 0, ageMaxMonths: 3 }) === "حديثي ولادة");
check("age label unknown null", k.ageRangeLabel({}) === null);
check("isKidsProduct age", k.isKidsProduct({ ageMinMonths: 0, ageMaxMonths: 3 }));
check("isKidsProduct category", k.isKidsProduct({ category: "ملابس أطفال" }));
check("isKidsProduct adult false", !k.isKidsProduct({ category: "تيشيرتات" }));

// Order totals with gift fee: added after shipping, not free-shipping fuel.
const t1 = checkout.computeOrderTotals({ subtotal: 500, discountAmount: 0, shippingPrice: 70, freeShippingThreshold: 1000, giftWrapFee: 50 });
check("totals with gift", t1.total === 620 && t1.giftWrapFee === 50 && t1.shippingCost === 70);
const t2 = checkout.computeOrderTotals({ subtotal: 990, discountAmount: 0, shippingPrice: 70, freeShippingThreshold: 1000, giftWrapFee: 50 });
check("gift does not trigger free shipping", t2.isFreeShipping === false && t2.total === 1110);
const t3 = checkout.computeOrderTotals({ subtotal: 100, discountAmount: 0, shippingPrice: 0, freeShippingThreshold: 0 });
check("totals default gift 0", t3.giftWrapFee === 0 && t3.total === 100);
const summary = checkout.toPlacedOrderSummary({ orderNumber: "ZAYY-X", giftWrap: true, giftWrapFee: 50, orderItems: [] });
check("summary gift fields", summary.giftWrap === true && summary.giftWrapFee === 50);

// Easy import age columns.
const sheet = [
  ["الكود", "اسم المنتج", "السعر", "التصنيف", "المقاسات", "العمر من", "العمر إلى"],
  ["BB-1", "طقم مولود قطن", "450", "أطفال", "0-3, 3-6", "0", "3"],
  ["BB-2", "طقم أطفال صيفي", "550", "أطفال", "2Y", "24", "12"],
];
const parsed = easyImport.parseEasyImportSheet(sheet);
check("import age parsed", parsed.products.length === 1 && parsed.products[0].ageMinMonths === 0 && parsed.products[0].ageMaxMonths === 3);
check("import bad age row error", parsed.errors.length === 1 && parsed.errors[0].row === 3);

console.log(`kids-theme: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
