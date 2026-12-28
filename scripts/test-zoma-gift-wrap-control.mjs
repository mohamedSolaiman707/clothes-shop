// ZOMA gift-wrap control checks — run:
// node scripts/test-zoma-gift-wrap-control.mjs
// 2026-12-28: Mo — we don't know if the brand actually gift-wraps,
// so wrap is admin-controlled and DEFAULT HIDDEN. Admin sets fee +
// optional free-above threshold; checkout shows it unchecked with
// the price; the server ignores a sent gift flag while disabled.
import { readFileSync, writeFileSync, mkdtempSync } from "fs";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { fileURLToPath, pathToFileURL } from "url";
import ts from "typescript";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");
const dir = mkdtempSync(join(tmpdir(), "gift-wrap-"));
const source = read("lib/kids-theme.ts");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
});
const modulePath = join(dir, "kids-theme.mjs");
writeFileSync(modulePath, outputText);
const k = await import(pathToFileURL(modulePath).href);

let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) pass++;
  else { fail++; console.log("FAIL", name); }
}

// Default hidden: only explicit true enables.
check("enabled absent -> hidden", k.parseGiftWrapEnabled(undefined) === false);
check("enabled garbage -> hidden", k.parseGiftWrapEnabled("yes") === false);
check("enabled 'false' -> hidden", k.parseGiftWrapEnabled("false") === false);
check("enabled 'true' -> shown", k.parseGiftWrapEnabled("true") === true);
check("enabled true -> shown", k.parseGiftWrapEnabled(true) === true);

// Free-above parsing/validation.
check("freeAbove 1000", k.parseGiftWrapFreeAbove("1000") === 1000);
check("freeAbove missing -> 0", k.parseGiftWrapFreeAbove(undefined) === 0);
check("freeAbove negative -> 0", k.parseGiftWrapFreeAbove("-5") === 0);
check("freeAbove valid", k.isValidGiftWrapFreeAbove(0) && k.isValidGiftWrapFreeAbove(100000));
check("freeAbove invalid", !k.isValidGiftWrapFreeAbove(-1) && !k.isValidGiftWrapFreeAbove("1000"));

// Fee rule.
const on = { enabled: true, fee: 40, freeAbove: 1000 };
check("fee below threshold", k.resolveGiftWrapFee(on, 999) === 40);
check("free at threshold", k.resolveGiftWrapFee(on, 1000) === 0);
check("free above threshold", k.resolveGiftWrapFee(on, 1500) === 0);
check("no threshold -> fee", k.resolveGiftWrapFee({ ...on, freeAbove: 0 }, 5000) === 40);
check("disabled -> no fee", k.resolveGiftWrapFee({ ...on, enabled: false }, 100) === 0);

// Server selection: disabled + flag sent = ignored completely.
const abuse = k.resolveGiftWrapSelection({
  requested: true,
  settings: { enabled: false, fee: 40, freeAbove: 0 },
  subtotal: 500,
});
check("disabled flag ignored", abuse.giftWrap === false && abuse.giftWrapFee === 0);
const legit = k.resolveGiftWrapSelection({ requested: true, settings: on, subtotal: 500 });
check("enabled flag charged", legit.giftWrap === true && legit.giftWrapFee === 40);
const freeLegit = k.resolveGiftWrapSelection({ requested: true, settings: on, subtotal: 1000 });
check("enabled flag free at threshold", freeLegit.giftWrap === true && freeLegit.giftWrapFee === 0);
const notRequested = k.resolveGiftWrapSelection({ requested: false, settings: on, subtotal: 500 });
check("not requested -> none", notRequested.giftWrap === false && notRequested.giftWrapFee === 0);
const stringFlag = k.resolveGiftWrapSelection({ requested: "true", settings: on, subtotal: 500 });
check("string flag rejected", stringFlag.giftWrap === false);

// Wiring: settings keys read in the aggregated map, server getter,
// admin API validation, shipping API exposure, checkout gating,
// checkout API server truth, homepage promises gated.
const map = read("lib/store-settings-map.ts");
check("settings map reads gift keys",
  map.includes("GIFT_WRAP_ENABLED_KEY") && map.includes("GIFT_WRAP_FREE_ABOVE_KEY"));
const server = read("lib/store-settings-server.ts");
check("server getter defaults hidden",
  server.includes("getGiftWrapSettingsServer") &&
  server.includes("parseGiftWrapEnabled(map[GIFT_WRAP_ENABLED_KEY])"));
const adminApi = read("app/api/admin/store-theme/route.ts");
check("admin API validates toggle + threshold",
  adminApi.includes('typeof body.giftWrapEnabled !== "boolean"') &&
  adminApi.includes("isValidGiftWrapFreeAbove(body.giftWrapFreeAbove)"));
const shippingApi = read("app/api/shipping/route.ts");
check("shipping API exposes gift control",
  shippingApi.includes("giftWrapEnabled: gift.enabled") &&
  shippingApi.includes("giftWrapFreeAbove: gift.freeAbove"));
const checkoutApi = read("app/api/checkout/route.ts");
check("checkout API resolves server-side",
  checkoutApi.includes("resolveGiftWrapSelection({") &&
  checkoutApi.includes("const giftMessage = giftWrap ? requestedGiftMessage : null"));
const checkoutPage = read("app/(routes)/checkout/page.tsx");
check("checkout renders gift only when enabled",
  checkoutPage.includes("{giftWrapEnabled && (") &&
  checkoutPage.includes("تغليف هدية مولود وكارت إهداء"));
check("checkout unchecked by default + price/hint",
  checkoutPage.includes("useState(false)") &&
  checkoutPage.includes("مجاني للطلبات فوق") &&
  checkoutPage.includes("giftWrap: giftSelected"));
const panel = read("app/(admin)/admin/settings/_components/store-theme-panel.tsx");
check("admin panel toggle + disabled inputs",
  panel.includes("إظهار خيار التغليف للعميلة") &&
  panel.includes("فعّليه بس لو بتغلفوا فعلًا") &&
  panel.includes("disabled={!giftEnabled}"));
const home = read("app/(routes)/page.tsx");
check("homepage gift promises gated",
  home.includes("{giftWrapSettings.enabled && <KidsGiftSection />}") &&
  home.includes("giftWrapEnabled={giftWrapSettings.enabled}"));

console.log(`zoma-gift-wrap-control: ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
