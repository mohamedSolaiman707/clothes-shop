import { db } from "@/lib/db";
import type { OrderStatus } from "@prisma/client";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { ORDER_STATUSES } from "@/lib/order-status";

// Phase 4: change an order's status from the admin orders screen.
// Admin-only; the submitted status is validated against the shared
// OrderStatus list (lib/order-status.ts mirrors the Prisma enum).
// Note: moving an order to "paid" here only records a manual/admin
// confirmation — online payment confirmation still belongs exclusively
// to the verified payment webhook (AGENTS.md rule 4).

export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  const { id } = params;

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

    const data: { status: OrderStatus; isPaid?: boolean } = { status: status as OrderStatus };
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
