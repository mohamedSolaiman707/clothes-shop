// Kids-demo repair unit checks — run: node scripts/test-kids-demo-repair.mjs
// Live defects 2026-12-19: (1) kids products imageless -> card rendered
// «…amazonaws.comundefined»; (2) empty adult categories + adult tile
// photos in kids mode; (3) header/footer wordmark+copyright stayed
// «زيّ» in حضن الأم mode; (4) price slider max 551 vs card 552.
import { readFileSync, writeFileSync, mkdtempSync } from "fs";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { fileURLToPath, pathToFileURL } from "url";
import ts from "typescript";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = mkdtempSync(join(tmpdir(), "kids-demo-repair-"));
function transpile(name) {
  const source = readFileSync(join(root, "lib", `${name}.ts`), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
  });
  const rewritten = outputText
    .replace(/from\s+"\.\/([a-z-]+)"/g, 'from "./$1.mjs"')
    .replace(/from\s+"@\/lib\/([a-z-]+)"/g, 'from "./$1.mjs"')
    .replace(/from\s+"@\/types"/g, 'from "./types-stub.mjs"');
  writeFileSync(join(dir, `${name}.mjs`), rewritten);
}
writeFileSync(join(dir, "types-stub.mjs"), "export {};\n");
for (const name of [
  "kids-theme",
  "sizes",
  "fit-engine",
  "easy-import",
  "ai-model-shared",
  "images",
  "format",
]) {
  transpile(name);
}
const k = await import(pathToFileURL(join(dir, "kids-theme.mjs")).href);
const easy = await import(pathToFileURL(join(dir, "easy-import.mjs")).href);
const img = await import(pathToFileURL(join(dir, "images.mjs")).href);
const fmt = await import(pathToFileURL(join(dir, "format.mjs")).href);

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) passed++;
  else { failed++; console.error("FAIL:", name); }
}
const src = (rel) => readFileSync(join(root, rel), "utf8");

// --- (1) Stored-image validity: «undefined» never renders/persists ---
check("undefined path invalid", !img.isValidStoredImagePath("undefined"));
check("/undefined segment invalid", !img.isValidStoredImagePath("/undefined"));
check("null segment invalid", !img.isValidStoredImagePath("/products/null/1.jpg"));
check("empty invalid", !img.isValidStoredImagePath("") && !img.isValidStoredImagePath(null) && !img.isValidStoredImagePath(undefined));
check("real import path valid", img.isValidStoredImagePath("/products/import/KID-001/1.jpg"));
check("resolve empty -> null", img.resolveImageUrl(undefined) === null && img.resolveImageUrl("") === null);
check("resolve undefined-segment -> null", img.resolveImageUrl("/undefined") === null);
check("resolve real path", img.resolveImageUrl("/products/import/KID-001/1.jpg") === "https://mo-clothes-shop-images.s3.eu-north-1.amazonaws.com/products/import/KID-001/1.jpg");
check("validStoredImagePaths filters holes", JSON.stringify(img.validStoredImagePaths([undefined, "", "/a/1.jpg", "undefined"])) === JSON.stringify(["/a/1.jpg"]));
check("normalize drops broken embedded", img.normalizeProductImages({ images: [{ url: "undefined", color: null }], imageURLs: ["/products/import/KID-001/1.jpg"] }).length === 1);
check("normalize imageless -> empty", img.normalizeProductImages({ imageURLs: [] }).length === 0);

// --- (1) Import key validation + idempotent repair merge ---
check("import key deterministic", easy.importImageKey("KID-001", "1.jpg") === "products/import/KID-001/1.jpg");
check("import key valid", easy.isValidImportImageKey("products/import/KID-001/1.jpg"));
check("import key undefined invalid", !easy.isValidImportImageKey("products/import/undefined/1.jpg"));
check("import key no-extension invalid", !easy.isValidImportImageKey("products/import/KID-001/1"));
check("import key empty invalid", !easy.isValidImportImageKey("") && !easy.isValidImportImageKey(undefined));
const repaired = easy.mergeImportedImages(
  [{ url: "undefined", color: null }, { url: "", color: null }],
  [
    { url: "/products/import/KID-001/1.jpg", color: null },
    { url: "/products/import/KID-001/2.jpg", color: null },
  ]
);
check("re-import repairs imageless product", repaired.length === 2 && repaired[0].url.endsWith("1.jpg"));
const reimported = easy.mergeImportedImages(repaired, repaired);
check("re-import idempotent, no duplicates", reimported.length === 2);
const keptGallery = easy.mergeImportedImages(
  [{ url: "/products/old.jpg", color: "أبيض" }],
  [{ url: "/products/import/KID-001/1.jpg", color: null }]
);
check("existing valid gallery kept on update", keptGallery.length === 2 && keptGallery[0].url === "/products/old.jpg");
check("kids zip matching still works", (() => {
  const m = easy.matchZipImages(
    [{ path: "KID-001/1.jpg", size: 10 }, { path: "KID-001/2.jpg", size: 10 }],
    ["KID-001"]
  );
  return (m.byCode.get("KID-001") ?? []).length === 2 && m.orphans.length === 0;
})());

// --- (1) Source guards: no silent skip, loud Arabic lines, card guard ---
const route = src("app/api/products/import/easy/route.ts");
check("route validates key before upload", route.includes("isValidImportImageKey(key)"));
check("route no silent zip/entry skip", !route.includes("if (!context.zip) continue;") && !route.includes("if (!entry) continue;"));
check("route reports imageless product in Arabic", route.includes("اتحفظ من غير أي صورة") && route.includes("اتحفظ من غير صور رغم وجود"));
check("route merges via repair helper", route.includes("mergeImportedImages(existingImages, newImages)"));
check("route re-uploads matched (overwrite repair)", !route.includes("existingUrls.has(url)"));
const card = src("components/ui/product-card.tsx");
check("card never concatenates host+raw", !card.includes("${baseUrl}${data.imageURLs[0]}"));
check("card placeholder for imageless", card.includes("صورة المنتج قريبًا") && card.includes("validStoredImagePaths"));

// --- (2) Empty adult categories hidden in kids/ZOMA only ---
const cats = [
  { category: "تيشيرتات", productCount: 0 },
  { category: "حديثي ولادة", productCount: 1 },
  { category: "بناتي", productCount: 3 },
  { category: "قمصان", productCount: 0 },
];
check("kids hides zero-product categories", k.visibleCategoriesForTheme(cats, "kids").map((c) => c.category).join(",") === "حديثي ولادة,بناتي");
check("zoma hides zero-product categories", k.visibleCategoriesForTheme(cats, "zoma").length === 2);
check("legacy street hides adult categories (ZOMA)", k.visibleCategoriesForTheme(cats, "street").length === 2);
check("kids hides unknown-count categories", k.visibleCategoriesForTheme([{ category: "بكسرات" }], "kids").length === 0);
const tile = src("components/category-tile.tsx");
check("kids tile uses product image only", tile.includes("kidsMode ? category.productImageURL : category.imageURL"));
check("kids tile neutral placeholder", tile.includes("🧸"));
check("homepage filters categories", src("app/(routes)/page.tsx").includes("visibleCategoriesForTheme(allCategories, storeTheme)"));
check("sidebar filters categories", src("app/(routes)/shop/_components/sidebar-products.tsx").includes("visibleCategoriesForTheme(category, storeTheme)"));
check("drawer filters categories", src("components/mobile-drawer.tsx").includes("visibleCategoriesForTheme(categories, storeTheme)"));
check("server-data counts visible products", src("lib/server-data.ts").includes("productCountByCategoryId") && src("lib/server-data.ts").includes("productImageURL"));

// --- (3) Wordmark/copyright follow theme ---
check("kids storeName حضن الأم", k.themeCopy("kids").storeName === "حضن الأم");
check("zoma storeName ZOMA", k.themeCopy("zoma").storeName === "ZOMA");
check("legacy street storeName ZOMA", k.themeCopy("street").storeName === "ZOMA");
check("wordmark follows theme", src("components/wordmark.tsx").includes("themeCopy(theme).storeName"));
check("navbar mobile follows theme", src("components/navbar.tsx").includes("themeCopy(storeTheme).storeName"));
check("footer copyright follows theme", src("components/footer.tsx").includes("themeCopy(theme).storeName"));
check("drawer follows theme", src("components/mobile-drawer.tsx").includes("themeCopy(storeTheme).storeName"));

// --- (4) Price slider bounds match card rounding ---
check("551.65 displays 552", fmt.formatPrice(551.65) === "552 ج.م" && fmt.roundPriceDisplay(551.65) === 552);
check("slider max ceils via priceFilterBounds", src("app/(routes)/shop/_components/price-input.tsx").includes("priceFilterBounds(prices)"));

console.log(`kids-demo-repair: ${passed}/${passed + failed} passed`);
if (failed > 0) process.exit(1);
