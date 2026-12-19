// Import-auth guards: session-expired vs not-admin classification,
// Arabic errors, server fallback lookup, client refresh+retry once.
import { readFileSync } from "node:fs";
let pass = 0, fail = 0;
const ok = (n, c) => { c ? pass++ : (fail++, console.log("FAIL", n)); };
const read = (f) => readFileSync(f, "utf8");

// Execute the pure classification logic by stripping its TS annotations.
const src = read("lib/admin-auth.ts")
  .replace(/export type AdminAuthState[\s\S]*?;\n/, "")
  .replace(/: boolean/g, "")
  .replace(/\(metadata: unknown\)/g, "(metadata)")
  .replace(/as \{ isAdmin\?: unknown \}/g, "")
  .replace(/input: \{\s*userId: string \| null \| undefined;\s*metadata: unknown;\s*\}/g, "input")
  .replace(/\): AdminAuthState/g, ")")
  .replace(/ as const/g, "")
  .replace(/export /g, "");
const { classifyAdminAuth, isAdminMetadata, ADMIN_AUTH_ERRORS } =
  new Function(`${src}; return { classifyAdminAuth, isAdminMetadata, ADMIN_AUTH_ERRORS };`)();

ok("admin boolean true", classifyAdminAuth({ userId: "u1", metadata: { isAdmin: true } }).status === "admin");
ok("admin string true (dashboard JSON)", classifyAdminAuth({ userId: "u1", metadata: { isAdmin: "true" } }).status === "admin");
ok("no session = session_expired", classifyAdminAuth({ userId: null, metadata: { isAdmin: true } }).status === "session_expired");
ok("undefined session = session_expired", classifyAdminAuth({ userId: undefined, metadata: undefined }).status === "session_expired");
ok("signed-in non-admin = not_admin", classifyAdminAuth({ userId: "u2", metadata: {} }).status === "not_admin");
ok("isAdmin false = not_admin", classifyAdminAuth({ userId: "u2", metadata: { isAdmin: false } }).status === "not_admin");
ok("isAdmin junk = not_admin", classifyAdminAuth({ userId: "u2", metadata: { isAdmin: "Admin" } }).status === "not_admin");
ok("metadata null safe", isAdminMetadata(null) === false && isAdminMetadata(undefined) === false);
ok("401 Arabic session", ADMIN_AUTH_ERRORS.session_expired.status === 401 && ADMIN_AUTH_ERRORS.session_expired.error.includes("انتهت جلسة"));
ok("403 Arabic not-admin", ADMIN_AUTH_ERRORS.not_admin.status === 403 && ADMIN_AUTH_ERRORS.not_admin.error.includes("مش أدمن"));

const admin = read("lib/admin.ts");
ok("no bare Unauthorized", !admin.includes("error: " + String.fromCharCode(34) + "Unauthorized"));
ok("fallback auth+clerkClient lookup", admin.includes("await auth()") && admin.includes("client.users.getUser(userId)"));
ok("requireAdmin Arabic codes", admin.includes("ADMIN_AUTH_ERRORS[state.status]"));
ok("publicMetadata only", !admin.includes("unsafeMetadata") || admin.includes("unsafeMetadata is no longer"));

const page = read("app/(admin)/admin/products/import/page.tsx");
ok("client refresh skipCache", page.includes("getToken({ skipCache: true })"));
ok("retry once on 401", page.includes("error?.response?.status !== 401") && page.includes("await refreshSession();"));
ok("preview/commit via postAdmin", page.includes('postAdmin<{ preview: EasyPreview }>') && page.includes('postAdmin<{ result: EasyResult }>'));
ok("upload-url via postAdmin (auth not swallowed)", page.includes('postAdmin<{ uploadUrl: string; key: string }>'));
ok("refresh after compression", page.indexOf("await refreshSession();") < page.indexOf("key = await uploadZipDirect(prepared)"));

console.log(`import-auth: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
