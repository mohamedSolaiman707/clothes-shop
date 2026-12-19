/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    // Catalog-fix phase (Vercel image quota at 75% of 5,000 monthly
    // transformations on Hobby): every distinct width/quality/format
    // combination is a separately billed transformation, so keep the
    // variant space small and cache variants for a month.
    // - deviceSizes/imageSizes trimmed from the Next defaults
    //   (8 + 8 widths) to the widths this storefront actually renders
    //   (cards ~50vw mobile, gallery 50vw/100vw, hero 100vw, thumbs
    //   32-100px). Fewer widths = fewer generated variants per photo.
    // - formats: webp only. The default already serves webp; adding
    //   avif would double every variant (one per format).
    // - minimumCacheTTL 30 days: a generated variant is reused from
    //   cache instead of being re-transformed (product photos are
    //   immutable uploads; a replaced photo gets a new URL).
    // Deliberately NOT `unoptimized: true` — that would ship the
    // original full-size uploads to phones and hurt mobile weight.
    // ZOMA scale: variant space trimmed further (500+ products x
    // photos x widths is what eats the free transformation quota).
    // Cards render ~50vw mobile / 25vw desktop, gallery 100vw/50vw,
    // hero 100vw — 1600 covers desktop hero/lightbox; thumbs are
    // 44-100px. Qualities locked to the two values actually used
    // (70 hero/editorial, 75 default) so no stray quality prop can
    // mint a whole new variant set. Pregeneration strategy within
    // free limits: variants are generated once on first view and
    // then served from the 30-day cache; admin uploads are already
    // compressed client-side (max 1600px), so originals stay lean
    // and no paid image CDN is needed.
    deviceSizes: [360, 640, 828, 1080, 1600],
    imageSizes: [64, 128, 256, 384],
    formats: ["image/webp"],
    qualities: [70, 75],
    minimumCacheTTL: 2592000,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "mo-clothes-shop-images.s3.eu-north-1.amazonaws.com",
      },
      {
        protocol: "https",
        hostname: "img.clerk.com",
      },
    ],
  },
  async headers() {
    return [
      {
        // Static brand/category/hero assets: immutable filenames in
        // practice (replaced rarely, and a changed file ships with a
        // deploy) — cache hard at the CDN/browser.
        source: "/images/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        source: "/logo.png",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=604800, stale-while-revalidate=86400",
          },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
