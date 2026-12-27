import type { MetadataRoute } from "next";

import {
  absoluteUrl,
  brandCanonicalPath,
  categoryCanonicalPath,
  productCanonicalPath,
} from "@/lib/seo";
import { getSitemapDataServer } from "@/lib/server-data";

// SEO + speed phase: sitemap from the real catalog, with real
// updatedAt as lastModified. ZOMA scale: cached (ISR 1h + the
// sitemap-tag data cache in lib/server-data, invalidated by every
// catalog mutation) so crawler hits never scan the catalog; a new
// product still lands in the sitemap on the next crawl after its
// edit invalidates the tag. All URLs derive from lib/seo's single
// base-URL helper. Private/account routes are deliberately absent
// (and disallowed in robots.ts).
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticPages: MetadataRoute.Sitemap = [
    { url: absoluteUrl("/"), changeFrequency: "daily", priority: 1 },
    { url: absoluteUrl("/shop"), changeFrequency: "daily", priority: 0.9 },
    {
      url: absoluteUrl("/featured"),
      changeFrequency: "daily",
      priority: 0.8,
    },
    { url: absoluteUrl("/about"), changeFrequency: "monthly", priority: 0.5 },
    {
      url: absoluteUrl("/contact"),
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: absoluteUrl("/shipping"),
      changeFrequency: "monthly",
      priority: 0.4,
    },
    {
      url: absoluteUrl("/returns"),
      changeFrequency: "monthly",
      priority: 0.4,
    },
    {
      url: absoluteUrl("/privacy"),
      changeFrequency: "monthly",
      priority: 0.3,
    },
    {
      url: absoluteUrl("/terms"),
      changeFrequency: "monthly",
      priority: 0.3,
    },
  ];

  try {
    const { products, categories, brands } = await getSitemapDataServer();
    return [
      ...staticPages,
      ...categories.map((category) => ({
        url: absoluteUrl(categoryCanonicalPath(category.category)),
        lastModified: category.updatedAt,
        changeFrequency: "weekly" as const,
        priority: 0.7,
      })),
      ...brands.map((brand) => ({
        url: absoluteUrl(brandCanonicalPath(brand.slug)),
        lastModified: brand.updatedAt,
        changeFrequency: "weekly" as const,
        priority: 0.7,
      })),
      ...products.map((product) => ({
        url: absoluteUrl(productCanonicalPath(product.id)),
        lastModified: product.updatedAt,
        changeFrequency: "weekly" as const,
        priority: 0.8,
      })),
    ];
  } catch {
    // Database unreachable: still serve the static storefront map
    // instead of a 500 — crawlers retry and get the full map later.
    return staticPages;
  }
}
