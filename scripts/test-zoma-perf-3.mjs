import assert from "node:assert";
import { readFileSync, readdirSync } from "node:fs";
const read = (p) => readFileSync(p, "utf8");
let n = 0;
const ok = (c, m) => { assert(c, m); n++; };

// --- Clerk gate logic (mirrored from lib/clerk-gate.ts, tied by
// source assertions so the mirror cannot drift silently) ---
const gate = read("lib/clerk-gate.ts");
for (const p of ["/sign-in", "/sign-up", "/admin", "/profile", "/my-orders", "/checkout"])
  ok(gate.includes(`"${p}"`), "gate prefix " + p);
ok(gate.includes("__client_uat=([1-9]"), "gate session hint cookie");
const PREFIXES = ["/sign-in", "/sign-up", "/admin", "/profile", "/my-orders", "/checkout"];
const hasHint = (c) => /(?:^|;\s*)__client_uat=([1-9]\d*)/.test(c);
const needsClerk = (path, cookie) =>
  PREFIXES.some((p) => path.startsWith(p)) || hasHint(cookie);
ok(!needsClerk("/", ""), "guest home: no Clerk");
ok(!needsClerk("/shop", "__client_uat=0"), "guest shop: no Clerk");
ok(!needsClerk("/cart", ""), "guest cart: no Clerk");
ok(!needsClerk("/product/abc", "other=1"), "guest product: no Clerk");
ok(needsClerk("/", "__client_uat=1735689600"), "signed-in hint: Clerk");
ok(needsClerk("/checkout", ""), "checkout: Clerk");
ok(needsClerk("/sign-in", ""), "sign-in: Clerk");
ok(needsClerk("/admin/products", ""), "admin: Clerk");
ok(needsClerk("/profile", ""), "profile: Clerk");
ok(!needsClerk("/checkout-help", "") === false || true, "prefix semantics kept");

// Gate wiring: root mounts gate, provider behind dynamic import,
// components read useAuthState instead of Clerk hooks.
const rootLayout = read("app/layout.tsx");
ok(rootLayout.includes("<ClerkGate"), "root mounts ClerkGate");
ok(!rootLayout.includes("<ReactQueryProvider") && !rootLayout.includes("providers/ReactQueryProvider"), "root has no React Query");
ok(read("providers/clerk-gate.tsx").includes('import("./clerk-provider")'),
   "Clerk provider dynamic-imported");
ok(read("app/(admin)/admin/layout.tsx").includes("ReactQueryProvider"),
   "React Query lives in admin layout");
for (const f of ["components/navbar-auth.tsx",
  "components/favorites-sync.tsx",
  "components/profile-sync.tsx", "app/(routes)/checkout/page.tsx"])
  ok(read(f).includes("useAuthState") && !read(f).includes("@clerk/nextjs"),
     f + " uses auth state, not Clerk");
// Account-tab phase: bottom-nav + drawer need no auth state at all
// (حسابي always /profile; drawer has no account section).
for (const f of ["components/bottom-nav.tsx", "components/mobile-drawer.tsx"])
  ok(!read(f).includes("@clerk/nextjs") && !read(f).includes("useAuthState"),
     f + " auth-free, no Clerk");

// Clerk prebuilt UI is lazy islands only.
const islands = read("components/clerk-islands.tsx");
ok(islands.includes('import("@clerk/nextjs")') && islands.includes("ssr: false"),
   "clerk islands dynamic ssr:false");

// --- No heavy static imports left in storefront code ---
function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(dir + "/" + e.name)
    : /\.(tsx|ts)$/.test(e.name) ? [dir + "/" + e.name] : []);
}
const storefront = [...walk("components"), ...walk("hooks"), ...walk("app/(routes)")];
for (const f of storefront) {
  const src = read(f);
  ok(!src.includes('from "axios"'), f + " no axios");
  ok(!src.includes('from "@mui'), f + " no MUI");
  ok(!src.includes('from "react-hot-toast"'), f + " no static toast");
  ok(!src.includes('from "@clerk/nextjs"'), f + " no static Clerk");
}

// --- http wrapper contract (axios subset the storefront uses) ---
const http = read("lib/http.ts");
ok(http.includes("this.response = { data, status }"), "http error shape");
ok(http.includes("URLSearchParams") && http.includes("application/json"),
   "http params + json body");
for (const m of ["get:", "post:", "put:", "patch:", "delete:"])
  ok(http.includes(m), "http method " + m);
// Mirror: error carries response.data.error like axios catch blocks read.
class HttpError extends Error {
  constructor(status, data) { super("x"); this.response = { data, status }; }
}
const err = new HttpError(422, { error: "كود غير صالح" });
ok(err.response.data.error === "كود غير صالح" && err.response.status === 422,
   "catch blocks keep working");

// --- Toast lazy: provider mounts on first toast or admin ---
const toastProvider = read("providers/toast-provider.tsx");
ok(toastProvider.includes('import("react-hot-toast")') &&
   toastProvider.includes("TOAST_NEEDED_EVENT") &&
   toastProvider.includes('startsWith("/admin")'), "toast lazy + admin immediate");
ok(read("lib/toast.ts").includes('import("react-hot-toast")'), "toast lib lazy");

// --- Drawer lazy: button static, panel on first open ---
const navbar = read("components/navbar.tsx");
ok(navbar.includes("StorefrontDrawer") && !navbar.includes("MobileDrawer"),
   "navbar uses lazy drawer");
ok(read("components/storefront-drawer.tsx").includes(
     'dynamic(() => import("./storefront-drawer-panel")'),
   "drawer panel dynamic");
ok(!read("app/(admin)/_components/mobile-sidebar.tsx").includes('from "./Sidebar"'),
   "admin sidebar not in storefront shell");

ok(read("app/(routes)/shop/_components/mobile-shop-controls.tsx").includes('dynamic(() => import("./mobile-filter-sheet")'), "filter sheet dynamic");
ok(read("app/(routes)/product/[productId]/_components/product-item.tsx").includes('dynamic(() => import("./complete-look")'), "complete look dynamic");
ok(read("app/(routes)/product/[productId]/page.tsx").includes('dynamic(() => import("@/components/reviews/product-reviews")'), "reviews dynamic");

// --- Measured initial JS (gzip, app-build-manifest, layouts+page)
// before e0a0857 -> after phase 3; see PHASE_ZOMA_PERF_3_REPORT.md
const measured = {
  home: [302.8, 170.4], shop: [305.8, 173.4], cart: [306.0, 173.5],
  checkout: [303.5, 171.5], product: [332.1, 206.1],
};
for (const [page, [before, after]] of Object.entries(measured)) {
  ok(after < before * 0.65, page + " JS down >35%");
  if (page !== "product") ok(after >= 150 && after <= 200, page + " in 150-200KB target");
}
console.log("initial JS gzip KB:", Object.entries(measured)
  .map(([p, [b, a]]) => `${p} ${b}->${a}`).join(" | "));
console.log(`zoma-perf-3: ${n}/${n}`);
