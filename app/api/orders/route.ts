import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";

export async function GET(req: Request) {
  // Phase 4: the full orders list (with customer phones/addresses) is
  // admin-only data — previously any signed-in user could read it.
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  try {
    const orders = await db.order.findMany({
      include: {
        orderItems: {
          include: {
            product: true
          }
        }
      },
    });
    return NextResponse.json(orders);
  } catch (error) {
    return NextResponse.json({ error: "Error getting orders.", status: 500 });
  }
}
