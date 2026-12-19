// Pure admin-authorization classification (no Clerk/Next imports, so it
// can be unit-tested directly). Authorization is based on Clerk *public*
// metadata only — server-set, never browser-writable.

export type AdminAuthState =
  | { status: "admin" }
  | { status: "session_expired" }
  | { status: "not_admin" };

/**
 * publicMetadata.isAdmin must be boolean true. The string "true" is also
 * accepted because public metadata is sometimes typed by hand as JSON in
 * the Clerk Dashboard; it is still server-set only, so accepting it does
 * not open a client-side escalation path. Anything else is not admin.
 */
export function isAdminMetadata(metadata: unknown): boolean {
  if (!metadata || typeof metadata !== "object") return false;
  const value = (metadata as { isAdmin?: unknown }).isAdmin;
  return value === true || value === "true";
}

/**
 * Distinguish "no/expired session" (401, re-login fixes it) from
 * "signed in but not an admin" (403, re-login will not help) so the UI
 * can tell the user what to actually do instead of a bare "Unauthorized".
 */
export function classifyAdminAuth(input: {
  userId: string | null | undefined;
  metadata: unknown;
}): AdminAuthState {
  if (!input.userId) return { status: "session_expired" };
  return isAdminMetadata(input.metadata)
    ? { status: "admin" }
    : { status: "not_admin" };
}

export const ADMIN_AUTH_ERRORS = {
  session_expired: {
    status: 401,
    code: "session_expired",
    error:
      "انتهت جلسة تسجيل الدخول — سجّل دخولك تاني من نفس الحساب وحاول مرة أخرى",
  },
  not_admin: {
    status: 403,
    code: "not_admin",
    error:
      "الحساب المسجّل دخوله مش أدمن — سجّل دخولك بحساب الأدمن وحاول مرة أخرى",
  },
} as const;
