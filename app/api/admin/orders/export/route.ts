import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";
import { toCsv, cairoDayStart } from "@/lib/analytics";
import {
  FULFILLMENT_STATUS_LABELS,
  fulfillmentStatus,
  isFulfillmentStatus,
  isOrderPaid,
  type OrderStatus,
} from "@/lib/order-status";
import { PAYMENT_METHOD_LABELS } from "@/lib/checkout";

// Admin analytics phase: CSV export of filtered orders for shipping
// companies. Arabic headers, UTF-8 BOM (Excel-safe), respects the
// orders page status filter + optional date range (Cairo days).
// COD amount = total still to collect (0 when already paid).

export async function GET(req: Request) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  const { searchParams } = new URL(req.url);
  const statusParam = searchParams.get("status");
  const fromParam = searchParams.get("from");
  const toParam = searchParams.get("to");

  // Typed filter (structural mirror of Prisma's OrderStatus enum) —
  // Record<string, unknown> is rejected by the real Prisma client.
  const where: {
    status?: OrderStatus | { in: OrderStatus[] };
    createdAt?: { gte?: Date; lt?: Date };
  } = {};
  if (statusParam && statusParam !== "all" && isFulfillmentStatus(statusParam)) {
    // Display-status filter: pending_confirmation also matches legacy
    // pending_payment rows, preparing also matches legacy paid rows —
    // same mapping the orders page shows.
    where.status =
      statusParam === "pending_confirmation"
        ? { in: ["pending_confirmation", "pending_payment"] }
        : statusParam === "preparing"
          ? { in: ["preparing", "paid"] }
          : statusParam;
  }
  const createdAt: Record<string, Date> = {};
  if (fromParam && /^\d{4}-\d{2}-\d{2}$/.test(fromParam)) {
    createdAt.gte = cairoDayStart(fromParam);
  }
  if (toParam && /^\d{4}-\d{2}-\d{2}$/.test(toParam)) {
    // Inclusive end day: start of the NEXT Cairo day, exclusive.
    const next = new Date(cairoDayStart(toParam).getTime() + 36 * 3600_000);
    createdAt.lt = cairoDayStart(
      new Intl.DateTimeFormat("en-CA", {
        timeZone: "Africa/Cairo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(next)
    );
  }
  if (Object.keys(createdAt).length > 0) where.createdAt = createdAt;

  const orders = await db.order.findMany({
    where,
    select: {
      orderNumber: true,
      customerName: true,
      customerPhone: true,
      phone: true,
      governorate: true,
      address: true,
      notes: true,
      subtotal: true,
      shippingCost: true,
      discountAmount: true,
      couponCode: true,
      total: true,
      isPaid: true,
      status: true,
      paymentMethod: true,
      createdAt: true,
      orderItems: {
        select: { productName: true, quantity: true, color: true, size: true, unitPrice: true },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 5000,
  });

  const header = [
    "رقم الطلب",
    "اسم العميل",
    "رقم الموبايل",
    "المحافظة",
    "العنوان",
    "المنتجات",
    "المجموع الفرعي",
    "الشحن",
    "الخصم",
    "كود الخصم",
    "الإجمالي",
    "المطلوب تحصيله عند الاستلام",
    "طريقة الدفع",
    "حالة الدفع",
    "حالة الطلب",
    "ملاحظات",
    "تاريخ الطلب",
  ];

  const rows = orders.map((order: (typeof orders)[number]) => {
    const itemsSummary = order.orderItems
      .map((item: (typeof order.orderItems)[number]) => {
        const variant = [item.color, item.size].filter(Boolean).join(" / ");
        return `${item.productName}${variant ? ` (${variant})` : ""} × ${item.quantity ?? 1}`;
      })
      .join(" + ");
    const paid = isOrderPaid(order);
    return [
      order.orderNumber,
      order.customerName,
      order.customerPhone || order.phone,
      order.governorate,
      order.address,
      itemsSummary,
      order.subtotal,
      order.shippingCost,
      order.discountAmount,
      order.couponCode ?? "",
      order.total,
      paid ? 0 : order.total,
      PAYMENT_METHOD_LABELS[order.paymentMethod] ?? order.paymentMethod,
      paid ? "مدفوع" : "غير مدفوع",
      FULFILLMENT_STATUS_LABELS[fulfillmentStatus(order.status)],
      order.notes ?? "",
      order.createdAt.toISOString().slice(0, 10),
    ];
  });

  const csv = toCsv([header, ...rows]);
  const filename = `orders-${new Date().toISOString().slice(0, 10)}.csv`;
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
