// ZOMA center empty-cart checks —
// run: node scripts/test-zoma-center-empty-cart.mjs
// Mo approved 2026-12-28 «تسنتر بس»: empty-cart card centers vertically
// between header and mobile bottom nav; centering only, no suggestions,
// no copy/logic changes, non-empty cart layout untouched.
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");
const cart = read("app/(routes)/cart/page.tsx");
const bottomNav = read("components/bottom-nav.tsx");
const marquee = read("components/marquee.tsx");
const navbar = read("components/navbar.tsx");

let pass = 0,
  fail = 0;
function check(name, cond) {
  if (cond) pass++;
  else {
    fail++;
    console.log("FAIL", name);
  }
}

// Heights the centering math depends on (guard against silent drift).
check("marquee 2rem", marquee.includes("flex h-8 items-center"));
check("navbar 60px mobile / 76px md", navbar.includes("h-[60px]") && navbar.includes("md:h-[76px]"));
check("bottom nav 3.5rem + safe area, md:hidden",
  bottomNav.includes("h-[calc(3.5rem+env(safe-area-inset-bottom))] md:hidden"));

// Empty state: flex column filling viewport minus marquee+navbar+bottomnav.
check("empty flag", cart.includes("const isEmpty = items.length === 0;"));
check("empty min-height mobile accounts header+bottomnav+safe",
  cart.includes("min-h-[calc(100dvh-9.25rem-env(safe-area-inset-bottom))]"));
check("empty min-height md accounts taller navbar, no bottom nav",
  cart.includes("md:min-h-[calc(100dvh-6.75rem)]"));
check("empty container is flex column", cart.includes("flex min-h-[calc(100dvh-9.25rem") && cart.includes("flex-col px-4 py-6"));
check("card wrapper centers in remaining space",
  cart.includes('<div className="flex flex-1 items-center justify-center py-6">'));
check("card full width capped", cart.includes("mx-auto flex w-full max-w-md flex-col items-center"));
check("old top-glued margin gone", !cart.includes("mx-auto mt-6 flex max-w-md"));

// Title stays at top, copy unchanged, no suggestions added.
check("title kept", cart.includes("سلة التسوق"));
check("empty copy kept", cart.includes("سلتك لسه فاضية") && cart.includes("اختاري قطعة لطفلك وهنحفظها لك هنا."));
check("cta kept", cart.includes('href="/shop"') && cart.includes("كمّلي تسوق"));
check("no suggestions in empty state", !cart.includes("قطع ممكن تعجبك"));

// Non-empty cart layout/logic untouched.
check("non-empty classes exact",
  cart.includes('"mx-auto max-w-7xl min-h-screen"') &&
  cart.includes('"px-4 py-6 pb-40 sm:px-6 sm:py-8 lg:px-8 lg:pb-8"'));
check("items grid kept", cart.includes("lg:grid lg:grid-cols-12"));
check("summary/look/save still gated on items",
  (cart.match(/items\.length > 0/g) || []).length >= 3);
check("validate effect kept", cart.includes("/api/cart/validate"));

console.log(`zoma-center-empty-cart: ${pass}/${pass + fail}`);
if (fail) process.exit(1);
