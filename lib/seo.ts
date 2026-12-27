import type { Metadata } from "next";

import {
  CONTACT_EMAIL,
  CONTACT_PHONE_DISPLAY,
  STORE_DESCRIPTION,
  STORE_NAME,
  STORE_NAME_LATIN,
  WHATSAPP_NUMBER,
} from "@/lib/brand";
import { formatPrice } from "@/lib/format";
import { resolveImageUrl } from "@/lib/images";
import { effectivePrice } from "@/lib/variants";
import type { Product } from "@/types";

// SEO + speed phase: ONE place decides the store's public origin.
// There is no custom domain yet, so today this resolves to the
// Vercel URL from the existing env. On domain launch day Mo changes
// ONE value — FRONTEND_STORE_URL in Vercel (and .env) — and every
// canonical URL, OpenGraph URL, sitemap entry, robots sitemap line
// and JSON-LD url follows automatically. Nothing else in the code
// hardcodes the store origin.
/** Versioned social preview: new filename busts WhatsApp/Facebook caches of the old orange Z. */
export const OG_IMAGE_PATH = "/og-zoma-v2.png?v=2";
export const BRAND_LOGO_PATH = "/logo.png?v=2";

export const PRODUCTION_SITE_URL = "https://zoma-eg.vercel.app";
const LEGACY_SITE_HOSTS = new Set([
  "zayy-eg.vercel.app",
  "clothes-shop-eg.vercel.app",
]);

export function getSiteUrl(): string {
  const raw =
    process.env.FRONTEND_STORE_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    (process.env.NODE_ENV === "production"
      ? PRODUCTION_SITE_URL
      : "http://localhost:3000");
  const trimmed = raw.trim().replace(/\/+$/, "");
  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : trimmed.startsWith("localhost")
      ? `http://${trimmed}`
      : `https://${trimmed}`;
  try {
    const url = new URL(withProtocol);
    // Domain migration guard: a stale Vercel env value must never
    // leak the old origin into canonical/OG/sitemap/robots or
    // recovery/tracking links after the move to zoma-eg.
    if (LEGACY_SITE_HOSTS.has(url.hostname.toLowerCase())) {
      return PRODUCTION_SITE_URL;
    }
    return url.origin;
  } catch {
    return process.env.NODE_ENV === "production"
      ? PRODUCTION_SITE_URL
      : "http://localhost:3000";
  }
}

/** Append the brand once — homepage title already carries ZOMA. */
export function brandedTitle(title: string): string {
  const clean = title.trim();
  if (/^ZOMA\b/i.test(clean) || /\|\s*ZOMA\s*$/i.test(clean)) return clean;
  return `${clean} | ZOMA`;
}

/** Absolute URL for a storefront path ("/shop", "/product/<id>"). */
export function absoluteUrl(path: string): string {
  return `${getSiteUrl()}${path.startsWith("/") ? path : `/${path}`}`;
}

/** Category names are stored lowercase; display capitalises the first letter. */
export function categoryLabel(name?: string | null): string {
  if (!name) return "";
  return name[0].toUpperCase() + name.slice(1);
}

export function truncateText(text: string, maxLength = 160): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLength) return clean;
  return `${clean.slice(0, maxLength - 1).trimEnd()}…`;
}

type BuildMetadataInput = {
  /** Plain page title — the root template appends «| ZOMA». */
  title: string;
  description: string;
  /** Canonical path, e.g. "/shop". */
  path: string;
  /** Absolute or S3-relative image URL; defaults to the store logo. */
  image?: string | null;
  type?: "website" | "article";
};

/**
 * Shared storefront metadata: canonical + OpenGraph + Twitter card,
 * all derived from the single base-URL helper above. WhatsApp and
 * Facebook read the OpenGraph tags, so a shared product link shows
 * its photo, name and price-aware description instead of a bare URL.
 */
export function buildMetadata({
  title,
  description,
  path,
  image,
  type = "website",
}: BuildMetadataInput): Metadata {
  const url = absoluteUrl(path);
  const imageUrl = resolveImageUrl(image) ?? absoluteUrl(OG_IMAGE_PATH);
  const cleanDescription = truncateText(description);
  return {
    title,
    description: cleanDescription,
    alternates: { canonical: url },
    openGraph: {
      title: brandedTitle(title),
      description: cleanDescription,
      url,
      siteName: "ZOMA",
      locale: "ar_EG",
      type,
      images: [{ url: imageUrl, width: 1200, height: 630, alt: title }],
    },
    twitter: {
      card: "summary_large_image",
      title: brandedTitle(title),
      description: cleanDescription,
      images: [imageUrl],
    },
    robots: { index: true, follow: true },
  };
}

/**
 * ZOMA scale/SEO: filtered listing URLs (?q, ?age, ?gender, ?sort,
 * ?price, ?size, ?rating, ?page=2…) are infinite combinations of the
 * same catalog — they must not compete with the clean listing in the
 * index. The canonical stays the unfiltered path and filtered views
 * are noindex,follow (links still crawl through to products).
 */
export const LISTING_FILTER_KEYS = [
  "q",
  "sort",
  "age",
  "gender",
  "rating",
  "price",
  "size",
  "brand",
  "page",
] as const;

export function hasListingFilters(
  searchParams: Record<string, string | string[] | undefined> | undefined
): boolean {
  if (!searchParams) return false;
  return LISTING_FILTER_KEYS.some((key) => {
    const value = searchParams[key];
    if (typeof value !== "string" || !value.trim()) return false;
    if (key === "page") return Number(value) > 1;
    return true;
  });
}

/** Apply the filtered-listing rule to built metadata. */
export function withListingFilterRobots(
  metadata: Metadata,
  searchParams: Record<string, string | string[] | undefined> | undefined
): Metadata {
  if (!hasListingFilters(searchParams)) return metadata;
  return { ...metadata, robots: { index: false, follow: true } };
}

/** Private/account pages: real title for the tab, never indexed. */
export function noIndexMetadata(title: string): Metadata {
  return {
    title,
    robots: { index: false, follow: false },
  };
}

/** The price a shopper actually pays at product level (discount aware). */
export function productSellingPrice(
  product: Pick<Product, "price" | "finalPrice">
): number {
  return effectivePrice(product, null);
}

/**
 * Price-aware Arabic meta description built from the product's real
 * description — never invented claims, ratings or sales numbers.
 */
export function productMetaDescription(product: Product): string {
  const price = formatPrice(productSellingPrice(product));
  const base = truncateText(product.description || "", 110);
  const category = categoryLabel(product.category);
  const lead = category
    ? `${product.title} — ${category} من ${STORE_NAME} بسعر ${price}.`
    : `${product.title} من ${STORE_NAME} بسعر ${price}.`;
  return truncateText(
    base ? `${lead} ${base}` : `${lead} شحن داخل مصر ودفع عند الاستلام.`
  );
}

export function productCanonicalPath(productId: string): string {
  return `/product/${productId}`;
}

export function categoryCanonicalPath(category: string): string {
  return `/shop/${encodeURIComponent(category)}`;
}

/** Brands phase: /brands/[slug] — slug is stored and rename-stable. */
export function brandCanonicalPath(slug: string): string {
  return `/brands/${encodeURIComponent(slug)}`;
}

/** True when the product can actually be bought right now. */
export function productInStock(product: Product): boolean {
  const variants = product.variants ?? [];
  // Legacy products carry no variant stock figure and are sold as
  // before — the storefront offers them, so structured data agrees.
  if (variants.length === 0) return true;
  return variants.some((variant) => (variant.stock ?? 0) > 0);
}

/**
 * Product JSON-LD (schema.org). Price is the real selling price
 * (discount / variant overrides included via effectivePrice);
 * a price range becomes an AggregateOffer instead of a misleading
 * single price. aggregateRating is included ONLY when the caller
 * passes a summary computed from real approved reviews (count >= 1)
 * — ratings are never fabricated (reviews phase).
 */
export function productJsonLd(
  product: Product,
  ratingSummary?: { average: number; count: number } | null
): Record<string, unknown> {
  const url = absoluteUrl(productCanonicalPath(product.id));
  const images = (product.imageURLs ?? [])
    .map((raw) => resolveImageUrl(raw))
    .filter((src): src is string => Boolean(src));
  const availability = productInStock(product)
    ? "https://schema.org/InStock"
    : "https://schema.org/OutOfStock";

  const variantPrices = (product.variants ?? []).map((variant) =>
    effectivePrice(product, variant)
  );
  const prices =
    variantPrices.length > 0
      ? variantPrices
      : [productSellingPrice(product)];
  const lowPrice = Math.min(...prices);
  const highPrice = Math.max(...prices);

  const offers =
    lowPrice === highPrice
      ? {
          "@type": "Offer",
          url,
          priceCurrency: "EGP",
          price: lowPrice,
          availability,
          itemCondition: "https://schema.org/NewCondition",
        }
      : {
          "@type": "AggregateOffer",
          url,
          priceCurrency: "EGP",
          lowPrice,
          highPrice,
          offerCount: prices.length,
          availability,
          itemCondition: "https://schema.org/NewCondition",
        };

  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.title,
    description: truncateText(product.description || product.title, 500),
    ...(images.length > 0 ? { image: images } : {}),
    ...(product.category ? { category: categoryLabel(product.category) } : {}),
    brand: { "@type": "Brand", name: STORE_NAME_LATIN },
    offers,
    ...(ratingSummary && ratingSummary.count >= 1
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: ratingSummary.average,
            reviewCount: ratingSummary.count,
            bestRating: 5,
            worstRating: 1,
          },
        }
      : {}),
  };
}

/**
 * FAQPage JSON-LD from real answered Q&As only. Returns null when
 * there are none — an empty FAQ block is never emitted.
 */
export function faqJsonLd(
  questions: Array<{ question: string; answer: string }>
): Record<string, unknown> | null {
  const clean = questions.filter(
    (q) => q.question?.trim() && q.answer?.trim()
  );
  if (clean.length === 0) return null;
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: clean.map((q) => ({
      "@type": "Question",
      name: q.question,
      acceptedAnswer: { "@type": "Answer", text: q.answer },
    })),
  };
}

export function breadcrumbJsonLd(
  items: { name: string; path: string }[]
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

/** Organization JSON-LD with the store's real contact details. */
export function organizationJsonLd(): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "ZOMA",
    alternateName: "ZOMA — New Baby..New Life",
    url: getSiteUrl(),
    logo: absoluteUrl(BRAND_LOGO_PATH),
    description: STORE_DESCRIPTION,
    // No confirmed ZOMA email: omit instead of publishing a wrong one.
    ...(CONTACT_EMAIL ? { email: CONTACT_EMAIL } : {}),
    address: {
      "@type": "PostalAddress",
      streetAddress: "شارع الأشرف، مول إعمار الدلتا، الدور التاني فوق فتح الله",
      addressLocality: "طنطا",
      addressCountry: "EG",
    },
    openingHoursSpecification: {
      "@type": "OpeningHoursSpecification",
      dayOfWeek: [
        "Monday", "Tuesday", "Wednesday", "Thursday",
        "Friday", "Saturday", "Sunday",
      ],
      opens: "09:00",
      closes: "23:00",
    },
    contactPoint: {
      "@type": "ContactPoint",
      telephone: `+${WHATSAPP_NUMBER}`,
      contactType: "customer service",
      areaServed: "EG",
      availableLanguage: ["ar"],
    },
    // Display number kept for humans reading the markup; the
    // machine-readable telephone above is the international form.
    identifier: CONTACT_PHONE_DISPLAY,
  };
}

export function websiteJsonLd(): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "ZOMA",
    url: getSiteUrl(),
    inLanguage: "ar-EG",
    publisher: { "@type": "Organization", name: "ZOMA" },
  };
}
