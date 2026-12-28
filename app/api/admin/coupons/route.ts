import { NextResponse } from "next/server";

import { requireAdmin } from "@/lib/admin";
import { roundMoney } from "@/lib/checkout";
import { validateCouponInput } from "@/lib/coupons";
import { db } from "@/lib/db";

// Coupons phase: admin coupon management. Admin-only (Clerk
// publicMetadata.isAdmin, lib/admin.ts). The list carries real usage
// and attributed revenue computed from orders — never estimates.

export async function GET() {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  const coupons = await db.coupon.findMany({
    orderBy: { createdAt: "desc" },
  });

  // Attributed revenue/discount per coupon. Same definition as the
  // dashboard coupon card: cancelled AND returned excluded (the card
  // is additionally period-bound; this page is all-time).
  const grouped = await db.order.groupBy({
    by: ["couponId"],
    where: {
      couponId: { not: null },
      status: { notIn: ["cancelled", "returned"] },
    },
    _sum: { total: true, discountAmount: true },
    _count: { _all: true },
  });
  const stats = new Map(
    grouped.map((row: any) => [
      row.couponId as string,
      {
        ordersCount: row._count?._all ?? 0,
        revenue: roundMoney(Number(row._sum?.total ?? 0)),
        discountGiven: roundMoney(Number(row._sum?.discountAmount ?? 0)),
      },
    ])
  );

  return NextResponse.json(
    coupons.map((coupon: any) => ({
      ...coupon,
      ...(stats.get(coupon.id) ?? {
        ordersCount: 0,
        revenue: 0,
        discountGiven: 0,
      }),
    }))
  );
}

export async function POST(req: Request) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  const body = await req.json().catch(() => null);
  const validated = validateCouponInput(body, { isNew: true });
  if (!validated.ok) {
    return NextResponse.json(
      { error: "راجع البيانات المظللة.", fieldErrors: validated.fieldErrors },
      { status: 400 }
    );
  }

  try {
    const coupon = await db.coupon.create({ data: validated.data });
    return NextResponse.json(coupon, { status: 201 });
  } catch (error: any) {
    if (error?.code === "P2002") {
      return NextResponse.json(
        {
          error: "الكود ده موجود أصلًا.",
          fieldErrors: { code: "الكود ده موجود أصلًا، اختر كود تاني." },
        },
        { status: 409 }
      );
    }
    console.error("Coupon create failed:", error);
    return NextResponse.json(
      { error: "حدث خطأ أثناء إنشاء الكوبون." },
      { status: 500 }
    );
  }
}
