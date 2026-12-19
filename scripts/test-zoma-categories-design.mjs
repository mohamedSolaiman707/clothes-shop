import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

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

for (const icon of [
  "newborn",
  "girls",
  "boys",
  "stroller",
  "bottle",
  "bag",
  "gift",
  "all",
]) {
  check(`icon ${icon}`, source.includes(`case "${icon}":`));
}

console.log(`zoma-categories-design: ${passed}/${passed} passed`);
