import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { parseOrdersDateRange } from "@/lib/orders-date-filter";
import { releaseStalePendingOrders } from "@/lib/order-release-server";

export async function GET(req: Request) {
  // Phase 4: the full orders list (with customer phones/addresses) is
  // admin-only data — previously any signed-in user could read it.
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  // Orders date-filter phase: optional ?from=YYYY-MM-DD&to=YYYY-MM-DD
  // filters server-side on createdAt (inclusive Cairo days, same
  // semantics as the CSV export). Empty = all orders. An inverted or
  // malformed range is a 400 with an Arabic message, never a silent
  // empty list.
  const { searchParams } = new URL(req.url);
  const range = parseOrdersDateRange(
    searchParams.get("from"),
    searchParams.get("to")
  );
  if (!range.ok) {
    return NextResponse.json({ error: range.error }, { status: 400 });
  }

  try {
    // Hardening: lazy auto-release — pending orders older than 48h
    // are cancelled here (stock/coupon returned exactly once) so the
    // list the admin sees is already truthful. Best-effort.
    await releaseStalePendingOrders().catch((error) => {
      console.error(
        JSON.stringify({
          event: "pending_order_sweep_failed",
          error: error instanceof Error ? error.message : String(error),
        })
      );
    });

    const orders = await db.order.findMany({
      where: range.createdAt ? { createdAt: range.createdAt } : undefined,
      include: {
        orderItems: {
          include: {
            product: true
          }
        },
        // Fit Engine: «بدّل المقاس» requests, shown in the expanded
        // order details with approve/reject/done decisions.
        exchangeRequests: { orderBy: { createdAt: "desc" } }
      },
      orderBy: { createdAt: "desc" },
      // Bounded like the CSV export cap; newest first.
      take: 5000,
    });
    return NextResponse.json(orders);
  } catch (error) {
    return NextResponse.json({ error: "Error getting orders." }, { status: 500 });
  }
}
