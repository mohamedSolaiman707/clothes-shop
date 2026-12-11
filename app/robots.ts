import type { MetadataRoute } from "next";

import { absoluteUrl } from "@/lib/seo";

// SEO + speed phase: crawl rules. The storefront is indexable;
// admin, API and every private/account surface (cart, checkout,
// profile, orders, favorites, tracking, auth) are disallowed —
// matching the noindex metadata those pages also carry. The
// sitemap line derives from the single base-URL helper, so it
// follows the custom domain automatically on launch day.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin",
        "/api",
        "/cart",
        "/checkout",
        "/profile",
        "/my-orders",
        "/favorites",
        "/track",
        "/sign-in",
        "/sign-up",
      ],
    },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
