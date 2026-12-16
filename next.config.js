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
    deviceSizes: [360, 640, 828, 1080, 1280, 1920],
    imageSizes: [64, 96, 128, 256, 384],
    formats: ["image/webp"],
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
};

module.exports = nextConfig;
