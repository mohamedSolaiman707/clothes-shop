// Hardening (Group A) unit checks — run: node scripts/test-hardening.mjs
// Archive decision, priced-shipping rule + coverage label, computed
// discount claim, exchange-days parsing, rate-limit windows, stale
// pending detection, variant-diff ID preservation, CSV formula
// escaping, new-coupon minimum length.

import { readFileSync, writeFileSync, mkdtempSync } from "fs";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { fileURLToPath, pathToFileURL } from "url";
import ts from "typescript";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = mkdtempSync(join(tmpdir(), "hardening-"));
async function loadLib(name) {
  let source = readFileSync(join(root, "lib", `${name}.ts`), "utf8");
  source = source
    .split('"./checkout"').join('"./checkout.mjs"')
    .split('"@/lib/checkout"').join('"./checkout.mjs"')
    .split('"@/lib/format"').join('"./format.mjs"')
    .split('"./format"').join('"./format.mjs"')
    .split('"./order-status"').join('"./order-status.mjs"')
    .split('"./hardening"').join('"./hardening.mjs"');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
  });
  const modulePath = join(dir, `${name}.mjs`);
  writeFileSync(modulePath, outputText);
  return import(pathToFileURL(modulePath).href);
}
const h = await loadLib("hardening");
await loadLib("checkout");
await loadLib("format");
await loadLib("order-status");
const coupons = await loadLib("coupons");
const analytics = await loadLib("analytics");
const forecast = await loadLib("inventory-forecast");

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; } else { failed++; console.error("FAIL:", name); }
}

// --- Archive decision ---
check("sold product archives", h.shouldArchiveProduct({ orderItems: 1, reviews: 0 }));
check("reviewed product archives", h.shouldArchiveProduct({ orderItems: 0, reviews: 2 }));
check("never-sold hard deletes", !h.shouldArchiveProduct({ orderItems: 0, reviews: 0 }));
check("archived detection", h.isArchivedProduct({ archivedAt: new Date() }));
check("live detection", !h.isArchivedProduct({ archivedAt: null }));
check("absent archivedAt is live", !h.isArchivedProduct({}));

// --- Priced shipping ---
check("priced rate ok", h.isPricedShippingRate({ price: 60, enabled: true, priced: true }));
check("zero price unpriced", !h.isPricedShippingRate({ price: 0, enabled: true, priced: true }));
check("missing row unpriced", !h.isPricedShippingRate({ price: 60, enabled: true, priced: false }));
check("disabled unpriced", !h.isPricedShippingRate({ price: 60, enabled: false, priced: true }));
check("null rate unpriced", !h.isPricedShippingRate(null));
check("NaN price unpriced", !h.isPricedShippingRate({ price: NaN, enabled: true }));

const allPriced = [
  { governorate: "القاهرة", price: 50, enabled: true, priced: true },
  { governorate: "الجيزة", price: 50, enabled: true, priced: true },
];
check("full coverage label", h.shippingCoverage(allPriced).label === "شحن لكل المحافظات");
const partial = h.shippingCoverage([
  ...allPriced,
  { governorate: "أسوان", price: 0, enabled: true, priced: false },
  { governorate: "مطروح", price: 90, enabled: false, priced: true },
]);
check("partial coverage counted", partial.covered === 2 && partial.total === 4);
check("partial label not all", partial.label !== "شحن لكل المحافظات" && partial.label.includes("2"));
check("unavailable listed", partial.unavailable.join() === "أسوان,مطروح");
check("empty coverage generic", h.shippingCoverage([]).label === "شحن داخل مصر");

// --- Computed discount claim ---
check("max discount from prices", h.maxCatalogDiscountPercent([
  { price: 1000, finalPrice: 700 },
  { price: 500, finalPrice: 400 },
]) === 30);
check("max discount floors", h.maxCatalogDiscountPercent([
  { price: 999, finalPrice: 666 },
]) === 33);
check("no discount = 0 claim", h.maxCatalogDiscountPercent([
  { price: 500, finalPrice: null },
  { price: 500, finalPrice: 500 },
]) === 0);
check("archived excluded from claim", h.maxCatalogDiscountPercent([
  { price: 1000, finalPrice: 100, archivedAt: new Date() },
  { price: 1000, finalPrice: 900 },
]) === 10);
check("discount field fallback", h.maxCatalogDiscountPercent([
  { price: 1000, finalPrice: null, discount: 25 },
]) === 25);

// --- Exchange days ---
check("exchange default", h.parseExchangeDays(undefined) === 14);
check("exchange parse", h.parseExchangeDays("10") === 10);
check("exchange invalid default", h.parseExchangeDays("abc") === 14);
check("exchange out of range", h.parseExchangeDays(90) === 14);
check("exchange label 14", h.exchangeDaysLabel(14) === "14 يوم");
check("exchange label 3", h.exchangeDaysLabel(3) === "3 أيام");
check("exchange label 2", h.exchangeDaysLabel(2) === "يومين");
check("exchange label 1", h.exchangeDaysLabel(1) === "يوم واحد");

// --- Rate limit windows ---
const hour = 60 * 60 * 1000;
const t = new Date("2026-12-16T10:37:00Z");
check("window start floors", h.rateLimitWindowStart(t, hour).toISOString() === "2026-12-16T10:00:00.000Z");
check("allows under limit", h.rateLimitAllows(4, 5));
check("blocks at limit", !h.rateLimitAllows(5, 5));
check("order phone limit sane", h.RATE_LIMITS.orderPerPhone.limit === 5);
check("order ip limit sane", h.RATE_LIMITS.orderPerIp.limit === 10);

// --- Stale pending ---
const now = new Date("2026-12-16T12:00:00Z");
check("stale pending 49h", h.isStalePendingOrder(
  { status: "pending_confirmation", createdAt: new Date(now - 49 * hour) }, now));
check("fresh pending kept", !h.isStalePendingOrder(
  { status: "pending_confirmation", createdAt: new Date(now - 47 * hour) }, now));
check("confirmed never stale", !h.isStalePendingOrder(
  { status: "preparing", createdAt: new Date(now - 100 * hour) }, now));
check("delivered never stale", !h.isStalePendingOrder(
  { status: "delivered", createdAt: new Date(now - 100 * hour) }, now));

// --- Variant diff preserves IDs ---
const existing = [
  { id: "v1", color: "أسود", sizeId: "s1" },
  { id: "v2", color: "أسود", sizeId: "s2" },
  { id: "v3", color: "أبيض", sizeId: "s1" },
];
const plan = h.planVariantDiff(existing, [
  { color: "أسود", sizeId: "s1" },
  { color: "أسود", sizeId: "s3" },
  { color: "أبيض", sizeId: "s1" },
]);
check("diff updates keep ids", plan.updates.length === 2 &&
  plan.updates[0].id === "v1" && plan.updates[1].id === "v3");
check("diff creates new only", plan.creates.length === 1 && plan.creates[0] === 1);
check("diff deletes removed only", plan.deleteIds.length === 1 && plan.deleteIds[0] === "v2");
const dupPlan = h.planVariantDiff(existing, [
  { color: "أسود", sizeId: "s1" },
  { color: "أسود", sizeId: "s1" },
]);
check("duplicate submitted ignored", dupPlan.updates.length === 1 && dupPlan.creates.length === 0);
const emptyPlan = h.planVariantDiff(existing, []);
check("empty submitted deletes all", emptyPlan.deleteIds.length === 3);

// --- CSV formula injection ---
check("csv = escaped", h.escapeCsvFormula("=2+2") === "'=2+2");
check("csv + escaped", h.escapeCsvFormula("+cmd") === "'+cmd");
check("csv - escaped", h.escapeCsvFormula("-cmd") === "'-cmd");
check("csv @ escaped", h.escapeCsvFormula("@cmd") === "'@cmd");
check("csv leading space escaped", h.escapeCsvFormula("  =cmd") === "'  =cmd");
check("csv normal untouched", h.escapeCsvFormula("هودي أسود") === "هودي أسود");
check("csvCell string formula", analytics.csvCell("=HYPERLINK(x)") === "'=HYPERLINK(x)");
check("csvCell number untouched", analytics.csvCell(-5) === "-5");
check("csvCell quoting kept", analytics.csvCell('a,"b"') === '"a,""b"""');
const reorder = forecast.reorderCsv([{
  title: "=evil", state: "order_now", stock: 1, sold30: 5,
  daysLeft: 2, suggestedQty: 10, sizes: [],
}]);
check("reorder csv escaped", reorder.includes("\"'=evil\""));

// --- New coupon minimum length ---
const shortNew = coupons.validateCouponInput(
  { code: "AB1", type: "percent", value: 10 }, { isNew: true });
check("short new coupon rejected", !shortNew.ok && Boolean(shortNew.fieldErrors.code));
const shortEdit = coupons.validateCouponInput(
  { code: "AB1", type: "percent", value: 10 });
check("short existing coupon editable", shortEdit.ok);
const okNew = coupons.validateCouponInput(
  { code: "WELCOME10", type: "percent", value: 10 }, { isNew: true });
check("long new coupon ok", okNew.ok);
const fiveNew = coupons.validateCouponInput(
  { code: "ABC12", type: "fixed", value: 50 }, { isNew: true });
check("5-char new coupon ok", fiveNew.ok);

console.log(`test-hardening: ${passed}/${passed + failed} passed`);
if (failed > 0) process.exit(1);
