// ZOMA compact mobile filter bar checks —
// run: node scripts/test-zoma-compact-filters.mjs
// Mo approved 2026-12-28: filters took ~half the 390px screen before
// the first product. Guards the denser mobile scale (40px search,
// 36px gender/filter/sort, 32px chips, compact heading) and that
// filter logic/URL params/desktop classes are untouched.
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");
const controls = read("app/(routes)/shop/_components/mobile-shop-controls.tsx");
const shopPage = read("app/(routes)/shop/page.tsx");
const categoryPage = read("app/(routes)/shop/[category]/page.tsx");
const layout = read("app/(routes)/shop/layout.tsx");

let pass = 0,
  fail = 0;
function check(name, cond) {
  if (cond) pass++;
  else {
    fail++;
    console.log("FAIL", name);
  }
}

// Denser mobile scale.
check("chips 32px", controls.includes("flex min-h-8 shrink-0"));
check("no 44px controls left in mobile bar", !controls.includes("min-h-11"));
check("search 40px", controls.includes('"h-10 w-full border-2 border-[#bfe3d2]'));
check("gender buttons 36px", controls.includes("min-h-9 text-[13px]"));
check("filter button 36px", controls.includes("relative flex min-h-9"));
check("sort select 36px", controls.includes('"min-h-9 min-w-0 flex-1'));
check("age row tight margin", controls.includes("-mx-4 mt-2 flex snap-x gap-1.5"));
check("brand row tight margin", controls.includes("-mx-4 mt-1.5 flex snap-x gap-1.5"));
check("filter row tight margin", controls.includes('<div className="mt-1.5 flex items-center gap-1.5">'));
check("shop heading compact mobile", shopPage.includes("mb-2 mt-2.5") && shopPage.includes("text-[20px]"));
check("category heading compact mobile", categoryPage.includes("mb-2 mt-2.5") && categoryPage.includes("text-[20px]"));
check("layout mobile padding trimmed", layout.includes("py-2 md:py-5") && layout.includes("pt-1 md:p-4"));

// Desktop preserved via md: variants.
check("desktop heading size kept", shopPage.includes("md:text-[24px] lg:text-[32px]"));
check("desktop layout padding kept", layout.includes("md:py-5"));

// Logic / URL params unchanged.
for (const param of ['p.set("gender"', 'p.set("age"', 'p.set("brand"', 'p.set("sort"', 'p.set("q"']) {
  check(`param kept ${param}`, controls.includes(param));
}
check("brand chips still rendered", controls.includes("كل البراندات") && controls.includes("brand.productCount"));
check("age chips still rendered", controls.includes("كل الأعمار") && controls.includes("AGE_PRESETS.map"));
check("filter sheet still wired", controls.includes("MobileFilterSheet") && controls.includes("openSheet"));
check("active states kept", controls.includes("aria-pressed") && controls.includes("border-brand bg-brand"));

console.log(`zoma-compact-filters: ${pass}/${pass + fail}`);
if (fail) process.exit(1);
