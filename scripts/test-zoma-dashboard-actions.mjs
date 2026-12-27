// ZOMA dashboard-actions checks —
// run: node scripts/test-zoma-dashboard-actions.mjs
// Mo approved 2026-12-28 («نفذهم كلك»): actionable KPI cards,
// previous-period deltas, COD-outstanding card, speaking chart,
// visual top lists.
import { readFileSync, writeFileSync, mkdtempSync } from "fs";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { fileURLToPath, pathToFileURL } from "url";
import ts from "typescript";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");
const page = read("app/(admin)/admin/page.tsx");
const server = read("lib/analytics-server.ts");
const table = read("app/(admin)/admin/orders/_components/table-orders.tsx");

const dir = mkdtempSync(join(tmpdir(), "dash-actions-"));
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

// --- Previous period ranges (Cairo days) ---
const now = new Date("2026-12-28T10:00:00Z"); // 12:00 Cairo
const today = a.previousPeriodRange("today", now);
check("today prev ends at today start",
  today.end.getTime() === a.periodStart("today", now).getTime());
check("today prev is exactly yesterday",
  a.cairoDateKey(today.start) === "2026-12-27" &&
  today.end - today.start === 24 * 3600_000);
const d7 = a.previousPeriodRange("7d", now);
check("7d prev is the 7 days before, contiguous",
  d7.end.getTime() === a.periodStart("7d", now).getTime() &&
  d7.end - d7.start === 7 * 24 * 3600_000);
const d30 = a.previousPeriodRange("30d", now);
check("30d prev is the 30 days before, contiguous",
  d30.end.getTime() === a.periodStart("30d", now).getTime() &&
  d30.end - d30.start === 30 * 24 * 3600_000);
check("all has no previous period", a.previousPeriodRange("all", now) === null);

// --- Honest deltas ---
check("relative up", Math.abs(a.metricDelta(120, 100).change - 20) < 1e-9 &&
  a.metricDelta(120, 100).direction === "up");
check("relative down", a.metricDelta(80, 100).direction === "down");
check("zero previous = جديد, never Infinity",
  a.metricDelta(500, 0).isNew === true &&
  Number.isFinite(a.metricDelta(500, 0).change));
check("both zero = flat", a.metricDelta(0, 0).direction === "flat");
check("both null = no delta", a.metricDelta(null, null) === null);
check("null current vs positive previous = down to zero",
  a.metricDelta(null, 0.5, "points").change === -50);
check("rates use percentage points",
  Math.abs(a.metricDelta(0.67, 0.6, "points").change - 7) < 1e-9);

// --- COD outstanding definition ---
const out = a.codOutstanding([
  { status: "pending_confirmation", isPaid: false, total: 200 },
  { status: "shipped", isPaid: false, total: 300 },
  { status: "delivered", isPaid: false, total: 400 }, // owed
  { status: "delivered", isPaid: true, total: 999 }, // collected
  { status: "cancelled", isPaid: false, total: 888 },
  { status: "returned", isPaid: false, total: 777 },
  { status: "paid", isPaid: false, total: 666 }, // legacy paid
]);
check("outstanding sums open unpaid only", out.total === 900 && out.count === 3);

// --- Server wiring: same definitions, current-state outstanding ---
check("previous metrics via same computeMetrics",
  server.includes("previousMetrics") && server.includes("computeMetrics("));
check("outstanding queried across open orders, not period-bound",
  server.includes('status: { notIn: ["cancelled", "returned", "paid"] }') &&
  server.includes("codOutstanding(openRows)"));

// --- Actionable cards: real destinations ---
check("collected/gross/count/aov -> orders",
  (page.match(/href="\/admin\/orders"/g) ?? []).length >= 4);
check("outstanding -> unpaid filter", page.includes('href="/admin/orders?unpaid=1"'));
check("confirmation -> awaiting filter",
  page.includes('href="/admin/orders?status=pending_confirmation"'));
check("delivery -> shipped filter", page.includes('href="/admin/orders?status=shipped"'));
check("follow-up -> anchor + section id",
  page.includes('href="#follow-up"') && page.includes('id="follow-up"'));
check("missing copy -> smart-admin review",
  page.includes('href="/admin/smart-admin"'));
check("tappable affordance (hover + arrow)",
  page.includes("hover:border-[#35B26F]") && page.includes("←"));

// --- Orders page honors ?unpaid=1 with same definition ---
check("orders reads unpaid param", table.includes('searchParams.get("unpaid") === "1"'));
check("orders unpaid filter matches definition",
  table.includes('fs === "cancelled" || fs === "returned" || isOrderPaid(order)'));
check("unpaid filter clearable + URL-mirrored",
  table.includes("إلغاء الفلتر") && table.includes('params.set("unpaid", "1")'));

// --- Delta rendering: colors + labels ---
check("cancellation up is bad (goodWhenUp false)",
  page.includes("goodWhenUp={false}"));
check("delta labels per period",
  page.includes("عن امبارح") && page.includes("عن الـ30 يوم اللي قبلهم"));
check("new badge instead of fake %", page.includes("جديد {periodLabel}"));

// --- Chart speaks ---
check("bar tooltip on hover/focus with date+orders+EGP",
  page.includes("group-hover:block") && page.includes("group-focus:block") &&
  page.includes("طلب ·"));
check("average dashed line + label",
  page.includes("border-dashed") && page.includes("متوسط اليوم"));

// --- Visual lists ---
check("bar rows proportional", page.includes("function BarRow") &&
  page.includes("ratio * 100"));
check("top products + governorates + status use BarRow",
  (page.match(/<BarRow/g) ?? []).length >= 3);
check("status rows link to filtered orders",
  page.includes("href={`/admin/orders?status=${status}`}"));

console.log(`zoma-dashboard-actions: ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
