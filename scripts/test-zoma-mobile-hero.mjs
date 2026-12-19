import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";

const mobile = readFileSync(
  new URL("../components/home/zoma-mobile-hero.tsx", import.meta.url),
  "utf8",
);
const sections = readFileSync(
  new URL("../components/home/zoma-home-sections.tsx", import.meta.url),
  "utf8",
);
const carousel = readFileSync(new URL("../components/home/zoma-hero-carousel.tsx", import.meta.url),"utf8");
const heroLib = readFileSync(new URL("../lib/hero-carousel.ts", import.meta.url),"utf8");
const form = readFileSync(
  new URL("../components/home/kids-hero-age-form.tsx", import.meta.url),
  "utf8",
);

let passed = 0;
function check(name, condition) {
  assert.ok(condition, name);
  passed += 1;
}

check("mobile only", mobile.includes('className="md:hidden"'));
check("desktop hero unchanged block", sections.includes("hidden max-w-7xl") && sections.includes("md:block"));
check("mother baby photo", heroLib.includes("/images/hero/mother-baby.jpg"));
check("photo priority", carousel.includes("priority={i === 0}"));
check("headline overlay", heroLib.includes("ZOMA_HERO_HEADLINE") && carousel.includes("bg-gradient-to-t"));
check("cta shop", heroLib.includes("تسوقي الآن") && heroLib.includes('ctaHref: "/shop"'));
check("trust row", carousel.includes("الدفع عند الاستلام") && carousel.includes("فرع طنطا"));
check("search below hero", mobile.includes('role="search"') && mobile.includes("/shop?q="));
check("age circles scroll", mobile.includes("overflow-x-auto") && mobile.includes("rounded-full"));
check("age links", mobile.includes("/shop?age=${chip.id}"));
check("size helper collapsed by default", mobile.includes("useState(false)") && mobile.includes("aria-expanded={sizeOpen}"));
check("size form only when open", mobile.includes("{sizeOpen && ("));
check("unique form ids", mobile.includes('idPrefix="zoma-mobile-hero"') && form.includes("idPrefix"));
check("no huge chips stack mobile", !mobile.includes("AGE_CHIP_STYLES"));
const photo = new URL("../public/images/hero/mother-baby.jpg", import.meta.url);
check("hero photo exists", existsSync(photo));
check("hero photo optimized", existsSync(photo) && statSync(photo).size < 180_000);
check(
  "hero credit recorded",
  readFileSync(new URL("../public/images/hero/CREDITS.md", import.meta.url), "utf8").includes("7282923"),
);

console.log(`zoma-mobile-hero: ${passed}/${passed} passed`);
