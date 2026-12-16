import { NextResponse } from "next/server";
import { clerkClient } from "@clerk/nextjs/server";
import { requireAdmin } from "@/lib/admin";

// Phase 4: user management is admin-only, and the admin flag lives in
// Clerk publicMetadata (writable only from the dashboard / backend API).
// Previously creation wrote unsafeMetadata (user-writable — meaningless
// as a permission) and the GET list had no authorization check at all.

export async function POST(req: Request) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  try {
    const { email, password, isAdmin, userName } = await req.json();

    const admin = isAdmin === "Admin" ? true : false;
    // Clerk v6: clerkClient() is async (Core 3 server helpers).
    const client = await clerkClient();
    const user = await client.users.createUser({
      username: userName,
      emailAddress: [email],
      password: password,
      publicMetadata: {
        isAdmin: admin,
      },
    });

    return NextResponse.json({ user });
  } catch (error) {
    return NextResponse.json({ error: "Error creating user" }, { status: 500 });
  }
}

export async function GET(req: Request) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  try {
    // Clerk v6: getUserList returns a paginated { data, totalCount }
    // response; unwrap data so the admin UI keeps receiving the plain
    // user array it always has.
    const client = await clerkClient();
    const { data: user } = await client.users.getUserList();

    return NextResponse.json({ user });
  } catch (error) {
    console.error("Error getting users:", error);
    return NextResponse.json(
      { success: false, error: "Internal Server Error" },
      { status: 500 }
    );
  }
}
