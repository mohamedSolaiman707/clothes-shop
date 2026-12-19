import { ZOMA_HERO_HEADLINE } from "@/lib/zoma-preset";

export interface HeroSlide {
  id: string;
  imageURL: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  ctaHref: string;
  sortOrder: number;
  enabled: boolean;
  showInHero: boolean;
}

// Seed/fallback: the exact current ZOMA hero, so the storefront is
// unchanged until the admin enables their first slide.
export const DEFAULT_HERO_SLIDE: HeroSlide = {
  id: "default-zoma-hero",
  imageURL: "/images/hero/mother-baby.jpg",
  title: ZOMA_HERO_HEADLINE,
  subtitle: "لبس ومستلزمات وعربيات وهدايا، والأسعار واضحة على كل قطعة.",
  ctaLabel: "تسوقي الآن",
  ctaHref: "/shop",
  sortOrder: 0,
  enabled: true,
  showInHero: true,
};

export function cleanHeroHref(raw: unknown): string {
  const href = typeof raw === "string" ? raw.trim() : "";
  if (!href) return "/shop";
  if (href.startsWith("/") && !href.startsWith("//")) return href.slice(0, 300);
  try {
    const url = new URL(href);
    if (url.protocol === "https:") return url.toString().slice(0, 300);
  } catch {}
  return "/shop";
}

export function normalizeHeroSlides(rows: any[] | null | undefined): HeroSlide[] {
  const slides = (rows ?? [])
    .filter((r) => r && r.showInHero === true && r.enabled !== false && typeof r.imageURL === "string" && r.imageURL.trim())
    .map((r, i) => ({
      id: String(r.id ?? `slide-${i}`),
      imageURL: String(r.imageURL).trim(),
      title: String(r.billboard ?? r.title ?? ZOMA_HERO_HEADLINE).trim().slice(0, 120) || ZOMA_HERO_HEADLINE,
      subtitle: String(r.subtitle ?? DEFAULT_HERO_SLIDE.subtitle).trim().slice(0, 220),
      ctaLabel: String(r.ctaLabel ?? "تسوقي الآن").trim().slice(0, 40) || "تسوقي الآن",
      ctaHref: cleanHeroHref(r.ctaHref),
      sortOrder: Number.isFinite(Number(r.sortOrder)) ? Number(r.sortOrder) : i,
      enabled: r.enabled !== false,
      showInHero: r.showInHero !== false,
    }))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id))
    .slice(0, 8);
  return slides.length ? slides : [DEFAULT_HERO_SLIDE];
}

export function parseHeroSlideInput(raw: unknown) {
  const data: any = typeof raw === "string" ? (() => { try { return JSON.parse(raw); } catch { return raw; } })() : raw;
  const obj = typeof data === "string" ? { billboard: data } : (data ?? {});
  const title = String(obj.billboard ?? obj.title ?? "").trim().slice(0, 120);
  return {
    billboard: title,
    subtitle: String(obj.subtitle ?? "").trim().slice(0, 220) || null,
    ctaLabel: String(obj.ctaLabel ?? "تسوقي الآن").trim().slice(0, 40) || "تسوقي الآن",
    ctaHref: cleanHeroHref(obj.ctaHref),
    sortOrder: Math.max(0, Math.min(999, Math.floor(Number(obj.sortOrder)) || 0)),
    enabled: obj.enabled !== false,
    showInHero: obj.showInHero === true,
    existingImageURL: typeof obj.existingImageURL === "string" ? obj.existingImageURL.trim() : "",
  };
}
