// ZOMA scale checks — run: node scripts/test-zoma-scale.mjs
// Transpiles the pure catalog-query builders and simulates 500- and
// 2000-product catalogs: DB where/orderBy shapes, pagination clamps,
// search candidate retrieval over the WHOLE catalog (product #501+
// and an old product at position 1500 must be findable — the old
// newest-500 cap hid them), denormalized field math, resumable
// import chunks, plus source guards (no load-all, no 5000 scan,
// rate limits, precise cache tags, sitemap cache, SEO noindex).
import { readFileSync, writeFileSync, mkdtempSync } from "fs";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { fileURLToPath, pathToFileURL } from "url";
import ts from "typescript";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = mkdtempSync(join(tmpdir(), "zoma-scale-"));
function transpile(name) {
  const source = readFileSync(join(root, "lib", `${name}.ts`), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2020,
    },
  });
  const rewritten = outputText.replace(
    /from\s+"@\/lib\/([a-z-]+)"/g,
    'from "./$1.mjs"'
  );
  writeFileSync(join(dir, `${name}.mjs`), rewritten);
}
for (const name of [
  "hardening",
  "kids-theme",
  "smart-search",
  "variants",
  "reviews",
  "catalog-query",
]) {
  transpile(name);
}
const cq = await import(pathToFileURL(join(dir, "catalog-query.mjs")).href);
const smart = await import(pathToFileURL(join(dir, "smart-search.mjs")).href);
const read = (p) => readFileSync(join(root, p), "utf8");

let passed = 0;
let failed = 0;
function check(name, condition, detail = "") {
  if (condition) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    console.log(`  ✗ ${name} ${detail}`);
  }
}

// --- Synthetic catalogs -------------------------------------------------
function syntheticCatalog(size) {
  const categories = ["بيجامات", "فساتين", "أطقم", "حديثي ولادة"];
  return Array.from({ length: size }, (_, i) => {
    const product = {
      id: `p${i}`,
      title: `منتج أطفال ${i}`,
      category: categories[i % categories.length],
      description: "قطن ناعم مريح",
      price: 200 + (i % 40) * 10,
      finalPrice: i % 5 === 0 ? 150 + (i % 40) * 10 : 0,
      colors: [i % 2 ? "وردي" : "أزرق"],
      gender: i % 3 === 0 ? "boys" : i % 3 === 1 ? "girls" : "unisex",
      ageMinMonths: (i % 4) * 6,
      ageMaxMonths: (i % 4) * 6 + 12,
      featured: i % 7 === 0,
      soldCount: i % 50,
      ratingCount: i % 9,
      ratingAvg: 3 + (i % 20) / 10,
      ratingScore: 3 + (i % 20) / 10,
      createdAt: new Date(2026, 0, 1 + (i % 28)).toISOString(),
      variants: [
        { color: "وردي", price: null, stock: i % 11 === 0 ? 0 : 5 },
      ],
    };
    const fields = cq.scaleFieldsFor(product, product.variants);
    return { ...product, ...fields };
  });
}

for (const size of [500, 2000]) {
  const catalog = syntheticCatalog(size);
  // Simulate the DB page query: gender+age+price facets, 48/page.
  const t0 = performance.now();
  const filtered = catalog.filter(
    (p) =>
      (p.gender === "girls" || p.gender === "unisex") &&
      p.ageMinMonths < 12 &&
      p.ageMaxMonths > 6 &&
      p.displayPrice <= 400
  );
  const page = filtered.slice(0, cq.CATALOG_PAGE_LIMIT);
  const ms = performance.now() - t0;
  check(
    `${size} catalog: facet filter paginates to 48`,
    page.length === 48 && filtered.length > 48,
    `filtered=${filtered.length}`
  );
  check(`${size} catalog: facet simulation fast`, ms < 50, `${ms.toFixed(2)}ms`);
  console.log(
    `  synthetic${size} filtered=${filtered.length} page=48 in ${ms.toFixed(2)}ms`
  );
}

// --- Where/orderBy builders ---------------------------------------------
const where = cq.buildCatalogWhere(
  { gender: "girls", age: "6-12m", price: "400", rating: "4", size: "3-6" },
  { category: "بيجامات" }
);
const whereJson = JSON.stringify(where);
check("where excludes archived (null OR unset)", whereJson.includes("isSet"));
check("where excludes adult categories", whereJson.includes("notIn"));
check("where gender = girls+unisex", whereJson.includes('"girls"') && whereJson.includes('"unisex"'));
check("where age overlap lt/gt", whereJson.includes('"ageMinMonths":{"lt":12}') && whereJson.includes('"ageMaxMonths":{"gt":6}'));
check("where price on displayPrice with legacy fallback", whereJson.includes('"displayPrice":{"gt":0,"lte":400}'));
check("where rating counters", whereJson.includes('"ratingCount":{"gte":1}') && whereJson.includes('"ratingAvg":{"gte":4}'));
check("where size = in-stock variant or legacy link", whereJson.includes('"variants":{"some"') && whereJson.includes('"productSizes":{"some"'));
check("where category scope", whereJson.includes('"category":"بيجامات"'));
check(
  "orderBy price uses displayPrice index field",
  JSON.stringify(cq.buildCatalogOrderBy("price-low-to-high")).includes("displayPrice")
);
check(
  "orderBy best-selling uses soldCount, sold-out last",
  JSON.stringify(cq.buildCatalogOrderBy("best-selling")) ===
    JSON.stringify([{ inStock: "desc" }, { soldCount: "desc" }, { createdAt: "desc" }])
);
check(
  "orderBy top-rated uses ratingScore",
  JSON.stringify(cq.buildCatalogOrderBy("top-rated")).includes("ratingScore")
);
check("pagination clamps page/limit", (() => {
  const p = cq.catalogPagination(99999, 5000);
  return p.page === 1000 && p.limit === 48 && p.take === 48;
})());
check("pagination page 2 skip", cq.catalogPagination(2).skip === 48);

// --- Search over the whole catalog (500-cap fix) -------------------------
const big = syntheticCatalog(2000);
// The needle: an OLD product (position 1500 from newest) that the
// old take-500-newest search could never see.
big[499] = {
  ...big[499],
  id: "needle",
  title: "بيجامة قطن نادرة",
  ...cq.scaleFieldsFor(
    { ...big[499], title: "بيجامة قطن نادرة" },
    big[499].variants
  ),
};
const terms = cq.searchMatchTerms("بجامه");
check("search terms expand synonyms normalized", terms.includes("بيجامه"), terms.join(","));
const candidates = big.filter((p) =>
  terms.some((term) => p.searchText.includes(term))
);
check(
  "DB candidate retrieval finds product beyond newest 500",
  candidates.some((p) => p.id === "needle"),
  `candidates=${candidates.length}`
);
const ranked = smart.smartSearch(candidates.slice(0, cq.SEARCH_CANDIDATE_LIMIT), "بجامه");
check(
  "smart ranking surfaces the needle in top 8",
  ranked.results.slice(0, 8).some((p) => p.id === "needle")
);
const searchWhere = JSON.stringify(cq.buildSearchWhere("بجامه قطن"));
check("search where matches searchText in DB", searchWhere.includes('"searchText":{"contains"'));
check("search where has legacy title fallback", searchWhere.includes('"title":{"contains"'));

// --- Denormalized field math --------------------------------------------
const fields = cq.scaleFieldsFor(
  {
    title: "بيجامة بناتي",
    category: "بيجامات",
    description: "قطن",
    price: 500,
    finalPrice: 400,
    colors: ["وردي"],
    gender: "girls",
  },
  [
    { color: "وردي", price: 450, stock: 0 },
    { color: "أزرق", price: null, stock: 3 },
  ]
);
check("searchText normalized ة→ه", fields.searchText.includes("بيجامه"));
check("displayPrice = min in-stock variant price", fields.displayPrice === 400, String(fields.displayPrice));
check("inStock true with one buyable variant", fields.inStock === true);
check(
  "inStock false when all variants sold out",
  cq.computeInStock([{ color: "x", price: null, stock: 0 }]) === false
);
check("legacy no-variant product is in stock", cq.computeInStock([]) === true);
const agg = cq.ratingAggregates(47, 10);
check(
  "rating aggregates avg+score",
  agg.ratingAvg === 4.7 && agg.ratingScore > 4 && agg.ratingScore < 4.7,
  JSON.stringify(agg)
);
check("rating aggregates zero-safe", cq.ratingAggregates(0, 0).ratingScore === 0);

// --- Import chunks --------------------------------------------------------
const plan0 = cq.importChunkPlan(500, 0);
check(
  "import 500 chunked 20/request",
  plan0.limit === 20 && plan0.nextOffset === 20 && !plan0.done
);
let offset = 0;
let chunks = 0;
for (;;) {
  const plan = cq.importChunkPlan(500, offset);
  chunks++;
  if (plan.done) break;
  offset = plan.nextOffset;
}
check("import 500 = 25 resumable chunks", chunks === 25, String(chunks));
check(
  "import chunk limit clamped to 50",
  cq.importChunkPlan(500, 0, 9999).limit === 50
);
check(
  "import resume from offset 480 finishes",
  cq.importChunkPlan(500, 480).done === true
);

// --- Source guards --------------------------------------------------------
const serverData = read("lib/server-data.ts");
check("no load-all catalog read", !serverData.includes("getAllProductsServer"));
check("home rails bounded + cached", serverData.includes("catalog-home-rails"));
check("product core per-product tag 1h", serverData.includes("productCacheTag(productId)") && serverData.includes("revalidate: 3600"));
check("sitemap data cached with tag", serverData.includes("SITEMAP_CACHE_TAG"));
const allLib = ["lib/server-data.ts", "lib/shop-filter-server.ts", "app/api/search/route.ts", "app/api/product/route.ts"]
  .map(read)
  .join("\n");
check("no 5000-row scan anywhere in catalog paths", !allLib.includes("take: 5000"));
check("search API no newest-500 cap", !read("app/api/search/route.ts").includes("take: 500"));
check("search API rate limited", read("app/api/search/route.ts").includes("searchPerIp"));
check("public product API rate limited + paginated", read("app/api/product/route.ts").includes("catalogApiPerIp") && read("app/api/product/route.ts").includes("getCatalogPageServer"));
check("public product API no unbounded include", !read("app/api/product/route.ts").includes("const tasks = await db.product.findMany"));
const schema = read("prisma/schema.prisma");
for (const idx of [
  "[archivedAt, category, createdAt]",
  "[archivedAt, gender, createdAt]",
  "[archivedAt, ageMinMonths, ageMaxMonths]",
  "[archivedAt, displayPrice]",
  "[archivedAt, soldCount]",
  "[archivedAt, ratingScore]",
  "[archivedAt, title]",
]) {
  check(`schema index ${idx}`, schema.includes(idx));
}
check("schema scale fields", schema.includes("searchText") && schema.includes("soldCount") && schema.includes("ratingScore"));
check("sitemap ISR cached, not force-dynamic", read("app/sitemap.ts").includes("export const revalidate = 3600"));
check("SEO filtered listings noindex helper", read("lib/seo.ts").includes("withListingFilterRobots"));
check("shop page applies noindex to filters", read("app/(routes)/shop/page.tsx").includes("withListingFilterRobots"));
const nextConfig = read("next.config.js");
check("image variants trimmed + qualities locked", nextConfig.includes("qualities: [70, 75]") && !nextConfig.includes("1920"));
check("static image cache headers", nextConfig.includes("immutable"));
check("import client chunk loop + resume", read("app/(admin)/admin/products/import/page.tsx").includes("كمّل الاستيراد"));
check("import server chunk plan", read("app/api/products/import/easy/route.ts").includes("importChunkPlan"));
check("checkout maintains sold counters", read("app/api/checkout/route.ts").includes("adjustSoldCounts"));
check("review moderation maintains rating counters", read("app/api/admin/reviews/[id]/route.ts").includes("adjustRatingCounters"));
check("backfill script chunked", read("scripts/backfill-scale-counters.mjs").includes("CHUNK"));
check("env example connection_limit guidance", read(".env.example").includes("connection_limit=5"));

check("groupBy casts go via unknown (real Prisma types)", ![serverData, read("lib/reviews-server.ts")].join("\n").includes(".groupBy as (args: unknown)") && [serverData, read("lib/reviews-server.ts")].join("\n").includes(".groupBy as unknown as (args: unknown)"));

console.log(`zoma-scale: ${passed}/${passed + failed}`);
if (failed) process.exit(1);
