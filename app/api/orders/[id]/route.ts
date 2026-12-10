import { db } from "@/lib/db";
import type { OrderStatus } from "@prisma/client";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { ORDER_STATUSES, effectiveOrderStatus } from "@/lib/order-status";
import {
  reservationsFromOrderItems,
  tryDecrementStock,
  releaseStock,
  stockConflictMessage,
} from "@/lib/stock";

// Phase 4: change an order's status from the admin orders screen.
// Admin-only; the submitted status is validated against the shared
// OrderStatus list (lib/order-status.ts mirrors the Prisma enum).
// Note: moving an order to "paid" here only records a manual/admin
// confirmation — online payment confirmation still belongs exclusively
// to the verified payment webhook (AGENTS.md rule 4).
//
// Stock-guard phase: stock follows the status.
// - Moving INTO "cancelled" returns the order's reserved variant stock
//   exactly once (Order.stockRestored guards against double-restore on
//   repeated saves).
// - Moving OUT of "cancelled" back to an active status re-takes the
//   stock with the same conditional atomic guard used at checkout; if
//   the pieces were sold meanwhile, the transition is rejected with 409
//   and the order stays cancelled — the safer failure, since shipping an
//   order whose stock is gone is worse than refusing to reactivate it.

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  try {
    const { status } = await req.json();

    if (!(ORDER_STATUSES as readonly string[]).includes(status)) {
      return NextResponse.json(
        { error: "حالة طلب غير صالحة" },
        { status: 400 }
      );
    }

    const current = await db.order.findUnique({
      where: { id },
      include: { orderItems: true },
    });
    if (!current) {
      return NextResponse.json(
        { error: "الطلب غير موجود" },
        { status: 404 }
      );
    }

    const currentStatus = effectiveOrderStatus(current.status);
    let stockRestored: boolean = current.stockRestored ?? false;
    const reservations = reservationsFromOrderItems(current.orderItems);

    if (status === "cancelled" && !stockRestored) {
      // Return the reserved pieces exactly once.
      await releaseStock(reservations);
      stockRestored = true;
    } else if (
      status !== "cancelled" &&
      currentStatus === "cancelled" &&
      stockRestored
    ) {
      // Reactivating an order whose stock was already returned: take the
      // pieces again, atomically. If any piece is gone, reject.
      const decremented = await tryDecrementStock(reservations);
      if (!decremented.ok) {
        return NextResponse.json(
          {
            error: `لا يمكن إعادة تفعيل الطلب — ${stockConflictMessage(
              decremented.productTitle
            )}`,
          },
          { status: 409 }
        );
      }
      stockRestored = false;
    }

    const data: { status: OrderStatus; isPaid?: boolean; stockRestored: boolean } = {
      status: status as OrderStatus,
      stockRestored,
    };
    if (status === "paid") {
      data.isPaid = true;
    }

    const order = await db.order.update({
      where: { id },
      data,
      include: {
        orderItems: {
          include: {
            product: true,
          },
        },
      },
    });

    return NextResponse.json(order);
  } catch (error) {
    console.error("Error updating order:", error);
    return NextResponse.json(
      { error: "Error updating order." },
      { status: 500 }
    );
  }
}
