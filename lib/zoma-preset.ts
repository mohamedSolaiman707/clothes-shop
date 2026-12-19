// ZOMA live store identity (Tanta baby/kids brand). Pure
// constants/helpers (no DB/React) so unit tests can load this file
// directly. The store is operational: browsing, cart, checkout and
// COD orders all run for real. The wordmark/mascot are recreated as
// original styled text + SVG in components/zoma-brand.tsx.
// Branch facts come from their public Facebook page research.

export const ZOMA_NAME = "ZOMA";
export const ZOMA_SLOGAN = "New Baby..New Life";
export const ZOMA_TITLE = "ZOMA | New Baby..New Life";
export const ZOMA_HERO_HEADLINE = "كل احتياجاتك انتي والبيبي في مكان واحد";
export const ZOMA_HERO_SUB =
  "من حديثي الولادة لحد 3 سنين — لبس ومستلزمات وعربيات وكراسي وهدايا، والأسعار واضحة على كل قطعة من غير ما تسألي في الرسايل.";
export const ZOMA_ADDRESS =
  "طنطا، شارع الأشرف، مول إعمار الدلتا، الدور التاني فوق فتح الله";
export const ZOMA_PHONE_DISPLAY = "01014724372";
export const ZOMA_WHATSAPP_NUMBER = "201014724372";
export const ZOMA_HOURS = "يوميًا 9 صباحًا–11 مساءً";

/** Age chips emphasised in the ZOMA hero: newborn up to 3 years. */
export const ZOMA_AGE_CHIPS: { id: string; label: string }[] = [
  { id: "newborn", label: "حديثي ولادة" },
  { id: "3-6m", label: "3-6 شهور" },
  { id: "6-12m", label: "6-12 شهر" },
  { id: "1-2y", label: "سنة-سنتين" },
  { id: "2-4y", label: "2-3 سنين" },
];

export interface ZomaCategoryEntry {
  label: string;
  href: string;
  hint: string;
}

/**
 * Homepage category entries mirroring what the branch actually sells.
 * Each link degrades gracefully: age/gender facets when the data has
 * them, otherwise dialect search over product names/categories — an
 * empty result shows the honest empty state, never a broken page.
 */
export const ZOMA_CATEGORY_ENTRIES: ZomaCategoryEntry[] = [
  { label: "حديثي ولادة", href: "/shop?age=newborn", hint: "أساسيات أول شهور" },
  { label: "بناتي", href: "/shop?gender=girls", hint: "لحد 3 سنين" },
  { label: "ولادي", href: "/shop?gender=boys", hint: "لحد 3 سنين" },
  {
    label: "عربيات وكراسي",
    href: `/shop?q=${encodeURIComponent("عربية")}`,
    hint: "عربيات أطفال وكراسي أكل وعربية",
  },
  {
    label: "مستلزمات رضاعة وعناية",
    href: `/shop?q=${encodeURIComponent("مستلزمات")}`,
    hint: "ببرونات وعناية بالبيبي",
  },
  {
    label: "شنط وبطاطين",
    href: `/shop?q=${encodeURIComponent("شنطة")}`,
    hint: "شنط بيبي وبطاطين وملايات",
  },
  { label: "هدايا", href: "/shop?age=newborn", hint: "تغليف هدية وكارت إهداء" },
];

export function isZomaTheme(theme: unknown): boolean {
  // ZOMA-only: absent/garbage/legacy "street" all resolve to ZOMA;
  // only the explicit kids fallback is not ZOMA.
  return theme !== "kids";
}
