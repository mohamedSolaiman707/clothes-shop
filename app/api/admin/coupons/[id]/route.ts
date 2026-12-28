import { NextResponse } from "next/server";

import { requireAdmin } from "@/lib/admin";
import { normalizeCouponCode, validateCouponInput } from "@/lib/coupons";
import { db } from "@/lib/db";

// Coupons phase: edit / deactivate / delete one coupon. Admin-only.
// Editing never rewrites history: orders snapshot couponCode +
// discountAmount at purchase time. Deleting is blocked once a coupon
// has redemptions (deactivate instead) so usage history stays honest.
// Renaming the code is likewise blocked after first use: the code is
// already distributed to customers, and the dashboard would show the
// coupon under two names (NEW-YEAR-2027/MARYOMA, Mo 2026-12-28).

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  const { id } = await params;

  const body = await req.json().catch(() => null);

  // Quick active toggle from the list, without resending the form.
  if (
    body &&
    typeof body.isActive === "boolean" &&
    Object.keys(body).length === 1
  ) {
    try {
      const coupon = await db.coupon.update({
        where: { id },
        data: { isActive: body.isActive },
      });
      return NextResponse.json(coupon);
    } catch {
      return NextResponse.json(
        { error: "الكوبون غير موجود." },
        { status: 404 }
      );
    }
  }

  const validated = validateCouponInput(body);
  if (!validated.ok) {
    return NextResponse.json(
      { error: "راجع البيانات المظللة.", fieldErrors: validated.fieldErrors },
      { status: 400 }
    );
  }

  const existing = await db.coupon.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "الكوبون غير موجود." }, { status: 404 });
  }
  if (
    existing.usedCount > 0 &&
    normalizeCouponCode(validated.data.code) !==
      normalizeCouponCode(existing.code)
  ) {
    return NextResponse.json(
      {
        error: "الكود ما يتغيرش بعد أول استخدام.",
        fieldErrors: {
          code: "الكوبون ده اتستخدم قبل كده، فالكود ثابت. اعمل كوبون جديد بالكود اللي عايزه ووقّف ده.",
        },
      },
      { status: 409 }
    );
  }

  try {
    const coupon = await db.coupon.update({
      where: { id },
      data: validated.data,
    });
    return NextResponse.json(coupon);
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
    if (error?.code === "P2025") {
      return NextResponse.json(
        { error: "الكوبون غير موجود." },
        { status: 404 }
      );
    }
    console.error("Coupon update failed:", error);
    return NextResponse.json(
      { error: "حدث خطأ أثناء تعديل الكوبون." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  const { id } = await params;

  const coupon = await db.coupon.findUnique({ where: { id } });
  if (!coupon) {
    return NextResponse.json({ error: "الكوبون غير موجود." }, { status: 404 });
  }
  if (coupon.usedCount > 0) {
    return NextResponse.json(
      {
        error:
          "الكوبون ده اتستخدم قبل كده فمينفعش يتمسح — وقّفه بدل الحذف عشان سجل الاستخدام يفضل موجود.",
      },
      { status: 409 }
    );
  }

  await db.coupon.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
