// SEO + speed phase: renders one JSON-LD structured-data block.
// The payload is built server-side from real store data only
// (lib/seo.ts) — no ratings or reviews are ever fabricated.
// `<` is escaped so product copy can never break out of the script.
const JsonLd = ({ data }: { data: Record<string, unknown> }) => (
  <script
    type="application/ld+json"
    dangerouslySetInnerHTML={{
      __html: JSON.stringify(data).replace(/</g, "\\u003c"),
    }}
  />
);

export default JsonLd;
