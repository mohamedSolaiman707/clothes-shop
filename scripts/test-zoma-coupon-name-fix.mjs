// ZOMA coupon-name consistency checks —
// run: node scripts/test-zoma-coupon-name-fix.mjs
// 2026-12-28 Mo screenshots: dashboard «أداء كوبونات الخصم» showed
// NEW-YEAR-2027 while /admin/coupons showed MARYOMA — same coupon,
// renamed after its first use. Dashboard grouped by the code snapshot
// on each order; coupons page groups by couponId. Fixes: dashboard
// groups by couponId + current code, and code rename is blocked after
// first use (API + locked form field).
import { readFileSync, writeFileSync, mkdtempSync } from "fs";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { fileURLToPath, pathToFileURL } from "url";
import ts from "typescript";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");

const dir = mkdtempSync(join(tmpdir(), "coupon-name-"));
async function loadLib(name) {
  let source = readFileSync(join(root, "lib", `${name}.ts`), "utf8");
  source = source
    .split('"./order-status"').join('"./order-status.mjs"')
    .split('"./hardening"').join('"./hardening.mjs"');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
  });
  const modulePath = join(dir, `${name}.mjs`);
  writeFileSync(modulePath, outputText);
  return import(pathToFileURL(modulePath).href);
}
await loadLib("order-status");
await loadLib("hardening");
const a = await loadLib("analytics");

let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) pass++;
  else { fail++; console.log("FAIL", name); }
}

const order = (over) => ({
  status: "delivered",
  isPaid: true,
  total: 680,
  governorate: "الغربية",
  couponId: "c1",
  couponCode: "NEW-YEAR-2027",
  discountAmount: 100,
  createdAt: new Date("2026-12-28T10:00:00Z"),
  items: [],
  ...over,
});

// --- Renamed coupon: one row, current name (the reported bug) ---
const renamed = [
  order({}), // used as NEW-YEAR-2027
  order({ couponCode: "MARYOMA", total: 500, discountAmount: 50 }), // after rename
];
const rows = a.couponPerformance(renamed, new Map([["c1", "MARYOMA"]]));
check("renamed coupon = one row", rows.length === 1);
check("row shows current code MARYOMA", rows[0]?.code === "MARYOMA");
check("uses aggregated", rows[0]?.uses === 2);
check("discount aggregated", rows[0]?.discountGiven === 150);
check("revenue aggregated", rows[0]?.revenue === 1180);

// --- Deleted coupon: snapshot fallback, still one row per id ---
const deleted = a.couponPerformance(renamed, new Map());
check("deleted coupon falls back to snapshot", deleted.length === 1 && deleted[0].code === "MARYOMA");

// --- Legacy order: code without id groups by code ---
const legacy = a.couponPerformance(
  [order({ couponId: null, couponCode: "OLD10" }), order({ couponId: null, couponCode: "OLD10" })],
  new Map()
);
check("legacy code-only orders group together", legacy.length === 1 && legacy[0].uses === 2);

// --- Two different coupons never merge, even with same snapshot code ---
const two = a.couponPerformance(
  [order({ couponId: "c1" }), order({ couponId: "c2" })],
  new Map([["c1", "MARYOMA"], ["c2", "WELCOME10"]])
);
check("different coupons stay separate", two.length === 2);

// --- Cancelled/returned excluded (same definition as coupons page) ---
const excl = a.couponPerformance(
  [order({}), order({ status: "cancelled" }), order({ status: "returned" })],
  new Map([["c1", "MARYOMA"]])
);
check("cancelled+returned excluded", excl.length === 1 && excl[0].uses === 1);

// --- No coupon = no row ---
check("no-coupon orders ignored",
  a.couponPerformance([order({ couponId: null, couponCode: null })], new Map()).length === 0);

// --- Dashboard vs coupons page: same numbers for same data ---
// Coupons page definition (groupBy couponId, status notIn
// cancelled/returned): simulate it and compare with dashboard row.
const dataset = [
  order({}),
  order({ couponCode: "MARYOMA", total: 500, discountAmount: 50 }),
  order({ status: "returned", total: 999, discountAmount: 99 }),
  order({ status: "cancelled", total: 888, discountAmount: 88 }),
];
const pageStats = dataset
  .filter((o) => o.couponId === "c1" && !["cancelled", "returned"].includes(o.status))
  .reduce(
    (s, o) => ({ orders: s.orders + 1, revenue: s.revenue + o.total, discount: s.discount + o.discountAmount }),
    { orders: 0, revenue: 0, discount: 0 }
  );
const dash = a.couponPerformance(dataset, new Map([["c1", "MARYOMA"]]))[0];
check("dashboard uses == coupons page orders", dash.uses === pageStats.orders);
check("dashboard revenue == coupons page revenue", dash.revenue === pageStats.revenue);
check("dashboard discount == coupons page discount", dash.discountGiven === pageStats.discount);

// --- Source wiring ---
const server = read("lib/analytics-server.ts");
check("server selects couponId", server.includes("couponId: true"));
check("server resolves current codes", server.includes("currentCouponCodes"));
check("server passes current codes to couponPerformance",
  server.includes("couponPerformance(orders, await currentCouponCodes(orders))"));

const couponsRoute = read("app/api/admin/coupons/route.ts");
check("coupons page excludes returned too",
  couponsRoute.includes('status: { notIn: ["cancelled", "returned"] }'));

const patch = read("app/api/admin/coupons/[id]/route.ts");
check("PATCH checks usedCount before rename", patch.includes("existing.usedCount > 0"));
check("PATCH compares normalized codes",
  patch.includes("normalizeCouponCode(validated.data.code)") &&
  patch.includes("normalizeCouponCode(existing.code)"));
check("PATCH Arabic error", patch.includes("الكود ما يتغيرش بعد أول استخدام"));
check("PATCH rejects with 409", patch.includes("{ status: 409 }"));

const manager = read("app/(admin)/admin/coupons/_components/coupons-manager.tsx");
check("form locks code when used", manager.includes("disabled={codeLocked}"));
check("form hint explains lock", manager.includes("الكود ما يتغيرش بعد أول استخدام"));

console.log(`zoma-coupon-name-fix: ${pass}/${pass + fail}`);
if (fail > 0) process.exit(1);
