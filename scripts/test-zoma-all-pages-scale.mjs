import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
let passed = 0;
const check = (n, c) => { assert.ok(c, n); passed += 1; };

// Global mobile scale layer (titles 24, buttons 44, inputs stay 48)
const css = read("app/globals.css");
check("global display-type cap 24", css.includes('[data-theme="zoma"] :where(.text-3xl, .text-4xl, .text-5xl, .text-6xl)') && css.includes("font-size: 1.5rem"));
check("global button cap 44 not inputs", css.includes('[data-theme="zoma"] :where(button, a).h-12') && !css.includes(":where(button, a, input).h-12"));
check("global pastel border-ink surfaces", css.includes("border-color: #cfe8da") && css.includes("border-radius: 1.25rem") && css.includes(":not([aria-pressed])"));
check("global spacing caps", css.includes('[data-theme="zoma"] .py-24') && css.includes('[data-theme="zoma"] :where(.mt-10, .mt-12)'));

// Auth / 404 / error / offline were outside the ZOMA theme (street tokens)
check("auth layout zoma theme", read("app/(auth)/layout.tsx").includes('data-theme="zoma"'));
check("404 zoma theme + 44px display", read("app/not-found.tsx").includes('data-theme="zoma"') && read("app/not-found.tsx").includes("text-[44px]"));
check("error compact logo/title", read("app/error.tsx").includes('logoClassName="h-20 w-auto sm:h-32"') && read("app/error.tsx").includes("text-2xl font-extrabold sm:mt-6 sm:text-4xl"));
check("offline title 24", read("app/offline/page.tsx").includes("text-2xl font-extrabold") && !read("app/offline/page.tsx").includes("text-3xl"));
const clerk = read("components/clerk-islands.tsx");
check("clerk pastel not dark", clerk.includes('colorPrimary: "#35B26F"') && !clerk.includes("#19191A") && clerk.includes('formFieldInput: { height: "48px" }'));

// No orange street remnants anywhere in app/components
const walk = (d) => readdirSync(new URL("../" + d, import.meta.url)).flatMap((f) => {
  const p = d + "/" + f;
  return statSync(new URL("../" + p, import.meta.url)).isDirectory() ? walk(p) : [p];
});
const allTsx = [...walk("app"), ...walk("components")].filter((p) => p.endsWith(".tsx"));
for (const p of allTsx) {
  const src = read(p);
  check("no orange " + p, !src.includes("#FF4D00") && !src.includes("orange-500"));
  check("no neutral-800/900 chrome " + p, !src.includes("bg-neutral-800") && !src.includes("bg-neutral-900"));
}

// Per-page empty-state / spacing scale
const page = (p) => read(p);
check("shop/category/featured empty py-10", ["app/(routes)/shop/page.tsx", "app/(routes)/shop/[category]/page.tsx", "app/(routes)/featured/page.tsx"].every((p) => page(p).includes("py-10 text-center sm:py-16") && !page(p).includes('className="py-16')));
check("sort chips 44 select 48", page("app/(routes)/shop/_components/sort-items.tsx").includes("min-h-11 border-2 border-ink px-3") && page("app/(routes)/shop/_components/sort-items.tsx").includes("ms-2 h-12 border-2"));
check("cart empty py-8", page("app/(routes)/cart/page.tsx").includes("px-5 py-8 text-center sm:px-6 sm:py-14"));
check("checkout empty py-12 icon 44", page("app/(routes)/checkout/page.tsx").includes("gap-4 py-12") && page("app/(routes)/checkout/page.tsx").includes('ShoppingBag className="h-11 w-11'));
check("confirmation title 24 order 20", page("app/(routes)/checkout/confirmation/page.tsx").includes("text-2xl font-extrabold sm:text-3xl") && page("app/(routes)/checkout/confirmation/page.tsx").includes("text-xl font-extrabold sm:text-2xl"));
check("favorites empty py-8", page("app/(routes)/favorites/page.tsx").includes("px-5 py-8") && !page("app/(routes)/favorites/page.tsx").includes("py-10"));
check("profile/my-orders/track pastel cards", ["app/(routes)/profile/page.tsx", "app/(routes)/my-orders/page.tsx", "app/(routes)/track/page.tsx"].every((p) => page(p).includes("rounded-[1.5rem] border border-[#BFE3D2]")));
check("my-orders no py-16 empty", !page("app/(routes)/my-orders/page.tsx").includes("py-16"));
check("recover pastel cards", page("app/(routes)/recover/[token]/page.tsx").includes("rounded-[1.5rem] border border-[#BFE3D2]") && !page("app/(routes)/recover/[token]/page.tsx").includes("mt-8 border-2 border-ink"));
check("policies body 14 py-6 no gray-900", ["about", "contact", "privacy", "terms", "returns", "shipping"].every((f) => {
  const s = page(`app/(routes)/${f}/page.tsx`);
  return s.includes("px-4 py-6") && !s.includes("text-gray-900") && !s.includes("text-gray-700 leading-8");
}));
check("product below-fold mt-7", page("app/(routes)/product/[productId]/page.tsx").includes("mt-7 space-y-4") && page("components/reviews/product-reviews.tsx").includes("mt-7 lg:mt-16"));
check("reviews heading 20", page("components/reviews/product-reviews.tsx").includes("text-xl font-extrabold lg:text-3xl"));

// Shell: header/drawer/bottom-nav/footer/admin
check("drawer logo 52 rows 44", page("components/mobile-drawer.tsx").includes('logoClassName="h-[52px]') && !page("components/mobile-drawer.tsx").includes("min-h-12") && !page("components/mobile-drawer.tsx").includes("min-h-10"));
check("hamburger 44", page("components/storefront-drawer.tsx").includes("h-11 w-11") && page("app/(admin)/_components/mobile-sidebar.tsx").includes("h-11 w-11"));
check("bottom nav 56 icons20 pastel border", page("components/bottom-nav.tsx").includes("min-h-14") && page("components/bottom-nav.tsx").includes('className="h-5 w-5"') && page("components/bottom-nav.tsx").includes("border-[#BFE3D2]"));
check("footer compact links no giant", page("components/footer.tsx").includes("min-h-10 items-center text-sm") && !page("components/footer.tsx").includes("text-[13vw]"));
check("admin shell teal nav 44", page("app/(admin)/_components/Sidebar.tsx").includes("bg-[#23404D]") && page("app/(admin)/_components/nav-item.tsx").includes("min-h-11 w-full text-sm"));
check("home for-you py-6 title20", page("components/home/for-you-section.tsx").includes("py-6 lg:py-14") && page("components/home/for-you-section.tsx").includes("text-[20px]"));
console.log(`zoma-all-pages-scale: ${passed}/${passed}`);
