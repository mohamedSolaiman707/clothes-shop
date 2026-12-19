// Pure admin-authorization logic (no Clerk/Next imports, so it can be
// unit-tested with mocked Clerk responses). Authorization is based on
// Clerk *public* metadata only — server-set, never browser-writable.
//
// Deep import-auth fix: the previous guard started from currentUser(),
// which collapses several different failures into null (no session,
// expired token, Backend API error, secret/instance mismatch), then
// reported every one of them as "session expired". The guard now starts
// from auth() (userId + session claims from the verified JWT), falls
// back to an authoritative Backend API user lookup, and keeps the
// failure reasons distinct so the UI/log can say what actually broke.

export type AdminAuthReason =
  | "claims_admin"
  | "lookup_admin"
  | "no_user_id"
  | "not_admin"
  | "clerk_lookup_failed"
  | "auth_error";

export type AdminAuthState =
  | { status: "admin"; reason: "claims_admin" | "lookup_admin" }
  | { status: "session_expired"; reason: "no_user_id" }
  | { status: "not_admin"; reason: "not_admin" }
  | {
      status: "clerk_unavailable";
      reason: "clerk_lookup_failed" | "auth_error";
    };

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
 * publicMetadata is NOT in the session JWT by default. It only appears
 * in sessionClaims when the Clerk Dashboard session-token customization
 * adds it (e.g. { "metadata": "{{user.public_metadata}}" }). Accept the
 * common shapes so that optional dashboard config becomes a fast path,
 * while its absence simply falls through to the Backend API lookup —
 * never to a denial.
 */
export function claimsMetadata(sessionClaims: unknown): unknown {
  if (!sessionClaims || typeof sessionClaims !== "object") return undefined;
  const claims = sessionClaims as Record<string, unknown>;
  if (claims.metadata && typeof claims.metadata === "object") {
    return claims.metadata;
  }
  if (claims.publicMetadata && typeof claims.publicMetadata === "object") {
    return claims.publicMetadata;
  }
  if (claims.public_metadata && typeof claims.public_metadata === "object") {
    return claims.public_metadata;
  }
  if ("isAdmin" in claims) return { isAdmin: claims.isAdmin };
  return undefined;
}

export function classifyAdminAuth(input: {
  userId: string | null | undefined;
  metadata: unknown;
}): AdminAuthState {
  if (!input.userId) return { status: "session_expired", reason: "no_user_id" };
  return isAdminMetadata(input.metadata)
    ? { status: "admin", reason: "lookup_admin" }
    : { status: "not_admin", reason: "not_admin" };
}

/**
 * Resolve admin state from auth() output plus an injected Backend API
 * metadata lookup (mocked in tests, clerkClient in production).
 * - No userId in the verified JWT -> genuinely no/expired session (401).
 * - isAdmin in session claims -> admin fast path, no network call.
 * - Otherwise the Backend API user record is authoritative: its
 *   publicMetadata decides admin (200) vs not-admin (403).
 * - A lookup failure is NOT a session expiry: it is reported as
 *   clerk_unavailable (503) so nobody is sent to re-login for a
 *   server/config problem (e.g. secret key from another instance).
 */
export async function resolveAdminAuth(input: {
  userId: string | null | undefined;
  sessionClaims?: unknown;
  fetchMetadata: (userId: string) => Promise<unknown>;
}): Promise<AdminAuthState> {
  if (!input.userId) return { status: "session_expired", reason: "no_user_id" };
  if (isAdminMetadata(claimsMetadata(input.sessionClaims))) {
    return { status: "admin", reason: "claims_admin" };
  }
  try {
    const metadata = await input.fetchMetadata(input.userId);
    return isAdminMetadata(metadata)
      ? { status: "admin", reason: "lookup_admin" }
      : { status: "not_admin", reason: "not_admin" };
  } catch {
    return { status: "clerk_unavailable", reason: "clerk_lookup_failed" };
  }
}

/**
 * Per-user 60s cache for Backend API user lookups: admin pages fire many
 * guarded calls, and each uncached lookup is a network round trip.
 * Concurrent calls share one promise; failures are evicted immediately
 * so a transient Clerk error never sticks for a minute. A metadata
 * change (grant/revoke) takes effect within the TTL.
 */
export function createUserLookupCache<T>(
  ttlMs: number,
  now: () => number = Date.now
) {
  const entries = new Map<string, { expiresAt: number; promise: Promise<T> }>();
  return {
    get(userId: string, loader: () => Promise<T>): Promise<T> {
      const hit = entries.get(userId);
      if (hit && hit.expiresAt > now()) return hit.promise;
      const promise = loader();
      entries.set(userId, { expiresAt: now() + ttlMs, promise });
      promise.catch(() => {
        if (entries.get(userId)?.promise === promise) entries.delete(userId);
      });
      return promise;
    },
    clear() {
      entries.clear();
    },
  };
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
  clerk_unavailable: {
    status: 503,
    code: "clerk_unavailable",
    error:
      "تعذر التحقق من صلاحية الأدمن دلوقتي — استنى لحظات وحاول مرة أخرى، ولو اتكررت راجع إعدادات Clerk",
  },
} as const;
