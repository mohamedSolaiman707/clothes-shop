// ZOMA orders quick-actions checks —
// run: node scripts/test-zoma-orders-quick-actions.mjs
// Mo approved 2026-12-28 («تمام نبدأ بيهم»): instant search +
// one-tap row actions on /admin/orders, instead of opening
// «التفاصيل» for every daily step.
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");
const search = read("lib/orders-search.ts");
const quick = read("lib/order-quick-actions.ts");
const table = read("app/(admin)/admin/orders/_components/table-orders.tsx");
const listApi = read("app/api/orders/route.ts");
const exportApi = read("app/api/admin/orders/export/route.ts");
const patchApi = read("app/api/orders/[id]/route.ts");

let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) pass++;
  else { fail++; console.log("FAIL", name); }
}

// --- Instant search: one shared server-side definition ---
check("search folds Arabic-Indic digits",
  search.includes("٠١٢٣٤٥٦٧٨٩") && search.includes("normalizeOrdersSearchQuery"));
check("search matches order number partial insensitive",
  search.includes("{ orderNumber: contains(query) }") &&
  search.includes('mode: "insensitive"'));
check("search matches customer name partial",
  search.includes("{ customerName: contains(query) }"));
check("search matches both phone fields",
  search.includes("{ customerPhone: contains(variant) }") &&
  search.includes("{ phone: contains(variant) }"));
check("phone variants cover +20 / 0020 / no-zero spellings",
  search.includes('digits.startsWith("0020")') &&
  search.includes('digits.startsWith("20")') &&
  search.includes('`0${digits.slice(2)}`') &&
  search.includes('`0${digits}`'));
check("empty query = no filter",
  search.includes("if (!query) return undefined;"));
check("list API ANDs search with date range server-side",
  listApi.includes("buildOrdersSearchWhere(searchParams.get(\"q\"))") &&
  listApi.includes("const and: Prisma.OrderWhereInput[]") &&
  listApi.includes("{ AND: and }"));
check("export respects same ?q= search",
  exportApi.includes("buildOrdersSearchWhere(searchParams.get(\"q\"))"));
check("list API stays admin-only",
  listApi.includes("requireAdmin()"));

// --- Search UI: debounced, clearable, URL-mirrored ---
check("search input debounced 300ms",
  table.includes("setTimeout(") && table.includes("setSearchQuery(searchInput.trim())") &&
  table.includes("      300\n"));
check("search sent to server as ?q=",
  table.includes('params.set("q", searchQuery)'));
check("query key includes search (counts/pagination follow)",
  table.includes('queryKey: ["orders", dateFrom, dateTo, searchQuery]'));
check("search mirrored in URL",
  table.includes('params.set("q", searchQuery)') &&
  table.includes('searchParams.get("q")'));
check("search field full width on mobile",
  table.includes("relative mb-4 w-full max-w-xl") &&
  table.includes("h-11 w-full rounded-full"));
check("clear search button",
  table.includes('aria-label="مسح البحث"') &&
  table.includes('onClick={() => setSearchInput("")}'));
check("Arabic empty-result state with clear action",
  table.includes("لا توجد طلبات مطابقة لبحثك") &&
  table.includes("مسح البحث وعرض كل الطلبات"));
check("export link carries search",
  table.includes("&q=${encodeURIComponent(searchQuery)}"));

// --- Quick advance: forward-only state machine, terminal = none ---
check("next status chain pending->preparing->shipped->delivered",
  quick.includes('case "pending_confirmation":\n      return "preparing";') &&
  quick.includes('case "preparing":\n      return "shipped";') &&
  quick.includes('case "shipped":\n      return "delivered";'));
check("terminal states have no advance",
  quick.includes("default:\n      return null; // delivered / cancelled / returned"));
check("legacy payment states map before advancing",
  quick.includes("switch (fulfillmentStatus(status))"));
check("advance labels are action verbs, never state names",
  quick.includes('pending_confirmation: "بدء التجهيز"') &&
  quick.includes('preparing: "شحن الطلب"') &&
  quick.includes('shipped: "تأكيد التوصيل"') &&
  !quick.includes('preparing: "تم الشحن"'));
check("no one-tap cancel in the row",
  !table.includes("quickAdvance") || !/onClick=\{\(\) => quickAdvance\(order\)\}[\s\S]{0,200}cancelled/.test(table));
check("advance reuses same PATCH endpoint as details",
  (table.match(/axios\.patch\(`\/api\/orders\/\$\{order\.id\}`/g) || []).length >= 2 &&
  table.includes("{ status: next }"));
check("PATCH endpoint stays admin-only with fulfillment validation",
  patchApi.includes("requireAdmin()") &&
  patchApi.includes("isFulfillmentStatus(status)"));
check("optimistic in-place update",
  table.includes("setQueriesData<Order[]>") &&
  table.includes("{ ...o, status: next"));
check("error restores snapshot + toasts",
  table.includes("getQueriesData<Order[]>") &&
  table.includes("queryClient.setQueryData(key, value)") &&
  table.includes("الطلب فضل زي ما هو"));
check("double-tap guard while in flight",
  table.includes("if (!next || advancingId) return;") &&
  table.includes("disabled={advancingId === order.id}"));
check("success highlight fades, counts refresh via invalidate",
  table.includes('"#ecfdf5"') &&
  table.includes('transition: "background-color 0.6s ease"') &&
  table.includes('invalidateQueries({ queryKey: ["orders"] })'));
check("advance button only when next exists",
  table.includes("{nextStatus ? ("));

// --- WhatsApp quick action: prefilled, honest, editable ---
check("whatsapp digits normalize 01x -> 201x",
  quick.includes('if (digits.startsWith("0")) return `20${digits.slice(1)}`;'));
check("whatsapp message per status with order number",
  quick.includes("بنأكد طلبك رقم ${number}") &&
  quick.includes("قيد التجهيز") &&
  quick.includes("اتشحن وفي الطريق ليكي"));
check("COD line only when cod and not collected",
  quick.includes('order.paymentMethod !== "online" && !order.isPaid'));
check("wa.me prefill is editable text param",
  quick.includes("https://wa.me/${digits}?text=${encodeURIComponent("));
check("row whatsapp button opens new tab",
  table.includes("whatsAppOrderHref({") &&
  table.includes('target="_blank"'));

// --- Mobile tap targets + details untouched ---
check("quick actions min 40px tap targets, stacked",
  table.includes("min-w-[132px]") &&
  (table.match(/min-h-10/g) || []).length >= 3);
check("details button kept",
  table.includes('expanded ? "إخفاء" : "التفاصيل"'));

console.log(`zoma-orders-quick-actions: ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
