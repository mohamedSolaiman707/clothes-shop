// ZOMA brand-preset unit checks — run: node scripts/test-zoma-preset.mjs
// Theme parsing/kids inheritance, demo checkout guard, branch facts,
// category entries, and source guards for the wiring (admin third
// option, demo banner, original wordmark, server guard before parsing).
import { readFileSync, writeFileSync, mkdtempSync } from "fs";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { fileURLToPath, pathToFileURL } from "url";
import ts from "typescript";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = mkdtempSync(join(tmpdir(), "zoma-preset-"));
function transpile(name) {
  const source = readFileSync(join(root, "lib", `${name}.ts`), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
  });
  writeFileSync(join(dir, `${name}.mjs`), outputText);
}
transpile("kids-theme");
transpile("zoma-preset");
const k = await import(pathToFileURL(join(dir, "kids-theme.mjs")).href);
const z = await import(pathToFileURL(join(dir, "zoma-preset.mjs")).href);

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) passed++;
  else { failed++; console.error("FAIL:", name); }
}
const src = (rel) => readFileSync(join(root, rel), "utf8");

// --- Theme parsing + kids inheritance ---
check("theme zoma parses", k.parseStoreTheme("zoma") === "zoma");
check("theme kids still parses", k.parseStoreTheme("kids") === "kids");
check("theme street/garbage -> zoma", k.parseStoreTheme("street") === "zoma" && k.parseStoreTheme("x") === "zoma" && k.parseStoreTheme(undefined) === "zoma");
check("zoma is kids-like", k.isKidsLikeTheme("zoma") === true);
check("kids is kids-like", k.isKidsLikeTheme("kids") === true);
check("legacy street is kids-like (ZOMA)", k.isKidsLikeTheme("street") === true);
const zomaCopy = k.themeCopy("zoma");
check("zoma copy title", zomaCopy.storeTitle === "ZOMA | New Baby..New Life");
check("zoma copy feminine kids", zomaCopy.isKids && zomaCopy.chooseSizeFirst === "اختاري المقاس أولًا" && zomaCopy.completeLook === "كمّلي الطقم");
check("kids copy unchanged", k.themeCopy("kids").storeTitle === "حضن الأم | ملابس أطفال وبيبي");
check("legacy street copy is ZOMA", k.themeCopy("street").isKids === true && k.themeCopy("street").storeName === "ZOMA");

// --- Demo checkout guard (pure) ---
check("zoma blocks orders", typeof z.checkoutDemoBlock("zoma") === "string" && z.checkoutDemoBlock("zoma").includes("نسخة عرض"));
check("kids orders flow", z.checkoutDemoBlock("kids") === null);
check("legacy street orders blocked (ZOMA demo)", typeof z.checkoutDemoBlock("street") === "string");
check("garbage orders blocked (ZOMA demo)", typeof z.checkoutDemoBlock(undefined) === "string" && typeof z.checkoutDemoBlock("x") === "string");
check("isZomaTheme", z.isZomaTheme("zoma") && !z.isZomaTheme("kids") && z.isZomaTheme(null) && z.isZomaTheme("street"));

// --- Branch facts (public Facebook research) ---
check("slogan", z.ZOMA_SLOGAN === "New Baby..New Life" && z.ZOMA_TITLE === "ZOMA | New Baby..New Life");
check("hero headline", z.ZOMA_HERO_HEADLINE === "كل احتياجاتك انتي والبيبي في مكان واحد");
check("hero newborn to 3y + prices visible", z.ZOMA_HERO_SUB.includes("حديثي الولادة") && z.ZOMA_HERO_SUB.includes("3 سنين") && z.ZOMA_HERO_SUB.includes("الأسعار واضحة"));
check("address Tanta branch", z.ZOMA_ADDRESS === "طنطا، شارع الأشرف، مول إعمار الدلتا، الدور التاني فوق فتح الله");
check("phone display/intl match", z.ZOMA_PHONE_DISPLAY === "01014724372" && z.ZOMA_WHATSAPP_NUMBER === "201014724372");
check("hours", z.ZOMA_HOURS.includes("9 صباحًا") && z.ZOMA_HOURS.includes("11 مساءً"));
check("demo banner exact", z.ZOMA_DEMO_BANNER === "تصور مقترح لمتجر ZOMA — نسخة عرض");
check("demo order message has branch whatsapp", z.ZOMA_DEMO_ORDER_MESSAGE.includes("01014724372"));

// --- Age chips + category entries ---
check("age chips newborn..2-3", z.ZOMA_AGE_CHIPS.length === 5 && z.ZOMA_AGE_CHIPS[0].id === "newborn" && z.ZOMA_AGE_CHIPS[4].label === "2-3 سنين");
check("age chip ids are real presets", z.ZOMA_AGE_CHIPS.every((c) => k.agePresetById(c.id)));
const labels = z.ZOMA_CATEGORY_ENTRIES.map((e) => e.label);
for (const label of ["حديثي ولادة", "بناتي", "ولادي", "عربيات وكراسي", "مستلزمات رضاعة وعناية", "شنط وبطاطين", "هدايا"]) {
  check(`category entry ${label}`, labels.includes(label));
}
check("girls/boys real facets", z.ZOMA_CATEGORY_ENTRIES.find((e) => e.label === "بناتي").href === "/shop?gender=girls" && z.ZOMA_CATEGORY_ENTRIES.find((e) => e.label === "ولادي").href === "/shop?gender=boys");
check("newborn/gift age facet", z.ZOMA_CATEGORY_ENTRIES.find((e) => e.label === "هدايا").href === "/shop?age=newborn");

// --- Source guards: wiring ---
const panel = src("app/(admin)/admin/settings/_components/store-theme-panel.tsx");
check("admin ZOMA default option, no street", panel.includes("ZOMA — الهوية الافتراضية") && panel.includes('save("zoma")') && !panel.includes('save("street")'));
check("admin kids advanced fallback only", panel.includes("خيارات متقدمة") && panel.includes("احتياطي متقدم") && !panel.includes("ارجع لـ«شبابي»"));
const api = src("app/api/admin/store-theme/route.ts");
check("admin API accepts zoma, rejects street", api.includes('body.theme !== "zoma"') && !api.includes('body.theme !== "street"'));
const layout = src("app/(routes)/layout.tsx");
check("demo banner in layout zoma only", layout.includes('storeTheme === "zoma" && <ZomaDemoBanner />'));
const checkoutApi = src("app/api/checkout/route.ts");
check("server guard before body parse", checkoutApi.indexOf("checkoutDemoBlock") < checkoutApi.indexOf("await req.json()") && checkoutApi.includes("status: 403"));
const checkoutPage = src("app/(routes)/checkout/page.tsx");
check("checkout submit disabled in demo", checkoutPage.includes("disabled={isZomaDemo || submitting") && checkoutPage.includes("نسخة عرض — الطلبات متوقفة"));
const brand = src("components/zoma-brand.tsx");
check("original wordmark letters/colors", brand.includes('"#35B26F"') && brand.includes('"#F97316"') && brand.includes('"#EC4899"') && brand.includes('"#3B82F6"'));
check("mascot is inline SVG, no asset copy", brand.includes("<svg") && !brand.includes("/logo") && !brand.includes("http"));
const home = src("app/(routes)/page.tsx");
check("homepage zoma hero + branch", home.includes("<ZomaHero />") && home.includes("<ZomaBranchSection />") && home.includes("مختارات ZOMA"));
const footer = src("components/footer.tsx");
check("footer zoma contact", footer.includes("ZOMA_WHATSAPP_NUMBER") && footer.includes("ZOMA_ADDRESS") && footer.includes("ZOMA_HOURS"));
const css = src("app/globals.css");
check("css zoma tokens + shared kids surfaces", css.includes('[data-theme="zoma"]') && css.includes(':is([data-theme="kids"], [data-theme="zoma"])'));
const rootLayout = src("app/layout.tsx");
check("root title zoma + noindex demo", rootLayout.includes("ZOMA | New Baby..New Life") && rootLayout.includes("index: false"));

console.log(`zoma-preset: ${passed}/${passed + failed} passed`);
if (failed > 0) process.exit(1);
