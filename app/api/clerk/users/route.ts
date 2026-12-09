import { NextResponse } from "next/server";
import { clerkClient } from "@clerk/nextjs";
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
    const user = await clerkClient.users.createUser({
      username: userName,
      emailAddress: [email],
      password: password,
      publicMetadata: {
        isAdmin: admin,
      },
    });

    return NextResponse.json({ user });
  } catch (error) {
    return NextResponse.json({ error: "Error creating user", status: 500 });
  }
}

export async function GET(req: Request) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  try {
    const user: any = await clerkClient.users.getUserList();

    return NextResponse.json({ user });
  } catch (error) {
    console.error("Error getting users:", error);
    return NextResponse.json({
      success: false,
      error: "Internal Server Error",
    });
  }
}
