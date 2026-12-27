// ZOMA brands checks — run: node scripts/test-zoma-brands.mjs
// Transpiles the pure brand helpers + catalog where builder and
// verifies: slug generation/uniqueness, admin input cleaning,
// homepage >=4 floor vs shop-filter >=1, brand facet in the DB
// where (pagination stays exact), plus source guards (admin-only
// mutations, visual logo picker with hidden manual URL, brand page
// metadata/sitemap, drawer/homepage/card surfaces).
import { readFileSync, writeFileSync, mkdtempSync } from "fs";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { fileURLToPath, pathToFileURL } from "url";
import ts from "typescript";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = mkdtempSync(join(tmpdir(), "zoma-brands-"));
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
// catalog-query imports hardening/kids-theme/smart-search/variants/reviews.
for (const name of [
  "brands",
  "hardening",
  "kids-theme",
  "smart-search",
  "variants",
  "reviews",
  "catalog-query",
]) {
  try {
    transpile(name);
  } catch (e) {
    console.log("transpile skip", name, e.message);
  }
}
const brands = await import(pathToFileURL(join(dir, "brands.mjs")).href);
const catalog = await import(pathToFileURL(join(dir, "catalog-query.mjs")).href);

let pass = 0,
  fail = 0;
const t = (n, c) => {
  c ? pass++ : fail++;
  console.log((c ? "PASS " : "FAIL ") + n);
};

// Slug rules
t("latin slug", brands.slugifyBrandName("Carter's Baby") === "carter-s-baby");
t("arabic-only slug empty -> fallback", brands.slugifyBrandName("براند أطفال") === "" && brands.fallbackBrandSlug("x7k2").startsWith("brand-"));
t("unique slug suffixes", brands.uniqueBrandSlug("nuby", new Set(["nuby", "nuby-2"])) === "nuby-3");
t("canonical path", brands.brandCanonicalPath("carter-s") === "/brands/carter-s");

// Input cleaning
t("short name rejected", brands.cleanBrandInput({ name: "x" }).ok === false);
t("bad logo url rejected", brands.cleanBrandInput({ name: "Nuby", logoUrl: "javascript:alert(1)" }).ok === false);
const clean = brands.cleanBrandInput({ name: "  Nuby  ", logoUrl: "/brands/nuby.png", sortOrder: 3 });
t("clean input", clean.ok && clean.brand.name === "Nuby" && clean.brand.logoUrl === "/brands/nuby.png" && clean.brand.enabled === true);
t("no logo is fine", brands.cleanBrandInput({ name: "Nuby" }).brand.logoUrl === null);

// Homepage floor vs filter floor
const list = [
  { id: "1", name: "Big", slug: "big", productCount: 12 },
  { id: "2", name: "Four", slug: "four", productCount: 4 },
  { id: "3", name: "Small", slug: "small", productCount: 3 },
  { id: "4", name: "Empty", slug: "empty", productCount: 0 },
  { id: "5", name: "Hidden", slug: "hidden", productCount: 9, enabled: false },
];
t("homepage floor is 4", brands.HOMEPAGE_BRAND_MIN_PRODUCTS === 4);
t("homepage brands >=4 enabled only", brands.homepageBrands(list).map((b) => b.slug).join(",") === "big,four");
t("filter brands >=1 enabled only", brands.filterableBrands(list).map((b) => b.slug).join(",") === "big,four,small");
t("homepage hides when none qualify", brands.homepageBrands([list[2], list[3]]).length === 0);

// DB where: brand facet pushed into MongoDB (exact pagination)
const where = JSON.stringify(catalog.buildCatalogWhere({ brandId: "b1" }));
t("brandId in catalog where", where.includes('"brandId":"b1"'));
const scoped = JSON.stringify(catalog.buildCatalogWhere({}, { brandId: "b2" }));
t("brand scope in catalog where", scoped.includes('"brandId":"b2"'));
const plain = JSON.stringify(catalog.buildCatalogWhere({}));
t("no brand facet by default", !plain.includes("brandId"));
t("searchText carries brand name", catalog.buildSearchText({ title: "طقم", brandName: "Nuby" }).includes("nuby"));

// Source guards
const read = (p) => readFileSync(join(root, p), "utf8");
const schema = read("prisma/schema.prisma");
t("schema Brand + optional relation + index", schema.includes("model Brand") && schema.includes("brandId      String?") && schema.includes("@@index([archivedAt, brandId, createdAt])") && schema.includes("slug        String    @unique"));
t("shop param brand", read("lib/shop-query.ts").includes('"brand"'));
t("listing noindex brand", read("lib/seo.ts").includes('"brand",'));
const api = read("app/api/brands/route.ts") + read("app/api/brands/[id]/route.ts");
t("brand mutations admin-only", (api.match(/requireAdmin/g) ?? []).length >= 4);
t("delete blocked with products", api.includes("409") && api.includes("assigned"));
t("slug rename-stable", api.includes("Slug deliberately untouched"));
const manager = read("app/(admin)/admin/brands/_components/brands-manager.tsx");
t("visual logo picker + hidden manual URL", manager.includes("مكتبة صور المتجر") && manager.includes("<details") && manager.includes("خيارات متقدمة"));
t("product forms brand select", read("app/(admin)/admin/products/_components/edit-form.tsx").includes('id="brand"') && read("app/(admin)/admin/products/new/_components/add-product.tsx").includes('id="brand"'));
t("homepage section hides empty", read("components/home/zoma-brands-section.tsx").includes("if (shown.length === 0) return null"));
t("brand page metadata + scope", read("app/(routes)/brands/[slug]/page.tsx").includes("brandCanonicalPath") && read("app/(routes)/brands/[slug]/page.tsx").includes("brandId: brand.id"));
t("sitemap brands", read("app/sitemap.ts").includes("brandCanonicalPath(brand.slug)"));
t("mobile brand chips", read("app/(routes)/shop/_components/mobile-shop-controls.tsx").includes("كل البراندات"));
t("drawer brands", read("components/mobile-drawer.tsx").includes("تسوّقي حسب البراند"));
t("card brand line", read("components/ui/product-card.tsx").includes("data.brand?.name"));
t("unknown brand slug matches nothing", read("lib/server-data.ts").includes("__no_such_brand__"));
t("test wired", read("package.json").includes("test-zoma-brands.mjs"));

console.log(`zoma-brands: ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
