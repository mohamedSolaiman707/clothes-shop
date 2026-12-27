// ZOMA media-cleanup checks — run: node scripts/test-zoma-media-cleanup.mjs
// Root cause of the broken admin-picker tiles: seeded hero slides
// store site-local paths (/images/hero/…, /images/categories/…)
// and resolveImageUrl prefixed them with the S3 bucket, producing
// dead URLs. Verifies the resolver (local pass-through, S3 keys
// unchanged, blob/data previews, invalid -> null) plus source
// guards (admin pickers hide dead tiles via AdminImage onFail, no
// hardcoded S3 prefix left in admin/hero surfaces).
import { readFileSync, writeFileSync, mkdtempSync } from "fs";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { fileURLToPath, pathToFileURL } from "url";
import ts from "typescript";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = mkdtempSync(join(tmpdir(), "zoma-media-"));
function transpile(name) {
  const source = readFileSync(join(root, "lib", `${name}.ts`), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2020,
    },
  });
  const rewritten = outputText
    .replace(/from\s+"@\/lib\/([a-z-]+)"/g, 'from "./$1.mjs"')
    .replace(/from\s+"@\/types"/g, 'from "./types-stub.mjs"');
  writeFileSync(join(dir, `${name}.mjs`), rewritten);
}
writeFileSync(join(dir, "types-stub.mjs"), "export {};\n");
for (const name of ["ai-model-shared", "images"]) {
  try {
    transpile(name);
  } catch (e) {
    console.log("transpile skip", name, e.message);
  }
}
const images = await import(pathToFileURL(join(dir, "images.mjs")).href);
const { resolveImageUrl, isSiteLocalImagePath, S3_BASE_URL } = images;

let pass = 0,
  fail = 0;
function check(name, cond) {
  if (cond) pass++;
  else {
    fail++;
    console.log("FAIL", name);
  }
}

// The three seeded hero slides from Mo's screenshot.
check(
  "seed hero local path passes through",
  resolveImageUrl("/images/hero/mother-baby.jpg") ===
    "/images/hero/mother-baby.jpg"
);
check(
  "seed newborn local path passes through",
  resolveImageUrl("/images/categories/newborn.jpg") ===
    "/images/categories/newborn.jpg"
);
check(
  "seed gifts local path passes through",
  resolveImageUrl("/images/categories/gifts.jpg") ===
    "/images/categories/gifts.jpg"
);
check("root asset passes through", resolveImageUrl("/logo.png") === "/logo.png");
check(
  "isSiteLocalImagePath rejects protocol-relative",
  isSiteLocalImagePath("//evil.example/x.jpg") === false
);
// S3 keys keep resolving exactly as before.
check(
  "billboard S3 key",
  resolveImageUrl("billboards/hero-abc") === `${S3_BASE_URL}/billboards/hero-abc`
);
check(
  "leading-slash S3 key still bucket",
  resolveImageUrl("/billboards/hero-abc.jpg") ===
    `${S3_BASE_URL}/billboards/hero-abc.jpg`
);
check(
  "product S3 key",
  resolveImageUrl("products/dress-xyz") === `${S3_BASE_URL}/products/dress-xyz`
);
check(
  "full URL passes through",
  resolveImageUrl("https://example.com/a.jpg") === "https://example.com/a.jpg"
);
check(
  "blob preview passes through",
  resolveImageUrl("blob:http://localhost/123") === "blob:http://localhost/123"
);
check("empty -> null", resolveImageUrl("") === null);
check("undefined segment -> null", resolveImageUrl("products/undefined") === null);
check("null -> null", resolveImageUrl(null) === null);

// Source guards: no hardcoded S3 prefix construction left in the
// admin pickers/tables or hero surfaces; dead tiles hide via onFail.
function read(rel) {
  return readFileSync(join(root, rel), "utf8");
}
const surfaces = [
  "app/(admin)/admin/brands/_components/brands-manager.tsx",
  "app/(admin)/admin/billboards/_components/new-billboard.tsx",
  "app/(admin)/admin/billboards/_components/table-billboards.tsx",
  "components/hero-slider.tsx",
];
for (const rel of surfaces) {
  const src = read(rel);
  check(
    `${rel} has no hardcoded S3 host`,
    !src.includes("mo-clothes-shop-images.s3")
  );
  check(`${rel} uses resolveImageUrl`, src.includes("resolveImageUrl"));
}
check(
  "brands picker hides dead tiles",
  read(surfaces[0]).includes("failedMedia") &&
    read(surfaces[0]).includes("onFail")
);
check(
  "billboard picker hides dead tiles",
  read(surfaces[1]).includes("failedMedia") &&
    read(surfaces[1]).includes("onFail")
);
check(
  "AdminImage reports failure and renders fallback",
  read("app/(admin)/_components/admin-image.tsx").includes("onFail?.(src)")
);
check(
  "product edit thumbs show deletable placeholder, not broken tile",
  read("app/(admin)/admin/products/_components/edit-form.tsx").includes(
    "صورة غير متاحة"
  )
);

console.log(`zoma-media-cleanup: ${pass}/${pass + fail}`);
if (fail) process.exit(1);
