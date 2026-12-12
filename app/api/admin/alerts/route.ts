import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { getAdminAlertCount } from "@/lib/analytics-server";

// Admin analytics phase: sidebar badge count (pending-old +
// shipped-old + low-stock + featured-out-of-stock), same rules as
// the dashboard alerts section.
export async function GET() {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  const count = await getAdminAlertCount();
  return NextResponse.json({ count });
}
