// Import-auth deep guards: authoritative auth() -> claims fast path ->
// Backend API lookup matrix (mocked), distinct reason codes, 60s user
// cache, Arabic 401/403/503, client fresh Bearer token + retry once.
import { readFileSync } from "node:fs";
import ts from "typescript";
let pass = 0, fail = 0;
const ok = (n, c) => { c ? pass++ : (fail++, console.log("FAIL", n)); };
const read = (f) => readFileSync(f, "utf8");

const js = ts.transpileModule(read("lib/admin-auth.ts"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const mod = { exports: {} };
new Function("module", "exports", js)(mod, mod.exports);
const {
  classifyAdminAuth, isAdminMetadata, claimsMetadata,
  resolveAdminAuth, createUserLookupCache, ADMIN_AUTH_ERRORS,
} = mod.exports;

ok("admin boolean true", isAdminMetadata({ isAdmin: true }));
ok("admin string true (dashboard JSON)", isAdminMetadata({ isAdmin: "true" }));
ok("isAdmin junk rejected", !isAdminMetadata({ isAdmin: "Admin" }) && !isAdminMetadata(null));
ok("claims metadata shape", claimsMetadata({ metadata: { isAdmin: true } })?.isAdmin === true);
ok("claims public_metadata shape", claimsMetadata({ public_metadata: { isAdmin: true } })?.isAdmin === true);
ok("claims absent by default", claimsMetadata({ sub: "u1" }) === undefined && claimsMetadata(null) === undefined);
ok("classify no session", classifyAdminAuth({ userId: null, metadata: { isAdmin: true } }).reason === "no_user_id");

const neverFetch = async () => { throw new Error("must not fetch"); };
let s = await resolveAdminAuth({ userId: null, sessionClaims: { metadata: { isAdmin: true } }, fetchMetadata: neverFetch });
ok("no userId = session_expired/no_user_id", s.status === "session_expired" && s.reason === "no_user_id");

s = await resolveAdminAuth({ userId: "u1", sessionClaims: { metadata: { isAdmin: true } }, fetchMetadata: neverFetch });
ok("claims admin fast path, no lookup", s.status === "admin" && s.reason === "claims_admin");

s = await resolveAdminAuth({ userId: "u1", sessionClaims: {}, fetchMetadata: async () => ({ isAdmin: true }) });
ok("lookup admin (metadata not in JWT)", s.status === "admin" && s.reason === "lookup_admin");

s = await resolveAdminAuth({ userId: "u2", sessionClaims: {}, fetchMetadata: async () => ({}) });
ok("lookup not admin = 403 reason", s.status === "not_admin" && s.reason === "not_admin");

s = await resolveAdminAuth({ userId: "u1", sessionClaims: {}, fetchMetadata: async () => { throw Object.assign(new Error("clerk down"), { status: 500 }); } });
ok("lookup failure = clerk_unavailable, NOT session expired", s.status === "clerk_unavailable" && s.reason === "clerk_lookup_failed");

s = await resolveAdminAuth({ userId: "u1", sessionClaims: { metadata: { isAdmin: false } }, fetchMetadata: async () => ({ isAdmin: true }) });
ok("stale claims false still resolved by lookup", s.status === "admin" && s.reason === "lookup_admin");

let clock = 1_000_000, loads = 0;
const cache = createUserLookupCache(60_000, () => clock);
const loader = async () => { loads++; return { id: "u1" }; };
await cache.get("u1", loader); await cache.get("u1", loader);
ok("cache hit within 60s", loads === 1);
clock += 61_000;
await cache.get("u1", loader);
ok("cache expires after 60s", loads === 2);
let failLoads = 0;
const flaky = async () => { failLoads++; if (failLoads === 1) throw new Error("boom"); return { id: "u2" }; };
await cache.get("u2", flaky).catch(() => null);
const recovered = await cache.get("u2", flaky);
ok("failed lookup evicted, retry succeeds", recovered.id === "u2" && failLoads === 2);
const [a, b] = await Promise.all([cache.get("u3", loader), cache.get("u3", loader)]);
ok("concurrent calls share one load", a === b && loads === 3);

ok("401 Arabic session", ADMIN_AUTH_ERRORS.session_expired.status === 401 && ADMIN_AUTH_ERRORS.session_expired.error.includes("انتهت جلسة"));
ok("403 Arabic not-admin", ADMIN_AUTH_ERRORS.not_admin.status === 403 && ADMIN_AUTH_ERRORS.not_admin.error.includes("مش أدمن"));
ok("503 Arabic clerk unavailable", ADMIN_AUTH_ERRORS.clerk_unavailable.status === 503 && ADMIN_AUTH_ERRORS.clerk_unavailable.error.includes("تعذر التحقق"));

const admin = read("lib/admin.ts");
ok("guard starts from auth(), no currentUser", admin.includes("await auth()") && !admin.includes("currentUser }") && !admin.includes("await currentUser"));
ok("authoritative clerkClient getUser", admin.includes("client.users.getUser(userId)"));
ok("60s user cache", admin.includes("createUserLookupCache<ClerkUser>(60_000)"));
ok("reason codes logged", admin.includes("[ADMIN_AUTH] reason="));
ok("no bare Unauthorized", !admin.includes('error: "Unauthorized"'));

const mw = read("middleware.ts");
ok("middleware covers api routes", mw.includes('"/(api|trpc)(.*)"'));
const layout = read("app/layout.tsx");
// Perf phase 1: provider lives in providers/clerk-provider.tsx
// (lazy localization); default env naming still applies there.
// Perf phase 3: root layout mounts ClerkGate, which dynamic-
// imports that provider only when Clerk is needed.
const clerkProvider = read("providers/clerk-provider.tsx");
ok("ClerkProvider default env naming", layout.includes("<ClerkGate") && clerkProvider.includes("<ClerkProvider") && !clerkProvider.includes("publishableKey="));

const page = read("app/(admin)/admin/products/import/page.tsx");
ok("fresh token skipCache", page.includes("getToken({ skipCache: true })"));
ok("explicit Bearer header", page.includes("Authorization: `Bearer ${token}`"));
ok("retry once on 401", page.includes("error?.response?.status !== 401"));
ok("preview/commit via postAdmin", page.includes('postAdmin<{ preview: EasyPreview }>') && page.includes('postAdmin<{ result: EasyResult }>'));
ok("upload-url via postAdmin (auth not swallowed)", page.includes('postAdmin<{ uploadUrl: string; key: string }>'));

console.log(`import-auth: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
