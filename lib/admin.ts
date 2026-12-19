import { auth, clerkClient, currentUser } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

import {
  ADMIN_AUTH_ERRORS,
  classifyAdminAuth,
  isAdminMetadata,
  type AdminAuthState,
} from "@/lib/admin-auth";

// Phase 4: admin authorization is based on Clerk *public* metadata.
// publicMetadata can only be written from the Clerk Dashboard or through
// the backend API — never from the browser. The previous check used
// unsafeMetadata, which any signed-in user could set on their own account
// from the client SDK, i.e. a privilege-escalation hole: any customer
// could make themselves an admin. unsafeMetadata is no longer consulted
// anywhere for authorization.
//
// Import-auth fix: long browser work (ZIP image compression/upload) can
// outlive the short-lived Clerk session JWT while the admin page still
// looks signed in (sidebar counters are cached client-side), so the
// first import API call came back as a bare English "Unauthorized".
// The guard now (1) falls back to auth() + a Backend API user lookup
// when currentUser() returns null but a session userId is present, and
// (2) distinguishes session-expired (401) from not-an-admin (403) with
// Arabic messages. The import page also refreshes the session and
// retries once on 401.

type AdminCheck = {
  state: AdminAuthState;
  user: Awaited<ReturnType<typeof currentUser>>;
};

async function checkAdmin(): Promise<AdminCheck> {
  const user = await currentUser().catch(() => null);
  if (user) {
    return {
      state: classifyAdminAuth({
        userId: user.id,
        metadata: user.publicMetadata,
      }),
      user,
    };
  }

  // currentUser() can return null on a transient Backend API hiccup or
  // a just-expired session token even though auth() still resolves a
  // userId from the session claims. Verify that user directly before
  // declaring the session expired.
  const { userId } = await auth().catch(() => ({ userId: null }));
  if (!userId) {
    return { state: { status: "session_expired" }, user: null };
  }
  try {
    const client = await clerkClient();
    const fetched = await client.users.getUser(userId);
    const state = classifyAdminAuth({
      userId: fetched.id,
      metadata: fetched.publicMetadata,
    });
    // currentUser()'s return type is the same Clerk User shape; the
    // fetched user is only used for its metadata/id by callers.
    return {
      state,
      user:
        state.status === "admin"
          ? (fetched as NonNullable<Awaited<ReturnType<typeof currentUser>>>)
          : null,
    };
  } catch {
    return { state: { status: "session_expired" }, user: null };
  }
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
 * Guard for admin API route handlers: returns an Arabic 401/403 response
 * when the caller is not an admin, or null when the request may proceed.
 *
 *   const unauthorized = await requireAdmin();
 *   if (unauthorized) return unauthorized;
 */
export async function requireAdmin(): Promise<NextResponse | null> {
  const { state } = await checkAdmin();
  if (state.status === "admin") return null;
  const { status, code, error } = ADMIN_AUTH_ERRORS[state.status];
  return NextResponse.json({ error, code }, { status });
}
