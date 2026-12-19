// ZOMA-ready unit checks — run: node scripts/test-zoma-ready.mjs
// ZOMA-only storefront: cart sanitize, identity grep audit, adult
// category hiding, complete-look age/gender compatibility, price /
// discount / free-shipping honesty, order prefix (new ZOMA- + legacy
// ZAYY- readable), kids-only fit finder, gallery slide guards.
import { readFileSync, writeFileSync, mkdtempSync, readdirSync, statSync } from "fs";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { fileURLToPath, pathToFileURL } from "url";
import ts from "typescript";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = mkdtempSync(join(tmpdir(), "zoma-ready-"));
function transpile(name) {
  const source = readFileSync(join(root, "lib", `${name}.ts`), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
  });
  const rewritten = outputText
    .replace(/from\s+"\.\/([a-z-]+)"/g, 'from "./$1.mjs"')
    .replace(/from\s+"@\/lib\/([a-z-]+)"/g, 'from "./$1.mjs"')
    .replace(/from\s+"@\/types"/g, 'from "./types-stub.mjs"');
  writeFileSync(join(dir, `${name}.mjs`), rewritten);
}
writeFileSync(join(dir, "types-stub.mjs"), "export {};\n");
for (const name of [
  "kids-theme", "zoma-preset", "cart-storage", "complete-look",
  "format", "variants", "governorates", "shipping", "checkout",
  "order-status", "exchange", "tracking", "brand", "ai-model-shared",
  "images", "storefront-display", "fit-engine",
]) transpile(name);

const k = await import(pathToFileURL(join(dir, "kids-theme.mjs")).href);
const z = await import(pathToFileURL(join(dir, "zoma-preset.mjs")).href);
const cart = await import(pathToFileURL(join(dir, "cart-storage.mjs")).href);
const look = await import(pathToFileURL(join(dir, "complete-look.mjs")).href);
const fmt = await import(pathToFileURL(join(dir, "format.mjs")).href);
const variants = await import(pathToFileURL(join(dir, "variants.mjs")).href);
const shipping = await import(pathToFileURL(join(dir, "shipping.mjs")).href);
const checkout = await import(pathToFileURL(join(dir, "checkout.mjs")).href);
const tracking = await import(pathToFileURL(join(dir, "tracking.mjs")).href);
const brand = await import(pathToFileURL(join(dir, "brand.mjs")).href);
const display = await import(pathToFileURL(join(dir, "storefront-display.mjs")).href);
const fit = await import(pathToFileURL(join(dir, "fit-engine.mjs")).href);

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) passed++;
  else { failed++; console.error("FAIL:", name); }
}
const src = (rel) => readFileSync(join(root, rel), "utf8");

// --- Theme: ZOMA default + only, street maps to ZOMA ---
check("absent theme -> zoma", k.parseStoreTheme(undefined) === "zoma" && k.parseStoreTheme(null) === "zoma" && k.parseStoreTheme("") === "zoma");
check("legacy street -> zoma", k.parseStoreTheme("street") === "zoma");
check("garbage -> zoma", k.parseStoreTheme("x") === "zoma");
check("kids fallback survives", k.parseStoreTheme("kids") === "kids");
check("zoma copy identity", k.themeCopy("zoma").storeName === "ZOMA" && k.themeCopy("zoma").storeTitle === "ZOMA | New Baby..New Life" && k.themeCopy("street").storeName === "ZOMA");
check("demo strip exact", z.ZOMA_DEMO_BANNER === "تصور مقترح لمتجر ZOMA — نسخة عرض");
check("orders blocked in demo (all non-kids)", ["zoma", "street", undefined, "x"].every((t) => typeof z.checkoutDemoBlock(t) === "string"));
check("branch facts exact", z.ZOMA_ADDRESS === "طنطا، شارع الأشرف، مول إعمار الدلتا، الدور التاني فوق فتح الله" && z.ZOMA_PHONE_DISPLAY === "01014724372" && z.ZOMA_HOURS === "يوميًا 9 صباحًا–11 مساءً");
check("brand constants ZOMA + no email", brand.STORE_NAME === "ZOMA" && brand.STORE_TAGLINE === "New Baby..New Life" && brand.CONTACT_EMAIL === "" && brand.CONTACT_PHONE_DISPLAY === "01014724372" && brand.WHATSAPP_NUMBER === "201014724372");

// --- Cart sanitize ---
const goodLine = { id: "p1", title: "طقم بيبي", category: "حديثي ولادة", price: 500, quantity: 2, imageURLs: ["/products/p1/1.jpg", "undefined"] };
const adultLine = { id: "p2", title: "تيشيرت", category: "تيشيرتات", price: 450, quantity: 1, imageURLs: ["/products/p2/1.jpg"] };
const imagelessLine = { id: "p3", title: "طقم", category: "بناتي", price: 300, quantity: 1, imageURLs: [undefined] };
const missingLine = { id: "", title: "", price: 100, quantity: 1 };
const migrated = cart.migrateCartState(
  { items: [goodLine, adultLine, imagelessLine, missingLine, null, "x"], governorate: "الغربية" },
  1
);
check("sanitize keeps only valid kids line", migrated.items.length === 1 && migrated.items[0].id === "p1");
check("sanitize drops adult/imageless/missing with Arabic notice", typeof migrated.sanitizedNotice === "string" && migrated.sanitizedNotice.includes("ZOMA"));
check("sanitize cleans undefined image entries", JSON.stringify(migrated.items[0].imageURLs) === JSON.stringify(["/products/p1/1.jpg"]));
check("sanitize recomputes total + clamps qty", migrated.items[0].totalPrice === 1000 && cart.sanitizeCartLine({ ...goodLine, quantity: 500 }).quantity === 99);
check("clean cart has no notice", cart.migrateCartState({ items: [goodLine] }, 2).sanitizedNotice === null);
check("bare array + garbage never crash", cart.migrateCartState([adultLine], 0).items.length === 0 && cart.migrateCartState("junk", 0).items.length === 0 && cart.migrateCartState(null, 0).items.length === 0);
check("cart UI shows notice + image guards", src("app/(routes)/cart/page.tsx").includes("sanitizedNotice") && src("app/(routes)/checkout/page.tsx").includes("sanitizedNotice") && src("app/(routes)/cart/_components/cart-item.tsx").includes("صورة المنتج قريبًا"));
check("branded Arabic error boundary", src("app/error.tsx").includes("ZomaWordmark") && src("app/error.tsx").includes("حصلت مشكلة") && !src("app/error.tsx").includes("زيّ"));

// --- Adult categories hidden everywhere ---
for (const name of ["تيشيرتات", "قمصان", "بناطيل", "بكسرات", "سويت شيرتات"]) {
  check(`adult category hidden: ${name}`, k.isAdultCategoryName(name) === true);
}
check("kids category with adult word kept", k.isAdultCategoryName("بناطيل أطفال") === false && k.isAdultCategoryName("حديثي ولادة") === false);
const cats = [
  { category: "تيشيرتات", productCount: 9 },
  { category: "قمصان", productCount: 4 },
  { category: "حديثي ولادة", productCount: 3 },
  { category: "بناتي", productCount: 0 },
  { category: "ولادي", productCount: 2 },
];
check("visible categories kids-only even with adult products", k.visibleCategoriesForTheme(cats, "zoma").map((c) => c.category).join(",") === "حديثي ولادة,ولادي");
check("sidebar/drawer/home filter categories", src("app/(routes)/shop/_components/sidebar-products.tsx").includes("visibleCategoriesForTheme") && src("components/mobile-drawer.tsx").includes("visibleCategoriesForTheme") && src("app/(routes)/page.tsx").includes("visibleCategoriesForTheme"));
check("shop listing excludes adult products", src("app/utils/filteredData.tsx").includes("isAdultCategoryProduct"));
check("adult category/product direct URL blocked", src("app/(routes)/shop/[category]/page.tsx").includes("isAdultCategoryName") && src("app/(routes)/product/[productId]/page.tsx").includes("isAdultCategoryProduct(core)"))

// --- Identity grep audit (storefront strings, zoma mode) ---
function walk(rel) {
  const abs = join(root, rel);
  const out = [];
  for (const entry of readdirSync(abs)) {
    const p = join(abs, entry);
    if (statSync(p).isDirectory()) out.push(...walk(join(rel, entry)));
    else if (/\.(ts|tsx)$/.test(entry)) out.push(join(rel, entry));
  }
  return out;
}
const storefrontFiles = [
  ...walk("app/(routes)"), ...walk("components"), ...walk("lib"), ...walk("hooks"),
];
const banned = ["زيّ", "ZAYY", "ستايل الشارع", "ستريت وير", "zayy@gmail.com", "01014250577"];
for (const term of banned) {
  const hits = storefrontFiles.filter((f) => {
    const text = src(f);
    // Legacy order-prefix readability in tracking is the one allowed ZAYY.
    if (term === "ZAYY" && f === "lib/tracking.ts") return false;
    return text.includes(term);
  });
  check(`grep audit: no «${term}» in storefront`, hits.length === 0);
  if (hits.length) console.error("  hits:", hits.join(", "));
}
// حضن الأم may exist ONLY in kids-fallback branches.
const kidsFallbackFiles = new Set([
  "lib/kids-theme.ts", "app/layout.tsx", "app/(routes)/page.tsx",
  "app/(routes)/shop/page.tsx", "components/footer.tsx",
  "components/home/kids-home-sections.tsx",
]);
const homHits = storefrontFiles.filter(
  (f) => src(f).includes("حضن الأم") && !kidsFallbackFiles.has(f)
);
check("grep audit: حضن الأم only in kids fallback", homHits.length === 0);
if (homHits.length) console.error("  hits:", homHits.join(", "));
check("footer © ZOMA + demo strip", src("components/footer.tsx").includes("© ${new Date().getFullYear()} ZOMA") && src("app/(routes)/layout.tsx").includes("<ZomaDemoBanner />"));
check("about/contact branch consistent", src("app/(routes)/about/page.tsx").includes("ZOMA_ADDRESS") && src("app/(routes)/contact/page.tsx").includes("ZOMA_HOURS") && !src("app/(routes)/contact/page.tsx").includes("mailto"));
check("admin title ZOMA + no street option", src("app/(admin)/admin/layout.tsx").includes("لوحة تحكم ZOMA") && !src("app/(admin)/admin/settings/_components/store-theme-panel.tsx").includes('save("street")'));

// --- Gallery guards ---
const slides = display.buildGallerySlides([undefined, "", "undefined", "/products/a/1.jpg", "/products/a/2.jpg"], null);
check("gallery drops undefined images, first valid leads", slides.length === 2 && slides[0].url === "/products/a/1.jpg");
check("gallery empty -> no slides (placeholder in UI)", display.buildGallerySlides([undefined], null).length === 0 && src("components/gallery/gallery.tsx").includes("صورة المنتج قريبًا"));
check("gallery selected sync + no opacity blank gate", src("components/gallery/gallery.tsx").includes("slidesKey") && !src("components/gallery/gallery.tsx").includes('classList.remove("opacity-0")'));

// --- Fit finder kids only ---
check("kids fit profile age/height/weight", fit.validateFitProfile({ mode: "kids", preference: "exact", ageMonths: 6, kidHeightCm: 68, kidWeightKg: 8 }).ok === true);
check("kids fit weight validated when given", fit.validateFitProfile({ mode: "kids", preference: "exact", ageMonths: 6, kidHeightCm: 68, kidWeightKg: 500 }).ok === false);
check("fit form kidsOnly hides adult tabs", src("components/fit/fit-profile-form.tsx").includes("kidsOnly") && src("components/fit/fit-profile-form.tsx").includes("وزن طفلك") && src("components/fit/fit-finder-card.tsx").includes("kidsOnly={isKidsTheme}"));
check("fit summary mentions weight", fit.fitProfileSummary({ mode: "kids", preference: "exact", ageMonths: 6, kidHeightCm: 68, kidWeightKg: 8 }).includes("وزنه 8 كيلو"));

// --- Complete look age/gender compatibility ---
const newborn = { id: "h", title: "طقم مولود", category: "حديثي ولادة", ageMinMonths: 0, ageMaxMonths: 3, gender: "unisex" };
check("newborn + newborn unisex ok", look.lookAgeGenderCompatible(newborn, { title: "بطانية", category: "حديثي ولادة", ageMinMonths: 0, ageMaxMonths: 6, gender: "unisex" }) === true);
check("newborn + 4-8y rejected", look.lookAgeGenderCompatible(newborn, { title: "طقم", category: "ولادي", ageMinMonths: 48, ageMaxMonths: 96, gender: "boys" }) === false);
check("newborn + wide toddler range rejected", look.lookAgeGenderCompatible(newborn, { title: "طقم", category: "بناتي", ageMinMonths: 0, ageMaxMonths: 24, gender: "girls" }) === false);
check("newborn + no-age candidate rejected", look.lookAgeGenderCompatible(newborn, { title: "شنطة", category: "شنط", gender: "unisex" }) === false);
const girlsDress = { id: "d", title: "فستان بناتي", category: "بناتي", ageMinMonths: 12, ageMaxMonths: 24, gender: "girls" };
check("girls dress + boys item rejected", look.lookAgeGenderCompatible(girlsDress, { title: "شورت ولادي", category: "ولادي", ageMinMonths: 12, ageMaxMonths: 24, gender: "boys" }) === false);
check("girls dress + girls/unisex ok", look.lookAgeGenderCompatible(girlsDress, { title: "شراب", category: "بناتي", ageMinMonths: 12, ageMaxMonths: 24, gender: "unisex" }) === true);
check("age overlap required", look.ageRangesOverlap({ ageMinMonths: 0, ageMaxMonths: 3 }, { ageMinMonths: 3, ageMaxMonths: 6 }) === false && look.ageRangesOverlap({ ageMinMonths: 0, ageMaxMonths: 6 }, { ageMinMonths: 3, ageMaxMonths: 12 }) === true);
const auto = look.selectAutoLook(
  { ...newborn, title: "سالوبيت مولود", category: "حديثي ولادة" },
  [
    { id: "a", title: "بنطلون ولادي كبير", category: "ولادي", ageMinMonths: 48, ageMaxMonths: 96, gender: "boys", variants: [{ stock: 5 }] },
    { id: "b", title: "شراب بيبي", category: "حديثي ولادة", ageMinMonths: 0, ageMaxMonths: 6, gender: "unisex", variants: [{ stock: 5 }] },
  ]
);
check("auto look never picks 4-8y for newborn", auto.every((p) => p.id !== "a"));
check("checkbox explanation exact", src("app/(routes)/product/[productId]/_components/complete-look.tsx").includes("اختاري القطع اللي عايزاها في الطقم"));

// --- Price / discount / free shipping ---
check("price filter max ceils to include max product", fmt.priceFilterBounds([100, 551.65]).max === 552 && fmt.priceFilterBounds([100, 551.65]).min === 100);
check("price filter bounds empty -> null", fmt.priceFilterBounds([]) === null && fmt.priceFilterBounds([0, NaN]) === null);
check("discount % floored, same rule everywhere", variants.discountPercentFor(1000, 749) === 25 && variants.priceDisplay({ price: 1000, finalPrice: 749 }).discountPercent === 25);
check("discount % null when fake/tiny", variants.discountPercentFor(1000, 1000) === null && variants.discountPercentFor(1000, 999) === null && variants.discountPercentFor(0, 0) === null);
check("free shipping claim only when threshold>0", shipping.freeShippingClaim(0, 5000) === null && shipping.freeShippingClaim(-5, 5000) === null);
check("free shipping claim mathematically true", shipping.freeShippingClaim(1000, 999).isFree === false && shipping.freeShippingClaim(1000, 1000).isFree === true && shipping.freeShippingClaim(1000, 999).remaining === 1);
check("marquee claim wording من not فوق", src("components/marquee.tsx").includes("شحن مجاني للطلبات من"));

// --- Order prefix ---
check("new order prefix ZOMA-", /^ZOMA-[A-Z0-9]{6}$/.test(checkout.generateOrderNumber()));
check("legacy ZAYY- readable", tracking.normalizeOrderNumberInput("ZAYY-7K4P9Q") === "ZAYY-7K4P9Q" && tracking.normalizeOrderNumberInput("zayy7k4p9q") === "ZAYY-7K4P9Q");
check("new ZOMA- + bare suffix", tracking.normalizeOrderNumberInput("ZOMA-7K4P9Q") === "ZOMA-7K4P9Q" && tracking.normalizeOrderNumberInput("7k4p9q") === "ZOMA-7K4P9Q");
check("bare suffix candidates cover legacy", JSON.stringify(tracking.orderNumberCandidates("7K4P9Q")) === JSON.stringify(["ZOMA-7K4P9Q", "ZAYY-7K4P9Q"]));
check("track placeholder ZOMA", src("app/(routes)/track/page.tsx").includes('placeholder="ZOMA-XXXXXX"'));

console.log(`zoma-ready: ${passed}/${passed + failed} passed`);
if (failed > 0) process.exit(1);
