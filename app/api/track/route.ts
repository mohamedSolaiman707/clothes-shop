import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import {
  normalizeOrderNumberInput,
  normalizePhoneForTracking,
  toTrackingPayload,
} from "@/lib/tracking";

// Order-tracking phase: fallback form lookup (order number + mobile).
// Security contract:
// - BOTH must match the same order; any mismatch returns ONE generic
//   Arabic error that never reveals which field was wrong, so order
//   numbers cannot be enumerated through this endpoint.
// - The response is the tracking payload only (status/items/totals) —
//   no customer name, phone or address ever leaves the server here.

const GENERIC_ERROR =
  "مش لاقيين طلب بالبيانات دي. اتأكد من رقم الطلب ورقم الموبايل اللي طلبت بيه وحاول مرة أخرى.";

export async function POST(req: Request) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: GENERIC_ERROR }, { status: 404 });
  }

  const orderNumber = normalizeOrderNumberInput(body?.orderNumber);
  const phone = normalizePhoneForTracking(body?.phone);
  if (!orderNumber || !/^01\d{9}$/.test(phone)) {
    return NextResponse.json({ error: GENERIC_ERROR }, { status: 404 });
  }

  try {
    const order = await db.order.findUnique({
      where: { orderNumber },
      include: {
        orderItems: true,
        // Fit Engine: exchange-request statuses on the tracking view.
        exchangeRequests: { orderBy: { createdAt: "desc" } },
      },
    });

    const storedPhone = normalizePhoneForTracking(
      order?.customerPhone || order?.phone || ""
    );
    if (!order || storedPhone !== phone) {
      return NextResponse.json({ error: GENERIC_ERROR }, { status: 404 });
    }

    return NextResponse.json({ order: toTrackingPayload(order) });
  } catch (error) {
    console.error("Order tracking lookup failed:", error);
    return NextResponse.json(
      { error: "حدث خطأ أثناء البحث عن الطلب. حاول مرة أخرى." },
      { status: 500 }
    );
  }
}
