import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const mobile = readFileSync(
  new URL("../components/home/zoma-hero-carousel.tsx", import.meta.url),
  "utf8",
);
let passed = 0;
function check(name, condition) {
  assert.ok(condition, name);
  passed += 1;
}

check("hero container full width", mobile.includes("relative w-full overflow-hidden")&&mobile.includes("h-[25rem]"));
check("no dark hero backdrop", !mobile.includes("bg-[#23404D]"));
check(
  "image fills container cover center",
  mobile.includes('className="h-full w-full object-cover object-center"'),
);
check("no object-contain", !mobile.includes("object-contain"));

// The black side bars were baked into the asset itself (800x1000 with
// 66px black columns each side); the cropped asset is 668x1000.
const jpeg = readFileSync(new URL("../public/images/hero/mother-baby.jpg", import.meta.url));
let width = 0;
let height = 0;
for (let i = 2; i < jpeg.length - 9; ) {
  if (jpeg[i] !== 0xff) break;
  const marker = jpeg[i + 1];
  const length = jpeg.readUInt16BE(i + 2);
  if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
    height = jpeg.readUInt16BE(i + 5);
    width = jpeg.readUInt16BE(i + 7);
    break;
  }
  i += 2 + length;
}
check("hero asset cropped of baked black bars", width === 668 && height === 1000);

console.log(`zoma-hero-fit: ${passed}/${passed} passed`);
