import { NextResponse } from "next/server";
import { clerkClient } from "@clerk/nextjs/server";
import { requireAdmin } from "@/lib/admin";

// Phase 4: every method here is admin-only. The role change (PUT) writes
// Clerk *publicMetadata* through the backend client — the previous
// version wrote unsafeMetadata (which the user can edit themselves, so
// it proved nothing) and had no authorization check at all.

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  try {
    // Clerk v6: clerkClient() is async (Core 3 server helpers).
    const client = await clerkClient();
    const user = await client.users.deleteUser(id);
    return NextResponse.json({ user });
  } catch (error) {
    return NextResponse.json({ error: "Error deleting task" }, { status: 500 });
  }
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  const { isAdmin } = await req.json();

  const admin = isAdmin === "Admin" ? true : false;

  try {
    const client = await clerkClient();
    const user = await client.users.getUser(id);

    if (user) {
      // Grant/revoke admin by writing publicMetadata — only the backend
      // (or the Clerk Dashboard) can do this; the user themselves cannot.
      await client.users.updateUserMetadata(id, {
        publicMetadata: {
          isAdmin: admin,
        },
      });
    }
    return NextResponse.json({ user });
  } catch (error) {
    console.error("Error updating user:", error);
    return NextResponse.json(
      { success: false, error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  try {
    const client = await clerkClient();
    const user = await client.users.getUser(id);

    return NextResponse.json({ user });
  } catch (error) {
    console.error("Error getting users:", error);
    return NextResponse.json(
      { success: false, error: "Internal Server Error" },
      { status: 500 }
    );
  }
}
