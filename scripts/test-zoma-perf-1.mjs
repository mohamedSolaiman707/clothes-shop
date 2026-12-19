import { readFileSync } from "node:fs";
let pass = 0, fail = 0;
const check = (name, cond) => { cond ? pass++ : (fail++, console.log("FAIL", name)); };
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

const vercel = JSON.parse(read("vercel.json"));
check("functions region fra1", JSON.stringify(vercel.regions) === '["fra1"]');

const map = read("lib/store-settings-map.ts");
check("one aggregated findMany", (map.match(/storeSetting\.findMany/g) || []).length === 1);
check("settings cached 60s tag", map.includes("revalidate: 60") && map.includes("STORE_SETTINGS_CACHE_TAG"));
check("all 5 keys aggregated", ["STORE_THEME_KEY","EXCHANGE_DAYS_KEY","GIFT_WRAP_FEE_KEY","FREE_SHIPPING_THRESHOLD_KEY","AI_MODEL_PANEL_KEY"].every(k => map.includes(k)));

const settings = read("lib/store-settings-server.ts");
check("no per-getter findUnique", !settings.includes("storeSetting.findUnique"));
const shipping = read("lib/shipping-server.ts");
check("shipping threshold from map", shipping.includes("getStoreSettingsMapServer") && !shipping.includes("storeSetting.findUnique"));
const serverData = read("lib/server-data.ts");
check("threshold getter delegates", serverData.includes("getFreeShippingThresholdSettingServer"));

for (const f of ["app/api/shipping/route.ts","app/api/admin/store-theme/route.ts","app/api/admin/ai-model/config/route.ts"]) {
  check(`invalidation ${f}`, read(f).includes("revalidateStoreSettings()"));
}

const layout = read("app/layout.tsx");
check("no static arSA in root layout", !layout.includes('from "@clerk/localizations"'));
// Perf phase 3: root mounts ClerkGate; the provider itself is
// behind its dynamic import (guests never download Clerk).
check("deferred clerk provider", layout.includes("<ClerkGate") && read("providers/clerk-gate.tsx").includes('import("./clerk-provider")'));
check("cairo variable swap", layout.includes('display: "swap"'));
const provider = read("providers/clerk-provider.tsx");
check("localization lazy import", provider.includes('import("@clerk/localizations")'));
check("auth routes load immediately", read("lib/clerk-gate.ts").includes("/sign-in") && read("lib/clerk-gate.ts").includes("__client_uat"));
check("clerk provider still mounted", provider.includes("<ClerkProvider"));

const compress = read("lib/compress-image.ts");
check("compress max edge webp", compress.includes("1600") && compress.includes("image/webp"));
check("compress failure returns original", compress.includes("catch") && compress.includes("return file"));
for (const f of ["app/(admin)/admin/products/new/_components/add-product.tsx","app/(admin)/admin/products/_components/edit-form.tsx","app/(admin)/admin/billboards/_components/new-billboard.tsx"]) {
  check(`compress on upload ${f}`, read(f).includes("compressImage"));
}

console.log(`zoma-perf-1: ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
