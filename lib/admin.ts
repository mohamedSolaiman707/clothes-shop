import { auth, clerkClient } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

import {
  ADMIN_AUTH_ERRORS,
  claimsMetadata,
  createUserLookupCache,
  isAdminMetadata,
  resolveAdminAuth,
  type AdminAuthReason,
  type AdminAuthState,
} from "@/lib/admin-auth";

// Phase 4: admin authorization is based on Clerk *public* metadata.
// publicMetadata can only be written from the Clerk Dashboard or through
// the backend API — never from the browser. unsafeMetadata is
// user-writable and is never consulted for authorization.
//
// Deep import-auth fix (after phase-import-auth-fix still failed live):
// the old guard started from currentUser(), which returns null for
// several different failures — no session, expired token, Backend API
// error, secret key / instance mismatch — and every one was reported
// to Mo as "session expired" while the admin sidebar still looked
// signed in. The guard is now authoritative and explicit:
//   1. auth() reads userId + sessionClaims from the verified JWT
//      (middleware matcher already covers /api/*). No userId is the
//      only genuine session-expired case.
//   2. isAdmin in session claims (only present when the Clerk
//      Dashboard session token is customized with public_metadata)
//      is a fast path; its absence never denies.
//   3. Otherwise clerkClient().users.getUser(userId) is authoritative
//      for publicMetadata.isAdmin, cached 60s per user.
//   4. A Backend API failure is clerk_unavailable (503), never a fake
//      session expiry. Reason codes are logged server-side with no
//      PII (no user id, email, or token) so Vercel logs can tell
//      no_user_id / not_admin / clerk_lookup_failed apart.

type ClerkUser = Awaited<
  ReturnType<Awaited<ReturnType<typeof clerkClient>>["users"]["getUser"]>
>;

type AdminCheck = {
  state: AdminAuthState;
  user: ClerkUser | null;
};

// Module-level cache survives across requests on a warm serverless
// instance; globalThis keeps one cache across dev HMR reloads.
const globalForAdmin = globalThis as typeof globalThis & {
  __adminUserCache?: ReturnType<typeof createUserLookupCache<ClerkUser>>;
};
const userCache =
  globalForAdmin.__adminUserCache ??
  (globalForAdmin.__adminUserCache = createUserLookupCache<ClerkUser>(60_000));

function logReason(reason: AdminAuthReason, error?: unknown) {
  if (reason === "claims_admin" || reason === "lookup_admin") return;
  const status =
    error && typeof error === "object" && "status" in error
      ? Number((error as { status?: unknown }).status) || undefined
      : undefined;
  console.warn(
    `[ADMIN_AUTH] reason=${reason}${status ? ` clerk_status=${status}` : ""}`
  );
}

async function fetchUser(userId: string): Promise<ClerkUser> {
  return userCache.get(userId, async () => {
    const client = await clerkClient();
    return client.users.getUser(userId);
  });
}

async function checkAdmin(): Promise<AdminCheck> {
  let userId: string | null;
  let sessionClaims: unknown;
  try {
    const authState = await auth();
    userId = authState.userId;
    sessionClaims = authState.sessionClaims;
  } catch (error) {
    // Middleware not running / signature failure: a config problem,
    // not an expired session.
    logReason("auth_error", error);
    return {
      state: { status: "clerk_unavailable", reason: "auth_error" },
      user: null,
    };
  }

  if (!userId) {
    logReason("no_user_id");
    return {
      state: { status: "session_expired", reason: "no_user_id" },
      user: null,
    };
  }

  // Claims fast path: still fetch (cached) the full user for callers
  // that need it, but a Backend API hiccup must not demote a JWT that
  // already proves isAdmin.
  if (isAdminMetadata(claimsMetadata(sessionClaims))) {
    const user = await fetchUser(userId).catch(() => null);
    return {
      state: { status: "admin", reason: "claims_admin" },
      user:
        user ??
        ({ id: userId, publicMetadata: { isAdmin: true } } as unknown as ClerkUser),
    };
  }

  let fetched: ClerkUser | null = null;
  let lookupError: unknown;
  const state = await resolveAdminAuth({
    userId,
    sessionClaims,
    fetchMetadata: async (id) => {
      try {
        fetched = await fetchUser(id);
        return fetched.publicMetadata;
      } catch (error) {
        lookupError = error;
        throw error;
      }
    },
  });
  logReason(state.reason, lookupError);
  return {
    state,
    user: state.status === "admin" ? fetched : null,
  };
}

/** The signed-in Clerk user when (and only when) they are an admin. */
export async function getAdminUser() {
  const { state, user } = await checkAdmin();
  return state.status === "admin" ? user : null;
}

export async function isAdmin(): Promise<boolean> {
  return (await getAdminUser()) !== null;
}

export { isAdminMetadata };

/**
 * Guard for admin API route handlers: returns an Arabic 401/403/503
 * response when the caller is not an admin, or null to proceed.
 *
 *   const unauthorized = await requireAdmin();
 *   if (unauthorized) return unauthorized;
 */
export async function requireAdmin(): Promise<NextResponse | null> {
  const { state } = await checkAdmin();
  if (state.status === "admin") return null;
  const { status, code, error } = ADMIN_AUTH_ERRORS[state.status];
  return NextResponse.json({ error, code, reason: state.reason }, { status });
}
