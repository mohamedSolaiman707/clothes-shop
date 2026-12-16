import type { MetadataRoute } from "next";

import {
  absoluteUrl,
  categoryCanonicalPath,
  productCanonicalPath,
} from "@/lib/seo";
import { getSitemapDataServer } from "@/lib/server-data";

// SEO + speed phase: dynamic sitemap from the real catalog.
// Always fresh (force-dynamic): a product added in the admin is in
// the sitemap on the next crawl, with its real updatedAt as
// lastModified. All URLs derive from lib/seo's single base-URL
// helper, so domain launch day is one env change. Private/account
// routes are deliberately absent (and disallowed in robots.ts).
export const dynamic = "force-dynamic";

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
    const { products, categories } = await getSitemapDataServer();
    return [
      ...staticPages,
      ...categories.map((category) => ({
        url: absoluteUrl(categoryCanonicalPath(category.category)),
        lastModified: category.updatedAt,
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
