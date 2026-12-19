// Admin-speed guards: caching/invalidation/prefetch/skeleton/import
// progress must not regress silently.
import { readFileSync } from "node:fs";
let pass=0, fail=0;
const ok=(n,c)=>{ c?pass++:(fail++,console.log("FAIL",n)); };
const read=f=>readFileSync(f,"utf8");
const analytics=read("lib/analytics-server.ts");
ok("dashboard cached 45s", analytics.includes('["admin-dashboard-data"]') && analytics.includes("revalidate: 45"));
ok("alerts cached 30s", analytics.includes('["admin-alerts"]') && analytics.includes("revalidate: 30"));
ok("alert dates ISO", analytics.includes("createdAt.toISOString()") && analytics.includes("since.toISOString()"));
const smart=read("lib/smart-admin-server.ts");
ok("smart cached 45s", smart.includes('["admin-smart-data"]'));
ok("smart select not include-all", smart.includes("select: {") && !smart.includes("include: { variants: { include: { size: true } } }"));
ok("smart settings parallel", smart.includes("const [settings, products, items] = await Promise.all"));
const rev=read("lib/revalidate-catalog.ts");
ok("admin tag + catalog invalidates admin", rev.includes("ADMIN_CACHE_TAG") && rev.includes("revalidateTag(ADMIN_CACHE_TAG)"));
for (const f of ["app/api/orders/[id]/route.ts","app/api/admin/reviews/[id]/route.ts","app/api/admin/questions/[id]/route.ts","app/api/admin/smart-admin/route.ts","app/api/admin/recovery/route.ts"])
  ok(`invalidate ${f}`, read(f).includes("revalidateAdmin()"));
const nav=read("app/(admin)/_components/nav-item.tsx");
ok("counters once", nav.includes("counters fetch once per admin session"));
ok("nav prefetch", nav.includes("router.prefetch(route.href)"));
ok("loading skeleton", read("app/(admin)/admin/loading.tsx").includes("aria-busy"));
const page=read("app/(admin)/admin/page.tsx");
ok("smart cards suspense", page.includes("<Suspense") && page.includes("SmartCards"));
const imp=read("app/(admin)/admin/products/import/page.tsx");
ok("import progress+yield", imp.includes("onProgress") && imp.includes("setTimeout(resolve, 0)"));
const schema=read("prisma/schema.prisma");
for (const ix of ["@@index([status, createdAt])","@@index([archivedAt, createdAt])","@@index([stock])"])
  ok(`index ${ix}`, schema.includes(ix));
const rq=read("providers/ReactQueryProvider.tsx");
ok("rq staleTime", rq.includes("staleTime: 20_000") && rq.includes("refetchOnWindowFocus: false"));
console.log(`admin-speed: ${pass} passed, ${fail} failed`);
process.exit(fail?1:0);
