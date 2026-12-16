import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";

type GraphData = {
  name: string;
  total: number;
};

export async function GET(req: Request) {
  // Phase 4: dashboard revenue data is admin-only.
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  try {
    const orders = await db.order.findMany({
      include: {
        orderItems: {
          include: {
            product: true,
          },
        },
      },
    });

    const monthlyRevenue: { [key: number]: number } = {};

    for (const order of orders) {
      const month = order.createdAt.getMonth();
      // Checkout COD phase: revenue is the stored merchandise subtotal
      // (shipping excluded). Legacy orders fall back to line snapshots /
      // current product prices times quantity.
      let revenueForOrder = Number(order.subtotal ?? 0);
      if (!revenueForOrder) {
        for (const item of order.orderItems) {
          const unitPrice =
            item.unitPrice && item.unitPrice > 0
              ? item.unitPrice
              : +item.product.price;
          revenueForOrder += unitPrice * (item.quantity ?? 1);
        }
      }

      monthlyRevenue[month] = (monthlyRevenue[month] || 0) + revenueForOrder;
    }

    const graphData: GraphData[] = [
      {
        name: "Jan",
        total: 0,
      },
      {
        name: "Feb",
        total: 0,
      },
      {
        name: "Mar",
        total: 0,
      },
      {
        name: "Apr",
        total: 0,
      },
      {
        name: "May",
        total: 0,
      },
      {
        name: "Jun",
        total: 0,
      },
      {
        name: "Jul",
        total: 0,
      },
      {
        name: "Aug",
        total: 0,
      },
      {
        name: "Sep",
        total: 0,
      },
      {
        name: "Oct",
        total: 0,
      },
      {
        name: "Nov",
        total: 0,
      },
      {
        name: "Dec",
        total: 0,
      },
    ];

    for(const month in monthlyRevenue){
        graphData[parseInt(month)].total = monthlyRevenue[parseInt(month)]
    }

    return NextResponse.json(graphData);
  } catch (error) {
    return NextResponse.json({ error: "Error getting graph data." }, { status: 500 });
  }
}
