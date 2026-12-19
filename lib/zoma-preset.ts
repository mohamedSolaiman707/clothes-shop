// ZOMA brand-preset phase: a switchable *demo* identity for presenting
// the store to the ZOMA baby/kids brand (Tanta). Pure constants/helpers
// (no DB/React) so unit tests can load this file directly.
//
// Honesty contract: this is a proposed-concept demo, never ZOMA's real
// store. The demo banner is always visible in this mode and checkout is
// blocked both in the UI and on the server (checkoutDemoBlock below) so
// no real order can ever be placed under their name before an agreement.
// The wordmark/mascot are recreated as original styled text + SVG in
// components/zoma-brand.tsx — no ZOMA logo asset is copied/downloaded.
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

export const ZOMA_DEMO_BANNER = "تصور مقترح لمتجر ZOMA — نسخة عرض";
export const ZOMA_DEMO_ORDER_MESSAGE =
  "دي نسخة عرض لتصور متجر ZOMA، والطلبات متوقفة فيها — للطلب الحقيقي تواصلي مع الفرع على واتساب 01014724372.";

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

/**
 * Server checkout guard: in the ZOMA demo every order is rejected
 * with the Arabic demo message — orders stay blocked until an
 * agreement. Absent/garbage/legacy "street" resolve to ZOMA and are
 * blocked too; only the explicit kids fallback lets orders flow.
 * Pure so the guard is unit-tested directly.
 */
export function checkoutDemoBlock(theme: unknown): string | null {
  return theme === "kids" ? null : ZOMA_DEMO_ORDER_MESSAGE;
}
