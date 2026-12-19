// Admin sidebar scroll regression guards — run: node scripts/test-admin-sidebar.mjs
// The sidebar was `md:fixed h-screen` with no overflow, starting below
// the fixed h-14 navbar, so the last items were cut off unscrolled.
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) passed++;
  else { failed++; console.error("FAIL:", name); }
}

const sidebar = read("app/(admin)/_components/Sidebar.tsx");
check("sidebar scrolls independently", sidebar.includes("overflow-y-auto"));
check("sidebar overscroll contained", sidebar.includes("overscroll-contain"));
check("desktop pinned below navbar to viewport bottom",
  sidebar.includes("md:top-14") && sidebar.includes("md:bottom-0"));
check("no h-screen overflow trap", !/className="[^"]*h-screen/.test(sidebar));
check("mobile fills sheet (flex-1 + min-h-0)",
  sidebar.includes("flex-1") && sidebar.includes("min-h-0"));
check("thin scrollbar class applied", sidebar.includes("admin-sidebar-scroll"));

const sheet = read("app/(admin)/_components/mobile-sidebar.tsx");
check("mobile sheet bounds child height",
  sheet.includes("flex flex-col overflow-hidden"));

const navItem = read("app/(admin)/_components/nav-item.tsx");
check("active item scrolled into view",
  navItem.includes("scrollIntoView") && navItem.includes('aria-current="page"'));

const css = read("app/globals.css");
check("thin styled scrollbar defined",
  css.includes(".admin-sidebar-scroll") && css.includes("scrollbar-width: thin"));

console.log(`admin-sidebar: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
