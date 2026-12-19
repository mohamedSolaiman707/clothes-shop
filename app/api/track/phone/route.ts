import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import {
  normalizePhoneForTracking,
  phoneLookupVariants,
  toMaskedTrackingPayload,
} from "@/lib/tracking";
import {
  checkRateLimit,
  clientIpFromRequest,
  RATE_LIMIT_MESSAGE,
} from "@/lib/rate-limit-server";

// ZOMA tracking-easy: phone-only lookup. No paid SMS/OTP, so the
// response is MASKED status only (no items/totals/address/full order
// number) and strictly rate-limited per IP and per phone. Full detail
// stays behind the signed tracking link, device-saved recent orders,
// or order-number + phone. WhatsApp from the customer's own number is
// the free identity proof for anything more.
export async function POST(req: Request) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ orders: [] });
  }
  const phone = normalizePhoneForTracking(body?.phone);
  const [ipAllowed, phoneAllowed] = await Promise.all([
    checkRateLimit("trackingPhoneOnlyPerIp", clientIpFromRequest(req)),
    /^01\d{9}$/.test(phone)
      ? checkRateLimit("trackingPhoneOnlyPerPhone", phone)
      : Promise.resolve(true),
  ]);
  if (!ipAllowed || !phoneAllowed) {
    return NextResponse.json({ error: RATE_LIMIT_MESSAGE }, { status: 429 });
  }
  if (!/^01\d{9}$/.test(phone)) {
    return NextResponse.json(
      { error: "اكتبي رقم موبايل مصري صحيح من 11 رقم يبدأ بـ01." },
      { status: 400 }
    );
  }
  try {
    const variants = phoneLookupVariants(phone);
    const since = new Date(Date.now() - 180 * 24 * 60 * 60 * 1000);
    const orders = await db.order.findMany({
      where: {
        createdAt: { gte: since },
        OR: [
          { customerPhone: { in: variants } },
          { phone: { in: variants } },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        orderNumber: true,
        status: true,
        createdAt: true,
        statusChangedAt: true,
        orderItems: { select: { quantity: true } },
      },
    });
    return NextResponse.json({ orders: orders.map(toMaskedTrackingPayload) });
  } catch (error) {
    console.error("Phone tracking lookup failed:", error);
    return NextResponse.json(
      { error: "حدث خطأ أثناء البحث. حاولي مرة أخرى." },
      { status: 500 }
    );
  }
}
