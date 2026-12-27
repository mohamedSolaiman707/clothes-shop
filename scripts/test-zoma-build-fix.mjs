// ZOMA build-fix checks — run: node scripts/test-zoma-build-fix.mjs
// 2026-12-28: Mo's real `npm run build` failed in the CSV export
// route — a hand-rolled where-type mirror allowed
// `AND: Array<OrdersSearchWhere | undefined>`, and undefined is not
// assignable to Prisma's OrderWhereInput. It slipped through here
// because the local generated Prisma client is stale (no
// OrderWhereInput at all), masking real type errors. Rule now:
// order filters are typed as the real Prisma.OrderWhereInput and
// AND arrays hold defined filters only — never structural mirrors.
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");
const search = read("lib/orders-search.ts");
const listApi = read("app/api/orders/route.ts");
const exportApi = read("app/api/admin/orders/export/route.ts");
const analyticsServer = read("lib/analytics-server.ts");

let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) pass++;
  else { fail++; console.log("FAIL", name); }
}

check("search where is the real Prisma type, not a mirror",
  search.includes('import type { Prisma } from "@prisma/client"') &&
  search.includes("export type OrdersSearchWhere = Prisma.OrderWhereInput") &&
  !search.includes("Array<Record<string,"));
check("search OR entries typed as OrderWhereInput[]",
  search.includes("const or: Prisma.OrderWhereInput[]"));
check("export route where typed as Prisma.OrderWhereInput",
  exportApi.includes("const where: Prisma.OrderWhereInput = {}") &&
  !exportApi.includes("Array<ReturnType<typeof buildOrdersSearchWhere>>"));
check("export route AND only set when search defined",
  exportApi.includes("if (searchWhere) where.AND = [searchWhere]"));
check("list route AND holds defined filters only, real type",
  listApi.includes("const and: Prisma.OrderWhereInput[]") &&
  listApi.includes("...(searchWhere ? [searchWhere] : [])") &&
  listApi.includes("const where: Prisma.OrderWhereInput | undefined"));
check("no blanket as-any cast in the fixed files",
  ![search, listApi, exportApi].some((src) => src.includes("as any")));
check("dashboard queries use inline literal wheres (contextually typed)",
  analyticsServer.includes('status: { notIn: ["cancelled", "returned", "paid"] }') &&
  analyticsServer.includes("where: { createdAt: { gte: prevRange.start, lt: prevRange.end } }"));

console.log(`zoma-build-fix: ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
