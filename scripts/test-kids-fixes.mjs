// Kids-fixes phase unit checks — run: node scripts/test-kids-fixes.mjs
// Gender facet (filter/import/search-term), kids size-by-age (+height),
// baby fit profiles, newborn-bundle matching, theme copy, and source
// guards for the wiring (chips, gift CTA, placeholders, feminine copy).
import { readFileSync, writeFileSync, mkdtempSync } from "fs";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { fileURLToPath, pathToFileURL } from "url";
import ts from "typescript";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = mkdtempSync(join(tmpdir(), "kids-fixes-"));
function transpile(name) {
  const source = readFileSync(join(root, "lib", `${name}.ts`), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
  });
  const rewritten = outputText.replace(
    /from\s+"\.\/([a-z-]+)"/g,
    'from "./$1.mjs"'
  );
  writeFileSync(join(dir, `${name}.mjs`), rewritten);
}
for (const name of ["kids-theme", "sizes", "fit-engine", "easy-import"]) {
  transpile(name);
}
const k = await import(pathToFileURL(join(dir, "kids-theme.mjs")).href);
const fit = await import(pathToFileURL(join(dir, "fit-engine.mjs")).href);
const easyImport = await import(pathToFileURL(join(dir, "easy-import.mjs")).href);

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) passed++;
  else { failed++; console.error("FAIL:", name); }
}

// --- Gender facet filter: that gender + unisex, never unset/adult ---
check("girls matches girls", k.productMatchesGender({ gender: "girls" }, "girls"));
check("girls matches unisex", k.productMatchesGender({ gender: "unisex" }, "girls"));
check("boys matches unisex", k.productMatchesGender({ gender: "unisex" }, "boys"));
check("girls excludes boys", !k.productMatchesGender({ gender: "boys" }, "girls"));
check("girls excludes unset adult", !k.productMatchesGender({}, "girls") && !k.productMatchesGender({ gender: null }, "boys"));
check("no filter matches all", k.productMatchesGender({}, null) && k.productMatchesGender({ gender: "boys" }, null));
check("parse gender strict", k.parseProductGender("girls") === "girls" && k.parseProductGender("بناتي") === null && k.parseProductGender("x") === null);
check("gender labels", k.genderLabel("girls") === "بناتي" && k.genderLabel("boys") === "ولادي" && k.genderLabel("unisex") === "للجميع" && k.genderLabel(null) === null);
check("isKidsProduct by gender", k.isKidsProduct({ gender: "girls" }) && !k.isKidsProduct({ gender: null, category: "تيشيرتات" }));

// --- Import «النوع» parsing ---
check("import gender arabic", k.genderFromImportValue("بناتي") === "girls" && k.genderFromImportValue("ولادي") === "boys" && k.genderFromImportValue("للجميع") === "unisex");
check("import gender english", k.genderFromImportValue("Girls") === "girls" && k.genderFromImportValue("boys") === "boys" && k.genderFromImportValue("UNISEX") === "unisex");
check("import gender invalid null", k.genderFromImportValue("رجالي") === null && k.genderFromImportValue("") === null);

const sheet = [
  ["الكود", "اسم المنتج", "السعر", "التصنيف", "المقاسات", "النوع", "العمر من", "العمر إلى"],
  ["G-1", "فستان بناتي قطن", "450", "أطفال", "2-4", "بناتي", "24", "48"],
  ["B-1", "طقم ولادي صيفي", "550", "أطفال", "1-2", "boys", "12", "24"],
  ["U-1", "طقم مولود قطن", "350", "أطفال", "0-3", "للجميع", "0", "3"],
  ["E-1", "طقم أطفال", "350", "أطفال", "0-3", "", "", ""],
  ["X-1", "طقم غلط النوع", "350", "أطفال", "0-3", "رجالي", "", ""],
];
const parsed = easyImport.parseEasyImportSheet(sheet);
check("import gender rows parsed", parsed.products.length === 4);
check("import gender values", parsed.products[0].gender === "girls" && parsed.products[1].gender === "boys" && parsed.products[2].gender === "unisex");
check("import empty gender stays undefined (update untouched)", parsed.products[3].gender === undefined);
check("import invalid gender arabic row error", parsed.errors.length === 1 && parsed.errors[0].row === 6 && parsed.errors[0].reason.includes("النوع"));

// --- Dialect search term -> facet ---
const d1 = k.detectGenderSearchTerm("طقم بناتي قطن");
check("detect بناتي + rest", d1.gender === "girls" && d1.rest === "طقم قطن");
const d2 = k.detectGenderSearchTerm("ولادي");
check("detect ولادي alone", d2.gender === "boys" && d2.rest === "");
check("detect أولادي", k.detectGenderSearchTerm("طقم أولادي").gender === "boys");
check("no gender term", k.detectGenderSearchTerm("طقم قطن").gender === null && k.detectGenderSearchTerm("طقم قطن").rest === "طقم قطن");
check("adult رجالي not a kids facet", k.detectGenderSearchTerm("تيشيرت رجالي").gender === null);

// --- Kids size by age (+ height bumps up only) ---
check("size newborn", k.kidsSizeForAge(1, 55).label === "0-3 شهور");
check("size 4 months", k.kidsSizeForAge(4, 65).label === "3-6 شهور");
check("size 9 months", k.kidsSizeForAge(9, 72).label === "6-12 شهر");
check("size 18 months", k.kidsSizeForAge(18, 82).label === "1-2 سنة");
check("size 3 years", k.kidsSizeForAge(36, 95).label === "2-4 سنين");
check("size 6 years", k.kidsSizeForAge(72, 115).label === "4-8 سنين");
check("boundary 3m is next band", k.kidsSizeForAge(3).label === "3-6 شهور");
check("tall baby sizes up", k.kidsSizeForAge(2, 70).label === "3-6 شهور" && k.kidsSizeForAge(2, 70).sizedUpForHeight === true);
check("short baby keeps age size", k.kidsSizeForAge(9, 62).label === "6-12 شهر" && k.kidsSizeForAge(9, 62).sizedUpForHeight === false);
check("size note honest approximate", k.kidsSizeForAge(9).note.includes("تقريبي"));
check("size invalid age null", k.kidsSizeForAge(-1) === null && k.kidsSizeForAge(NaN) === null);
check("hero preset for age", k.agePresetIdForAgeMonths(1) === "newborn" && k.agePresetIdForAgeMonths(30) === "2-4y" && k.agePresetIdForAgeMonths(90) === "4-8y");

// --- Newborn bundle matching (existing homepage logic) ---
const newborn = k.agePresetById("newborn");
check("newborn bundle 0-3 product", k.productMatchesAgePreset({ ageMinMonths: 0, ageMaxMonths: 3 }, newborn));
check("newborn bundle 0-6 product", k.productMatchesAgePreset({ ageMinMonths: 0, ageMaxMonths: 6 }, newborn));
check("newborn bundle excludes 6-12", !k.productMatchesAgePreset({ ageMinMonths: 6, ageMaxMonths: 12 }, newborn));

// --- Baby fit profiles + recommendation ---
check("baby profile months valid", fit.validateFitProfile({ mode: "kids", ageMonths: 4, kidHeightCm: 65, preference: "exact" }).ok);
check("newborn profile valid", fit.validateFitProfile({ mode: "kids", ageMonths: 0, kidHeightCm: 50, preference: "exact" }).ok);
check("legacy ageYears profile still valid", fit.validateFitProfile({ mode: "kids", ageYears: 7, kidHeightCm: 122, preference: "exact" }).ok);
const babyRec = fit.recommendSize(
  { mode: "kids", ageMonths: 4, kidHeightCm: 65, preference: "exact" },
  { sizes: ["0-3 شهور", "3-6 شهور", "6-12 شهر"] }
);
check("baby recommends 3-6 شهور", babyRec?.size === "3-6 شهور");
const toddlerRec = fit.recommendSize(
  { mode: "kids", ageMonths: 30, kidHeightCm: 92, preference: "exact" },
  { sizes: ["1-2 سنة", "2-4 سنين", "4-8 سنين"] }
);
check("toddler recommends 2-4 سنين", toddlerRec?.size === "2-4 سنين");
const bareMonthsRec = fit.recommendSize(
  { mode: "kids", ageMonths: 8, kidHeightCm: 70, preference: "exact" },
  { sizes: ["0-3", "3-6", "6-12"] }
);
check("bare month labels recommend 6-12", bareMonthsRec?.size === "6-12");
check("kids summary months", fit.fitProfileSummary({ mode: "kids", ageMonths: 4, kidHeightCm: 65, preference: "exact" }).includes("4 شهر"));

// --- Theme copy ---
const kidsCopy = k.themeCopy("kids");
const streetCopy = k.themeCopy("street");
check("kids title", kidsCopy.storeTitle === "حضن الأم | ملابس أطفال وبيبي");
check("kids placeholder", kidsCopy.searchPlaceholder.includes("طقم بيبي قطن"));
check("kids feminine copy", kidsCopy.emptyFilters.includes("جرّبي") && kidsCopy.chooseSizeFirst === "اختاري المقاس أولًا" && kidsCopy.completeLook === "كمّلي الطقم" && kidsCopy.askQuestion === "ابعتي سؤالك" && kidsCopy.firstReview === "كوني أول من يقيّم" && kidsCopy.forYouTitle === "على ذوق طفلك");
check("street copy unchanged", streetCopy.chooseSizeFirst === "اختر المقاس أولًا" && streetCopy.completeLook === "كمّل اللوك" && streetCopy.searchPlaceholder.includes("تيشيرت اسود واسع"));

// --- Source guards: wiring that unit logic cannot see ---
const read = (rel) => readFileSync(join(root, rel), "utf8");
check("schema additive gender", read("prisma/schema.prisma").includes("gender              String?"));
check("homepage gender facet links", read("components/home/kids-home-sections.tsx").includes("/shop?gender=girls") && read("components/home/kids-home-sections.tsx").includes("/shop?gender=boys"));
check("gift CTA newborn", read("components/home/kids-home-sections.tsx").includes('href="/shop?age=newborn"'));
check("shop facet chips + gender", read("app/(routes)/shop/page.tsx").includes("FacetChips") && read("app/(routes)/shop/_components/facet-chips.tsx").includes("بناتي"));
check("correction never claims results at 0", !read("app/(routes)/shop/page.tsx").includes("عرضنا نتايجها"));
check("fit tab always in kids theme", read("components/fit/fit-finder-card.tsx").includes("isKids || isKidsTheme"));
check("admin gender select", read("app/(admin)/admin/products/_components/fit-measurements-panel.tsx").includes("النوع (للأطفال)"));
check("card age badge + pastel css", read("components/ui/product-card.tsx").includes("ageRangeLabel") && read("app/globals.css").includes(':is([data-theme="kids"], [data-theme="zoma"]) .product-card'));
check("footer kids wordmark", read("components/footer.tsx").includes("حضن الأم"));
check("root title kids", read("app/layout.tsx").includes("حضن الأم | ملابس أطفال وبيبي"));

console.log(`kids-fixes: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
