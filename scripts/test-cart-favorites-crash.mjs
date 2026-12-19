// Cart/favorites crash regression checks.
// Stale localStorage fixtures: deleted adult products, undefined
// images, malformed prices/quantities, corrupted ids shapes.
import { readFileSync, writeFileSync, mkdtempSync } from "fs";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { fileURLToPath, pathToFileURL } from "url";
import ts from "typescript";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = mkdtempSync(join(tmpdir(), "cart-favorites-crash-"));
for (const name of ["cart-storage", "favorites-storage"]) {
  const source = readFileSync(join(root, "lib", `${name}.ts`), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
  });
  writeFileSync(join(dir, `${name}.mjs`), outputText);
}
const cart = await import(pathToFileURL(join(dir, "cart-storage.mjs")).href);
const fav = await import(pathToFileURL(join(dir, "favorites-storage.mjs")).href);
const src = (rel) => readFileSync(join(root, rel), "utf8");

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) passed++;
  else { failed++; console.error("FAIL:", name); }
}

const good = {
  id: "kids-1", title: "طقم بيبي", category: "حديثي ولادة",
  price: "500", quantity: "2", imageURLs: ["/p/1.jpg", undefined, "undefined"],
  colors: "أبيض", variants: "junk",
};
const staleAdult = {
  id: "old-1", title: "بكسر شورت رجالي", category: "بكسرات",
  price: 250, quantity: 1, imageURLs: ["/old/1.jpg"],
};
const imageless = { ...good, id: "kids-2", imageURLs: [undefined], images: [{ url: "null" }] };
const badPrice = { ...good, id: "kids-3", price: "abc" };
const objectCategory = { ...good, id: "kids-4", category: { name: "بناتي" }, title: undefined, name: "فستان بناتي" };

check("cart version bumped to 4 (persisted checkout attempt)", cart.CART_STORAGE_VERSION === 4);
const migrated = cart.migrateCartState(
  { items: [good, staleAdult, imageless, badPrice, objectCategory, null, "x", 42], governorate: 7 },
  2
);
check("stale adult/imageless/bad-price dropped", migrated.items.map((i) => i.id).join(",") === "kids-1,kids-4");
check("drop notice Arabic", typeof migrated.sanitizedNotice === "string" && migrated.sanitizedNotice.includes("ZOMA"));
check("string price/qty normalized + total", migrated.items[0].price === 500 && migrated.items[0].quantity === 2 && migrated.items[0].totalPrice === 1000);
check("undefined images removed", JSON.stringify(migrated.items[0].imageURLs) === JSON.stringify(["/p/1.jpg"]));
check("malformed colors/variants normalized", JSON.stringify(migrated.items[0].colors) === JSON.stringify(["أبيض"]) && Array.isArray(migrated.items[0].variants) && migrated.items[0].variants.length === 0);
check("object category + name fallback kept", migrated.items[1].category === "بناتي" && migrated.items[1].title === "فستان بناتي");
check("governorate non-string cleared", migrated.governorate === "");
for (const junk of [null, "junk", 42, {}, { items: "nope" }, { items: [null] }]) {
  check(`cart junk never crashes: ${JSON.stringify(junk)}`, Array.isArray(cart.migrateCartState(junk, 3).items));
}
check("future cart version emptied", cart.migrateCartState({ items: [good] }, 99).items.length === 0);
check("cart hook sanitizes every rehydrate", src("hooks/use-cart.tsx").includes("merge: (persisted, current)") && src("hooks/use-cart.tsx").includes("migrateCartState(persisted, CART_STORAGE_VERSION)"));

check("favorites version 1", fav.FAVORITES_STORAGE_VERSION === 1);
check("favorite ids sanitize dedupe/types", JSON.stringify(fav.sanitizeFavoriteIds([" a ", "a", 5, null, { id: "b" }, { productId: "c" }, ""])) === JSON.stringify(["a", "5", "b", "c"]));
check("favorite ids string shape", JSON.stringify(fav.sanitizeFavoriteIds("solo")) === JSON.stringify(["solo"]));
check("favorite ids object shape emptied", fav.sanitizeFavoriteIds({ a: 1 }).length === 0);
check("favorites migrate bare array", JSON.stringify(fav.migrateFavoritesState(["x", "x"], 0)) === JSON.stringify({ ids: ["x"], ownerId: null }));
check("favorites migrate corrupted owner", fav.migrateFavoritesState({ ids: "x", ownerId: 42 }, 0).ownerId === null);
check("favorites future version emptied", fav.migrateFavoritesState({ ids: ["x"] }, 99).ids.length === 0);
check("favorites hook version+migrate+merge", src("hooks/use-favorites.tsx").includes("version: FAVORITES_STORAGE_VERSION") && src("hooks/use-favorites.tsx").includes("merge: (persisted, current)"));
check("favorites page guards ids/catalog", src("app/(routes)/favorites/page.tsx").includes("Array.isArray(ids)") && src("app/(routes)/favorites/page.tsx").includes("Number.isFinite(Number(product.price))"));
check("favorites API filters deleted/adult/malformed", src("app/api/favorites/route.ts").includes("isAdultCategoryName(product.category)") && src("app/api/favorites/route.ts").includes("Number.isFinite(Number(product.price))"));
check("product card malformed guards", src("components/ui/product-card.tsx").includes("Array.isArray(data.variants)") && src("components/ui/product-card.tsx").includes("Array.isArray(data.colors)"));
const errorSrc = src("app/error.tsx");
check("error page ZOMA pastel rounded", errorSrc.includes("rounded-[2rem]") && errorSrc.includes("#FFF8EE") && errorSrc.includes("#2FA37C"));
check("error page no street orange/black", !errorSrc.includes("FF4D00") && !errorSrc.includes("shadow-hard") && !errorSrc.includes("border-ink") && !errorSrc.includes("bg-brand"));

console.log(`cart-favorites-crash: ${passed}/${passed + failed}`);
if (failed) process.exit(1);
