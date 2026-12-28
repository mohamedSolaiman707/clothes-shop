// ZOMA live/operational checks — run: node scripts/test-zoma-live.mjs
// No demo strip/copy anywhere customer/admin-facing, checkout + COD +
// gift wrap actually submit, unpriced governorate guard stays Arabic,
// confirmation/WhatsApp use the store number, SEO indexable.
import { readFileSync, readdirSync, statSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = (rel) => readFileSync(join(root, rel), "utf8");
let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) passed++;
  else { failed++; console.error("FAIL:", name); }
}
function walk(rel) {
  const out = [];
  for (const entry of readdirSync(join(root, rel))) {
    const p = join(rel, entry);
    if (statSync(join(root, p)).isDirectory()) out.push(...walk(p));
    else if (/\.(ts|tsx)$/.test(entry)) out.push(p);
  }
  return out;
}
const files = [...walk("app"), ...walk("components"), ...walk("lib")];
for (const term of ["تصور مقترح", "نسخة عرض", "الطلبات متوقفة", "ZOMA_DEMO", "checkoutDemoBlock", "ZomaDemoBanner", "isZomaDemo"]) {
  const hits = files.filter((f) => src(f).includes(term));
  check(`no «${term}» in app/components/lib`, hits.length === 0);
  if (hits.length) console.error("  hits:", hits.join(", "));
}

const checkoutPage = src("app/(routes)/checkout/page.tsx");
check("checkout posts real order COD", checkoutPage.includes('axios.post("/api/checkout"') && checkoutPage.includes('paymentMethod: "cod"'));
check("gift wrap submitted", checkoutPage.includes("giftWrap: giftSelected") && checkoutPage.includes("giftMessage: giftSelected ? giftMessage.trim()"));
check("submit enabled when shipping ready", checkoutPage.includes("disabled={submitting || !shippingReady}") && checkoutPage.includes('"تأكيد الطلب"'));
check("COD only, no fake online option (concept A)", checkoutPage.includes("الدفع عند الاستلام") && !checkoutPage.includes("دفع أونلاين"));
check("unpriced governorate Arabic guard UI", checkoutPage.includes("UNPRICED_GOVERNORATE_MESSAGE") && src("lib/hardening.ts").includes("الشحن للمحافظة دي مش متسعّر حاليًا"));

const checkoutApi = src("app/api/checkout/route.ts");
check("checkout API no demo 403", !checkoutApi.includes("demo") && checkoutApi.includes("await req.json()"));
check("checkout API COD only honest", checkoutApi.includes('body?.paymentMethod !== "cod"') && checkoutApi.includes("الدفع أونلاين غير متاح حاليًا"));
check("gift fee server-side", checkoutApi.includes("getGiftWrapSettingsServer") && checkoutApi.includes("resolveGiftWrapSelection") && checkoutApi.includes("cleanGiftMessage"));
check("unpriced governorate rejected server", checkoutApi.includes("isPricedShippingRate(rate)") && checkoutApi.includes("UNPRICED_GOVERNORATE_MESSAGE"));

const confirmation = src("app/(routes)/checkout/confirmation/page.tsx");
check("confirmation ZOMA + store whatsapp", confirmation.includes("هنتصل بيكي من ZOMA") && confirmation.includes("wa.me/${WHATSAPP_NUMBER}") && src("lib/brand.ts").includes('WHATSAPP_NUMBER = "201014724372"'));
check("confirmation gift wrap line", confirmation.includes("تغليف هدية وكارت"));

const rootLayout = src("app/layout.tsx");
check("metadata real + indexable", rootLayout.includes("ZOMA | New Baby..New Life") && rootLayout.includes("index: true") && !rootLayout.includes("index: false"));
check("robots allows storefront + sitemap", src("app/robots.ts").includes('allow: "/"') && src("app/robots.ts").includes("/sitemap.xml"));
check("sitemap static + catalog", src("app/sitemap.ts").includes('absoluteUrl("/shop")') && src("app/sitemap.ts").includes("getSitemapDataServer"));
check("org JSON-LD branch address/hours/phone", src("lib/seo.ts").includes("مول إعمار الدلتا") && src("lib/seo.ts").includes('"09:00"') && src("lib/seo.ts").includes("WHATSAPP_NUMBER"));

const panel = src("app/(admin)/admin/settings/_components/store-theme-panel.tsx");
check("admin ZOMA live copy + shipping checklist hint", panel.includes("جاهز للتشغيل واستقبال الطلبات") && panel.includes("سعّري شحن كل"));
check("footer operational copyright", src("components/footer.tsx").includes("© ${new Date().getFullYear()} ZOMA — جميع الحقوق محفوظة"));

console.log(`zoma-live: ${passed}/${passed + failed} passed`);
if (failed > 0) process.exit(1);
