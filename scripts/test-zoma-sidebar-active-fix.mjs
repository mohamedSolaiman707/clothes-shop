// ZOMA admin sidebar active-fix checks —
// node scripts/test-zoma-sidebar-active-fix.mjs
// 2026-12-28 Mo screenshot: «المنتجات» + «استيراد منتجات» both green
// as one merged block on /admin/products/import (prefix match lit
// the parent AND the leaf). Rule now: exactly one active item, the
// longest matching href.
import { readFileSync, writeFileSync, mkdtempSync } from "fs";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { fileURLToPath, pathToFileURL } from "url";
import ts from "typescript";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");
const dir = mkdtempSync(join(tmpdir(), "sidebar-active-"));
const { outputText } = ts.transpileModule(read("lib/admin-nav-active.ts"), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
});
const file = join(dir, "admin-nav-active.mjs");
writeFileSync(file, outputText);
const { resolveActiveAdminHref } = await import(pathToFileURL(file).href);

let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) pass++;
  else { fail++; console.log("FAIL", name); }
}

// The real sidebar hrefs (kept in sync by the source checks below).
const HREFS = [
  "/admin", "/admin/orders", "/admin/recovery", "/admin/products",
  "/admin/products/import", "/admin/categories", "/admin/brands",
  "/admin/sizes", "/admin/smart-admin", "/admin/billboards",
  "/admin/coupons", "/admin/reviews", "/admin/questions",
  "/admin/shipping", "/admin/users", "/admin/settings",
];
const at = (p) => resolveActiveAdminHref(p, HREFS);

// The reported bug.
check("import page -> import only", at("/admin/products/import") === "/admin/products/import");
check("products page -> products", at("/admin/products") === "/admin/products");
check("product new -> products", at("/admin/products/new") === "/admin/products");
check("product edit -> products", at("/admin/products/abc123") === "/admin/products");
check("import nested -> import", at("/admin/products/import/anything") === "/admin/products/import");

// Dashboard root: exact only, never lit by nesting.
check("admin home -> dashboard", at("/admin") === "/admin");
check("orders -> orders not dashboard", at("/admin/orders") === "/admin/orders");
check("settings -> settings not dashboard", at("/admin/settings") === "/admin/settings");

// Every other section + its sub-pages.
check("recovery", at("/admin/recovery") === "/admin/recovery");
check("categories", at("/admin/categories") === "/admin/categories");
check("category new", at("/admin/categories/new") === "/admin/categories");
check("category edit", at("/admin/categories/edit/c1") === "/admin/categories");
check("brands", at("/admin/brands") === "/admin/brands");
check("sizes new", at("/admin/sizes/new") === "/admin/sizes");
check("smart-admin", at("/admin/smart-admin") === "/admin/smart-admin");
check("billboard new", at("/admin/billboards/new") === "/admin/billboards");
check("billboard edit", at("/admin/billboards/edit/b1") === "/admin/billboards");
check("coupons", at("/admin/coupons") === "/admin/coupons");
check("reviews", at("/admin/reviews") === "/admin/reviews");
check("questions", at("/admin/questions") === "/admin/questions");
check("shipping", at("/admin/shipping") === "/admin/shipping");
check("user new", at("/admin/users/new") === "/admin/users");
check("user edit", at("/admin/users/edit/u1") === "/admin/users");

// No false prefix matches on lookalike segments.
check("products-archive lookalike -> none", at("/admin/products-archive") === null);
check("orders2 lookalike -> none", at("/admin/orders2") === null);
check("unknown admin page -> none", at("/admin/dashboard") === null);
check("storefront -> none", at("/shop") === null);
check("null pathname -> none", resolveActiveAdminHref(null, HREFS) === null);
check("trailing slash tolerated", at("/admin/products/import/") === "/admin/products/import");

// Exactly one active for every real admin route.
const realRoutes = [
  "/admin", "/admin/orders", "/admin/recovery", "/admin/products",
  "/admin/products/import", "/admin/products/new", "/admin/products/x",
  "/admin/categories", "/admin/categories/new", "/admin/categories/edit/x",
  "/admin/brands", "/admin/sizes", "/admin/sizes/new", "/admin/smart-admin",
  "/admin/billboards", "/admin/billboards/new", "/admin/billboards/edit/x",
  "/admin/coupons", "/admin/reviews", "/admin/questions", "/admin/shipping",
  "/admin/users", "/admin/users/new", "/admin/users/edit/x", "/admin/settings",
];
check("every real route resolves to exactly one item",
  realRoutes.every((p) => HREFS.includes(at(p))));

// Source wiring: nav uses the resolver, old prefix logic gone,
// items spaced so neighbours can never merge into one block.
const nav = read("app/(admin)/_components/nav-item.tsx");
check("nav imports resolver", nav.includes("resolveActiveAdminHref"));
check("nav active is single-href equality", nav.includes("route.href === activeHref"));
check("old startsWith active logic gone", !nav.includes("pathname.startsWith"));
check("items have gap spacing", nav.includes("flex flex-col gap-1"));
check("nav padded so active pill is inset", nav.includes('flex-start px-2"'));
for (const href of HREFS) {
  check(`href still in nav: ${href}`, nav.includes(`href: \`${href}\``) || nav.includes(`"${href}"`));
}

console.log(`zoma-sidebar-active-fix: ${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
