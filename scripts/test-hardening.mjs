// Hardening (Group A) unit checks — run: node scripts/test-hardening.mjs
// Archive decision, priced-shipping rule + coverage label, computed
// discount claim, exchange-days parsing, rate-limit windows, stale
// pending detection, variant-diff ID preservation, CSV formula
// escaping, new-coupon minimum length.

import { readFileSync, writeFileSync, mkdtempSync, readdirSync } from "fs";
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
const checkout = await loadLib("checkout");
await loadLib("format");
await loadLib("order-status");
const coupons = await loadLib("coupons");
const variants = await loadLib("variants");
const sizes = await loadLib("sizes");
const search = await loadLib("smart-search");
const fit = await loadLib("fit-engine");
const look = await loadLib("complete-look");
const analytics = await loadLib("analytics");
const forecast = await loadLib("inventory-forecast");
const cartStorage = await loadLib("cart-storage");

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

// --- Catalog-fix regression: NOT_ARCHIVED_WHERE must match BOTH an
// explicit null AND an UNSET archivedAt (legacy Mongo products have
// no field; Prisma equality-null alone hid the whole catalog). ---
check("NOT_ARCHIVED_WHERE is an OR of null + isSet:false",
  Array.isArray(h.NOT_ARCHIVED_WHERE?.OR) &&
  h.NOT_ARCHIVED_WHERE.OR.length === 2 &&
  h.NOT_ARCHIVED_WHERE.OR.some((b) => b.archivedAt === null) &&
  h.NOT_ARCHIVED_WHERE.OR.some((b) => b.archivedAt?.isSet === false));
// Grep guard: no bare `archivedAt: null` where-filter may come back
// anywhere in app/lib/components (the restore WRITE
// `data: { archivedAt: null }` and the helper itself are allowed).
{
  const offenders = [];
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const full = join(d, e.name);
      if (e.isDirectory()) walk(full);
      else if (/\.(ts|tsx)$/.test(e.name)) {
        const src = readFileSync(full, "utf8");
        for (const line of src.split("\n")) {
          if (!line.includes("archivedAt: null")) continue;
          if (line.includes("data: { archivedAt: null }")) continue;
          if (full.endsWith(join("lib", "hardening.ts"))) continue;
          offenders.push(`${full}: ${line.trim()}`);
        }
      }
    }
  };
  for (const d of ["app", "lib", "components"]) walk(join(root, d));
  check("no bare archivedAt:null where-filter outside helper/restore-write",
    offenders.length === 0);
  if (offenders.length) console.error(offenders.join("\n"));
}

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

// --- Group B: sold-out partition / rails / suggestions / AI gate ---
const rail = [
  { id: "out1", variants: [{ stock: 0 }] },
  { id: "in1", variants: [{ stock: 2 }] },
  { id: "legacy", variants: [] },
  { id: "out2", variants: [{ stock: 0 }, { stock: 0 }] },
  { id: "in2", variants: [{ stock: 0 }, { stock: 1 }] },
];
check("sold-out partitioned last stable",
  h.partitionSoldOutLast(rail).map((p) => p.id).join() === "in1,legacy,in2,out1,out2");
check("repeat rail hidden under 4 fresh",
  !h.shouldShowRepeatRail(["a", "b", "c", "d"], ["a", "b"]));
check("repeat rail hidden mostly overlap",
  !h.shouldShowRepeatRail(["a","b","c","d","e","f","g","h","i","j"],
    ["a","b","c","d","e","f"]));
check("repeat rail shown with 4+ fresh minority overlap",
  h.shouldShowRepeatRail(["a","b","c","d","e","f"], ["a","b"]));
check("repeat rail empty hidden", !h.shouldShowRepeatRail([], []));
check("fresh rail dedupes",
  h.freshRailProducts([{id:"a"},{id:"b"},{id:"b"},{id:"c"}], ["a"])
    .map((p) => p.id).join() === "b,c");
check("ai panel default off", !h.parseAiModelPanelEnabled(undefined));
check("ai panel garbage off", !h.parseAiModelPanelEnabled("yes"));
check("ai panel explicit on", h.parseAiModelPanelEnabled("true"));
const sugg = h.realCategorySuggestions([
  { id: "1", category: "تيشيرتات", variants: [{ stock: 1 }] },
  { id: "2", category: "تيشيرتات", variants: [{ stock: 0 }] },
  { id: "3", category: "بنطلونات", variants: [{ stock: 5 }] },
  { id: "4", category: "", variants: [{ stock: 5 }] },
]);
check("suggestions real categories only",
  sugg.join() === "تيشيرتات,بنطلونات");
check("suggestions empty catalog", h.realCategorySuggestions([]).length === 0);

// --- Group B: variant price honesty ---
const vp = (price, finalPrice, vars) =>
  variants.priceDisplay({ price, finalPrice, variants: vars });
check("card min in-stock variant",
  vp(1000, null, [
    { color: "a", sizeId: "s", price: 700, stock: 0 },
    { color: "a", sizeId: "m", price: 900, stock: 3 },
    { color: "a", sizeId: "l", price: 1100, stock: 2 },
  ]).price === 900);
check("variant above base no compare-at",
  vp(1000, null, [{ color: "a", sizeId: "s", price: 1200, stock: 1 }])
    .compareAt === null);
check("genuine compare-at + percent",
  (() => { const d = vp(1000, 800, []); return d.price === 800 && d.compareAt === 1000 && d.discountPercent === 20; })());
check("finalPrice above base is not a discount",
  (() => { const d = vp(1000, 1200, []); return d.price === 1000 && d.compareAt === null; })());
check("effectivePrice ignores fake finalPrice",
  variants.effectivePrice({ price: 500, finalPrice: 600 }) === 500);
check("from-price range flagged",
  vp(1000, null, [
    { color: "a", sizeId: "s", price: 800, stock: 1 },
    { color: "a", sizeId: "m", price: 900, stock: 1 },
  ]).isFromPrice);
check("all sold out still prices",
  vp(1000, null, [{ color: "a", sizeId: "s", price: 850, stock: 0 }]).price === 850);

// --- Group B: size grouping/order ---
const groups = sizes.groupSizeNames(["42", "M", "32", "XS", "EU 40", "30", "L", "M"]);
check("size groups letter/waist/eu",
  groups.map((g) => g.key).join() === "letter,waist,eu");
check("letter order logical",
  groups[0].sizes.join() === "XS,M,L");
check("waist numeric order", groups[1].sizes.join() === "30,32");
check("eu explicit + bare", groups[2].sizes.join() === "EU 40,42");
check("size dedupe", groups[0].sizes.filter((x) => x === "M").length === 1);

// --- Group B: search exact garment beats related ---
const catalog = [
  { id: "tee", title: "تيشيرت قطن أسود", category: "تيشيرتات", colors: ["أسود"], variants: [{ color: "أسود", stock: 3 }] },
  { id: "sweat", title: "سويت شيرت شتوي أسود", category: "هوديز", description: "يتلبس فوق تيشيرت في الشتا", colors: ["أسود"], variants: [{ color: "أسود", stock: 3 }] },
  { id: "hoodie", title: "هودي واسع", category: "هوديز", variants: [{ color: "رمادي", stock: 2 }] },
];
const teeSearch = search.smartSearch(catalog, "تيشيرت");
check("tee query exact first", teeSearch.results[0]?.id === "tee");
check("sweatshirt excluded from strong tee results",
  !teeSearch.results.some((p) => p.id === "sweat"));
const sweatSearch = search.smartSearch(catalog, "سويت شيرت");
check("dialect sweatshirt still found",
  sweatSearch.results.some((p) => p.id === "sweat"));
check("dialect synonym تيشرت",
  search.smartSearch(catalog, "تيشرت اسود").results[0]?.id === "tee");

// --- Group B: fit labels + kids detection ---
check("body shape labels neutral",
  fit.BODY_SHAPE_LABELS.slim === "نحيف" &&
  fit.BODY_SHAPE_LABELS.balanced === "متوازن" &&
  fit.BODY_SHAPE_LABELS.full === "ممتلئ");
check("kids by category", fit.isKidsProduct({ title: "تيشيرت", category: "أطفال" }));
check("kids by name", fit.isKidsProduct({ title: "طقم أولادي صيفي", category: "أطقم" }));
check("adult not kids", !fit.isKidsProduct({ title: "هودي رجالي", category: "هوديز" }));
check("women not kids", !fit.isKidsProduct({ title: "فستان بناتي سهرة", category: "فساتين" }));

// --- Group B: complete-look defaults ---
check("nothing checked before hero size",
  Object.values(look.initialLookIncluded(["h", "a", "b"], false))
    .every((v) => v === false));
check("all checked when hero size pre-chosen",
  Object.values(look.initialLookIncluded(["h", "a"], true))
    .every((v) => v === true));
const unchecked = { h: false, a: false };
check("auto-check once on hero choice",
  Object.values(
    look.lookIncludedAfterHeroSizeChosen(["h", "a"], unchecked, true, false)
  ).every((v) => v === true));
const manual = { h: true, a: false };
check("manual uncheck never overridden",
  look.lookIncludedAfterHeroSizeChosen(["h", "a"], manual, true, true) === manual);
check("no auto-check without hero size",
  look.lookIncludedAfterHeroSizeChosen(["h", "a"], unchecked, false, false) === unchecked);
check("look total checked only",
  look.lookTotal([
    { price: 500, included: true },
    { price: 300, included: false },
  ]) === 500);


// --- Group C: money path (order totals / shipping block / coupon) ---
const totals = (o) => checkout.computeOrderTotals(o);
check("total = subtotal + shipping",
  totals({ subtotal: 1000, discountAmount: 0, shippingPrice: 60, freeShippingThreshold: 0 }).total === 1060);
check("coupon discount off goods only",
  totals({ subtotal: 1000, discountAmount: 100, shippingPrice: 60, freeShippingThreshold: 0 }).total === 960);
check("free shipping at threshold",
  totals({ subtotal: 1500, discountAmount: 0, shippingPrice: 60, freeShippingThreshold: 1500 }).shippingCost === 0);
check("coupon can drop below free shipping",
  totals({ subtotal: 1500, discountAmount: 100, shippingPrice: 60, freeShippingThreshold: 1500 }).total === 1460);
check("no threshold = always paid shipping",
  totals({ subtotal: 99999, discountAmount: 0, shippingPrice: 60, freeShippingThreshold: 0 }).shippingCost === 60);
check("discount never negative total",
  totals({ subtotal: 100, discountAmount: 500, shippingPrice: 60, freeShippingThreshold: 0 }).total === 60);
check("float dust rounded",
  totals({ subtotal: 333.33, discountAmount: 33.33, shippingPrice: 49.99, freeShippingThreshold: 0 }).total === 349.99);
check("unpriced shipping blocks before totals",
  !h.isPricedShippingRate({ price: 0, enabled: true, priced: true }) &&
  !h.isPricedShippingRate(undefined));
const couponBase = { code: "X", minSubtotal: 0, startsAt: null, endsAt: null,
  usageLimit: null, perCustomerLimit: null, usedCount: 0, isActive: true };
check("percent coupon capped",
  coupons.evaluateCoupon({ ...couponBase, type: "percent", value: 50, maxDiscount: 200 }, 1000).discountAmount === 200);
check("fixed coupon capped at subtotal",
  coupons.evaluateCoupon({ ...couponBase, type: "fixed", value: 500, maxDiscount: null }, 300).discountAmount === 300);
check("expired coupon rejected",
  !coupons.evaluateCoupon({ ...couponBase, type: "percent", value: 10, maxDiscount: null, endsAt: new Date(Date.now() - 1000) }, 1000).ok);
check("below-minimum coupon rejected",
  coupons.evaluateCoupon({ ...couponBase, type: "percent", value: 10, maxDiscount: null, minSubtotal: 2000 }, 1000).reason === "min_subtotal");
check("exhausted coupon rejected",
  coupons.evaluateCoupon({ ...couponBase, type: "percent", value: 10, maxDiscount: null, usageLimit: 5, usedCount: 5 }, 1000).reason === "exhausted");
check("inactive coupon looks invalid",
  coupons.evaluateCoupon({ ...couponBase, type: "percent", value: 10, maxDiscount: null, isActive: false }, 1000).reason === "invalid");

// --- Group C: cancel exactly-once (pure plan) ---
check("cancel restores stock+coupon once",
  (() => { const p = h.planCancelRestore({ status: "preparing", stockRestored: false, couponId: "c1", couponUsageRestored: false });
    return p.shouldCancel && p.restoreStock && p.restoreCoupon; })());
check("already cancelled restores nothing",
  (() => { const p = h.planCancelRestore({ status: "cancelled", stockRestored: false, couponId: "c1", couponUsageRestored: false });
    return !p.shouldCancel && !p.restoreStock && !p.restoreCoupon; })());
check("restored flags block double restore",
  (() => { const p = h.planCancelRestore({ status: "preparing", stockRestored: true, couponId: "c1", couponUsageRestored: true });
    return p.shouldCancel && !p.restoreStock && !p.restoreCoupon; })());
check("no coupon = no coupon restore",
  !h.planCancelRestore({ status: "pending_confirmation", stockRestored: false, couponId: null }).restoreCoupon);

// --- Group C: cart versioning guard ---
const line = { id: "p1", title: "طقم بيبي", category: "حديثي ولادة", price: 500, quantity: 2, imageURLs: ["/products/p1/1.jpg"] };
check("current cart kept",
  cartStorage.migrateCartState({ items: [line], governorate: "القاهرة" }, 1).items.length === 1);
check("legacy v0 cart migrated",
  cartStorage.migrateCartState({ items: [line] }, 0).governorate === "");
check("bare array adopted",
  cartStorage.migrateCartState([line], 0).items.length === 1);
check("junk lines dropped",
  cartStorage.migrateCartState({ items: [line, null, { id: 5 }, "x", { id: "p2" }] }, 1).items.length === 1);
check("quantity clamped",
  cartStorage.migrateCartState({ items: [{ ...line, quantity: 5000 }] }, 1).items[0].quantity === 99 &&
  cartStorage.migrateCartState({ items: [{ ...line, quantity: 0 }] }, 1).items[0].quantity === 1);
check("newer unknown version ignored",
  cartStorage.migrateCartState({ items: [line] }, 99).items.length === 0);
check("garbage payload = empty cart",
  cartStorage.migrateCartState("junk", 0).items.length === 0 &&
  cartStorage.migrateCartState(null, 0).items.length === 0 &&
  cartStorage.migrateCartState({ items: "nope" }, 1).items.length === 0);
check("governorate type guarded",
  cartStorage.migrateCartState({ items: [], governorate: 42 }, 1).governorate === "");

// --- Fast-nav phase guards ---
// Loading boundaries exist (the prefetched shell for dynamic routes),
// the card prefetches on intent, and no product link disables prefetch.
{
  const read = (rel) => {
    try { return readFileSync(join(root, rel), "utf8"); } catch { return ""; }
  };
  const productLoading = read("app/(routes)/product/[productId]/loading.tsx");
  check("product loading skeleton exists with Arabic busy label",
    productLoading.includes('aria-busy="true"') &&
    productLoading.includes("جارٍ تحميل المنتج") &&
    productLoading.includes("aspect-[4/5]"));
  const categoryLoading = read("app/(routes)/shop/[category]/loading.tsx");
  check("shop category loading skeleton exists",
    categoryLoading.includes('aria-busy="true"') &&
    categoryLoading.includes("جارٍ تحميل المنتجات"));
  check("featured loading skeleton still exists",
    read("app/(routes)/featured/loading.tsx").length > 0);

  const card = read("components/ui/product-card.tsx");
  check("card prefetches on hover/focus/touchstart intent, once",
    card.includes("router.prefetch(`/product/${data.id}`)") &&
    card.includes("onMouseEnter={prefetchProduct}") &&
    card.includes("onFocus={prefetchProduct}") &&
    card.includes("onTouchStart={prefetchProduct}") &&
    card.includes("prefetchedRef.current = true"));
  check("card title link prefetches explicitly",
    /href=\{`\/product\/\$\{data\.id\}`\}\s+prefetch/.test(card));
  check("card announces navigation for the progress bar",
    card.includes('"zayy:navigation-start"'));

  // No prefetch={false} anywhere on a product link (app/components).
  const offenders = [];
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const full = join(d, e.name);
      if (e.isDirectory()) walk(full);
      else if (/\.(ts|tsx)$/.test(e.name)) {
        const src = readFileSync(full, "utf8");
        if (/prefetch=\{false\}/.test(src)) offenders.push(full);
      }
    }
  };
  for (const d of ["app", "components"]) walk(join(root, d));
  check("no prefetch={false} on any storefront link", offenders.length === 0);
  if (offenders.length) console.error(offenders.join("\n"));

  const page = read("app/(routes)/product/[productId]/page.tsx");
  check("metadata uses core product only, below-fold streams via Suspense",
    page.includes("getProductCoreServer(productId)") &&
    page.includes("<Suspense") &&
    page.includes("belowFold={"));
  const serverData = read("lib/server-data.ts");
  check("core product is cache()-deduped and extras pool is slimmed",
    serverData.includes("export const getProductCoreServer = cache(") &&
    serverData.includes("take: 40"));
  check("progress bar mounted in routes layout, brand + above header",
    read("app/(routes)/layout.tsx").includes("<NavigationProgress />") &&
    read("components/navigation-progress.tsx").includes("bg-brand") &&
    read("components/navigation-progress.tsx").includes("z-[60]") &&
    read("components/navigation-progress.tsx").includes("prefers-reduced-motion"));
  check("gallery main image priority + thumbnails lazy",
    read("components/gallery/gallery.tsx").includes("priority={i === 0}") &&
    read("components/gallery/gallery-tab.tsx").includes('loading="lazy"'));
}

console.log(`test-hardening: ${passed}/${passed + failed} passed`);
if (failed > 0) process.exit(1);
