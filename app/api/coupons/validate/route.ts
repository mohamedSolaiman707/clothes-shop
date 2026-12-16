import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

import { normalizeEgyptianMobile, roundMoney } from "@/lib/checkout";
import {
  evaluateCoupon,
  normalizeCouponCode,
  PER_CUSTOMER_MESSAGE,
} from "@/lib/coupons";
import { countCustomerRedemptions } from "@/lib/coupon-server";
import { db } from "@/lib/db";
import { resolveCartLines, type CheckoutItemInput } from "@/lib/stock";
import {
  checkRateLimit,
  clientIpFromRequest,
  RATE_LIMIT_MESSAGE,
} from "@/lib/rate-limit-server";

// Coupons phase: checkout preview. The browser sends the code + item
// identifiers only; the subtotal is recomputed from the database
// exactly like order creation, so the previewed discount is the real
// one. This endpoint claims NOTHING — usage is claimed atomically at
// order creation, where every rule is re-validated. An unknown or
// inactive code gets one generic Arabic message.

export async function POST(req: Request) {
  // Hardening: coupon-code guessing limit per IP.
  const allowed = await checkRateLimit(
    "couponValidatePerIp",
    clientIpFromRequest(req)
  );
  if (!allowed) {
    return NextResponse.json({ error: RATE_LIMIT_MESSAGE }, { status: 429 });
  }
  const body = await req.json().catch(() => null);
  const code = normalizeCouponCode(body?.code);
  if (!code) {
    return NextResponse.json(
      { error: "اكتب كود الخصم الأول." },
      { status: 400 }
    );
  }
  if (!Array.isArray(body?.items) || body.items.length === 0) {
    return NextResponse.json(
      { error: "سلتك فارغة. أضف منتجًا أولًا." },
      { status: 400 }
    );
  }

  const items: CheckoutItemInput[] = [];
  for (const raw of body.items.slice(0, 50)) {
    const productId =
      typeof raw?.productId === "string"
        ? raw.productId
        : typeof raw?.id === "string"
        ? raw.id
        : "";
    const quantity = raw?.quantity;
    if (!productId || !Number.isInteger(quantity) || quantity < 1) {
      return NextResponse.json(
        { error: "فيه بند غير صالح في سلتك." },
        { status: 400 }
      );
    }
    items.push({
      productId,
      color: typeof raw?.color === "string" ? raw.color.slice(0, 80) : null,
      size: typeof raw?.size === "string" ? raw.size.slice(0, 40) : null,
      quantity,
    });
  }

  const resolved = await resolveCartLines(items);
  if (!resolved.ok) {
    return NextResponse.json(
      { error: resolved.error },
      { status: resolved.status }
    );
  }
  const subtotal = roundMoney(
    resolved.lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0)
  );

  const coupon = await db.coupon.findUnique({ where: { code } });
  const evaluation = evaluateCoupon(coupon, subtotal);
  if (!evaluation.ok) {
    return NextResponse.json(
      { error: evaluation.message, reason: evaluation.reason },
      { status: 400 }
    );
  }

  // Per-customer preview when we know who they are (signed in, or a
  // valid mobile already typed). Final enforcement is at order time.
  if (coupon && coupon.perCustomerLimit != null) {
    let userId: string | null = null;
    try {
      userId = (await auth())?.userId ?? null;
    } catch {
      userId = null;
    }
    const phone = normalizeEgyptianMobile(
      typeof body?.customerPhone === "string" ? body.customerPhone : ""
    );
    if (userId || /^01\d{9}$/.test(phone)) {
      const used = await countCustomerRedemptions(coupon.id, {
        userId,
        phone,
      });
      if (used >= coupon.perCustomerLimit) {
        return NextResponse.json(
          { error: PER_CUSTOMER_MESSAGE, reason: "per_customer" },
          { status: 400 }
        );
      }
    }
  }

  return NextResponse.json({
    code,
    subtotal,
    discountAmount: evaluation.discountAmount,
  });
}
