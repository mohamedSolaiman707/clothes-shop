import { currentUser } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

// Phase 4: admin authorization is based on Clerk *public* metadata.
// publicMetadata can only be written from the Clerk Dashboard or through
// the backend API — never from the browser. The previous check used
// unsafeMetadata, which any signed-in user could set on their own account
// from the client SDK, i.e. a privilege-escalation hole: any customer
// could make themselves an admin. unsafeMetadata is no longer consulted
// anywhere for authorization.

/** The signed-in Clerk user when (and only when) they are an admin. */
export async function getAdminUser() {
  const user = await currentUser();
  if (!user) return null;
  const metadata = user.publicMetadata as { isAdmin?: unknown } | undefined;
  return metadata?.isAdmin === true ? user : null;
}

export async function isAdmin(): Promise<boolean> {
  return (await getAdminUser()) !== null;
}

/**
 * Guard for admin API route handlers: returns a 401 response when the
 * caller is not an admin, or null when the request may proceed.
 *
 *   const unauthorized = await requireAdmin();
 *   if (unauthorized) return unauthorized;
 */
export async function requireAdmin(): Promise<NextResponse | null> {
  const admin = await getAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return null;
}
