import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";
import { toCsv } from "@/lib/analytics";
import { parseOrdersDateRange } from "@/lib/orders-date-filter";
import type { Prisma } from "@prisma/client";
import { buildOrdersSearchWhere } from "@/lib/orders-search";
import {
  FULFILLMENT_STATUS_LABELS,
  fulfillmentStatus,
  isFulfillmentStatus,
  isOrderPaid,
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

  // Typed as the real generated Prisma input. The previous
  // hand-rolled mirror (`AND?: Array<OrdersSearchWhere | undefined>`)
  // failed Mo's real build 2026-12-28: undefined is not assignable
  // to OrderWhereInput. AND only ever holds defined filters.
  const where: Prisma.OrderWhereInput = {};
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
  // Shared range definition with the on-screen list. An inverted or
  // malformed range is a 400 Arabic error instead of an empty CSV.
  const range = parseOrdersDateRange(fromParam, toParam);
  if (!range.ok) {
    return NextResponse.json({ error: range.error }, { status: 400 });
  }
  if (range.createdAt) where.createdAt = range.createdAt;
  // Orders quick-actions phase: the export respects the same ?q=
  // instant search as the on-screen list (one shared definition in
  // lib/orders-search), so what the admin sees is what ships.
  const searchWhere = buildOrdersSearchWhere(searchParams.get("q"));
  if (searchWhere) where.AND = [searchWhere];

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
