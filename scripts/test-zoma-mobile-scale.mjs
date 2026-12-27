import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read=(p)=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
let passed=0; const check=(n,c)=>{assert.ok(c,n);passed+=1;};
const nav=read("components/navbar.tsx"), bottom=read("components/bottom-nav.tsx"), hero=read("components/home/zoma-mobile-hero.tsx")+read("components/home/zoma-hero-carousel.tsx"), card=read("components/ui/product-card.tsx"), shop=read("app/(routes)/shop/_components/mobile-shop-controls.tsx"), css=read("app/globals.css");
check("header 60 mobile 76 desktop",nav.includes("h-[60px]")&&nav.includes("md:h-[76px]"));
check("logo smaller mobile",nav.includes('logoClassName="h-9'));
check("bottom nav slimmer icons20",bottom.includes("min-h-14")&&bottom.includes('className="h-5 w-5"')&&bottom.includes("3.5rem"));
check("hero title 30",hero.includes("text-[30px]"));
check("hero shorter",hero.includes("h-[25rem]"));
check("hero controls 44",hero.includes("min-h-11 w-fit")&&hero.includes("min-h-11 w-full rounded-full"));
check("age circles 64",hero.includes("h-16 w-16"));
check("card image shorter mobile",card.includes("aspect-[4/5] sm:aspect-[3/4]"));
check("card name 15 price16",card.includes("text-[15px]")&&card.includes("text-base font-black"));
check("shop sticky under 60 header",shop.includes("top-[60px]"));
// Compact-filters phase (2026-12-28) supersedes 44px shop bar:
check("shop search 40",shop.includes("h-10 w-full border-2 border-[#bfe3d2]"));
check("chips 32",shop.includes("flex min-h-8 shrink-0"));
for (const p of ["app/(routes)/cart/page.tsx","app/(routes)/favorites/page.tsx","app/(routes)/profile/page.tsx"]) {
  check("page title 24 "+p,read(p).includes("text-[24px] font-extrabold lg:text-[32px]"));
}
// Shop title compacted to 20 mobile / 24 md in compact-filters phase.
check("shop title 20/24",read("app/(routes)/shop/page.tsx").includes("text-[20px] font-extrabold leading-tight md:text-[24px] lg:text-[32px]"));
check("profile inputs 48",read("app/(routes)/profile/_components/profile-form.tsx").includes("flex h-12 w-full"));
check("mobile body 14 scoped",css.includes("@media (max-width: 767px)")&&css.includes('[data-theme="zoma"] {\n    font-size: 14px;'));
check("homepage section pad 24",read("app/(routes)/page.tsx").includes("py-6 lg:py-14"));
console.log(`zoma-mobile-scale: ${passed}/${passed}`);
