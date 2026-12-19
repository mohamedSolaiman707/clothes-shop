import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";

const source = readFileSync(
  new URL("../components/home/zoma-home-sections.tsx", import.meta.url),
  "utf8",
);
const section = source.slice(
  source.indexOf("export function ZomaCategoryEntries()"),
  source.indexOf("export function ZomaTrustStrip()"),
);

let passed = 0;
function check(name, condition) {
  assert.ok(condition, name);
  passed += 1;
}

check("phone tile removed from categories", !section.includes("اسألي الفرع واتساب"));
check("phone number removed from categories", !section.includes("ZOMA_PHONE_DISPLAY"));
check("all-products tile balances grid", section.includes('label: "كل المنتجات"'));
check("all-products links to shop", section.includes('href: "/shop"'));
check("desktop four columns", section.includes("lg:grid-cols-4"));
check("mobile two columns", section.includes("grid-cols-2"));
check("accessible section label", section.includes('aria-labelledby="zoma-categories-title"'));
check("accessible card labels", section.includes("aria-label={`${entry.label}"));
check("keyboard focus ring", section.includes("focus-visible:ring-2"));
check("hover lift", section.includes("hover:-translate-y-1"));
check("reduced motion respected", section.includes("motion-reduce:transform-none"));

check("photo fixed height not huge aspect", section.includes("h-24") && section.includes("lg:h-40") && !section.includes("aspect-[4/3]"));
check("white card body", section.includes("bg-white"));
check("rounded 18", section.includes("rounded-[18px]"));
check("category card class escapes pill radius", section.includes("zoma-category-card"));
const globals = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
check("global pill rule excludes category cards", globals.includes("a:not(.zoma-category-card)"));
check("category card radius forced 18px", globals.includes("a.zoma-category-card {\n  border-radius: 18px;"));
check("category image corners square", globals.includes("a.zoma-category-card img {\n  border-radius: 0;"));
check("compact section width", section.includes("max-w-6xl"));
check("hover image zoom", section.includes("group-hover:scale-105"));
check("lazy images", section.includes('loading="lazy"'));
check("responsive sizes", section.includes("sizes="));
check("no svg category icons", !source.includes("CategoryIcon"));

for (const photo of [
  "newborn",
  "girls",
  "boys",
  "strollers",
  "feeding",
  "bags-blankets",
  "gifts",
  "all",
]) {
  const path = new URL(`../public/images/categories/${photo}.jpg`, import.meta.url);
  check(`photo ${photo} referenced`, source.includes(`/images/categories/${photo}.jpg`));
  check(`photo ${photo} exists`, existsSync(path));
  check(`photo ${photo} optimized`, existsSync(path) && statSync(path).size < 150_000);
}

console.log(`zoma-categories-design: ${passed}/${passed} passed`);
