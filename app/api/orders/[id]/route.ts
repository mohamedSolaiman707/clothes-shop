import { db } from "@/lib/db";
import type { OrderStatus } from "@prisma/client";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import {
  effectiveOrderStatus,
  fulfillmentStatus,
  isFulfillmentStatus,
  isPaymentStatus,
} from "@/lib/order-status";
import {
  reservationsFromOrderItems,
  tryDecrementStock,
  releaseStock,
  stockConflictMessage,
} from "@/lib/stock";
import {
  releaseCouponUsage,
  tryClaimCouponUsage,
} from "@/lib/coupon-server";

// Phase 4: change an order's status from the admin orders screen.
// Admin-only.
// Order-status cleanup phase: payment and fulfillment are separate.
// `status` accepts FULFILLMENT states only — the legacy payment states
// (pending_payment / paid) are rejected; collecting money is recorded
// via the independent `isPaid` boolean (COD collection toggle). Online
// payment confirmation still belongs exclusively to the verified
// payment webhook (AGENTS.md rule 4) — this endpoint's isPaid toggle is
// for cash actually collected by the store. Every fulfillment change
// stamps statusChangedAt server-side.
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
    const body = await req.json().catch(() => ({}));
    const { status, isPaid } = body ?? {};

    if (status === undefined && isPaid === undefined) {
      return NextResponse.json(
        { error: "مفيش تعديل مطلوب" },
        { status: 400 }
      );
    }
    if (status !== undefined && isPaymentStatus(status)) {
      return NextResponse.json(
        {
          error:
            "حالات الدفع مش حالة تنفيذ — سجّل تحصيل المبلغ من زرار الدفع بدل تغيير الحالة",
        },
        { status: 400 }
      );
    }
    if (status !== undefined && !isFulfillmentStatus(status)) {
      return NextResponse.json(
        { error: "حالة طلب غير صالحة" },
        { status: 400 }
      );
    }
    if (isPaid !== undefined && typeof isPaid !== "boolean") {
      return NextResponse.json(
        { error: "قيمة الدفع غير صالحة" },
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
    // Coupons phase: coupon usage follows the status exactly like
    // stock. Cancelling returns one redemption exactly once
    // (couponUsageRestored guards it); reactivating re-claims it
    // atomically and is rejected if the coupon has since exhausted.
    let couponUsageRestored: boolean =
      (current as any).couponUsageRestored ?? false;
    const orderCouponId: string | null = (current as any).couponId ?? null;
    const reservations = reservationsFromOrderItems(current.orderItems);
    let stockRetaken = false;

    if (status === "cancelled" && !stockRestored) {
      // Return the reserved pieces exactly once.
      await releaseStock(reservations);
      stockRestored = true;
    }
    if (status === "cancelled" && orderCouponId && !couponUsageRestored) {
      await releaseCouponUsage(orderCouponId);
      couponUsageRestored = true;
    }
    if (
      status !== undefined &&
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
      stockRetaken = true;
    }
    if (
      status !== undefined &&
      status !== "cancelled" &&
      currentStatus === "cancelled" &&
      orderCouponId &&
      couponUsageRestored
    ) {
      const coupon = await db.coupon.findUnique({
        where: { id: orderCouponId },
      });
      // A deleted/deactivated/expired coupon cannot be re-claimed:
      // reactivating would resurrect a discount the store withdrew.
      const claimed = coupon
        ? await tryClaimCouponUsage(coupon.id, coupon.usageLimit)
        : false;
      if (!claimed) {
        // Roll back the stock re-take above so nothing half-applies.
        if (stockRetaken) await releaseStock(reservations);
        return NextResponse.json(
          {
            error:
              "لا يمكن إعادة تفعيل الطلب — كوبون الخصم المستخدم فيه لم يعد متاحًا (موقوف أو منتهي أو مستنفد).",
          },
          { status: 409 }
        );
      }
      couponUsageRestored = false;
    }

    const data: {
      status?: OrderStatus;
      isPaid?: boolean;
      stockRestored: boolean;
      couponUsageRestored: boolean;
      statusChangedAt?: Date;
    } = { stockRestored, couponUsageRestored };
    if (status !== undefined) {
      data.status = status as OrderStatus;
      // Stamp only a real change (raw stored value differs), so saving
      // the same status again never fakes a fresher date.
      if (current.status !== status) {
        data.statusChangedAt = new Date();
      }
    } else if (isPaid !== undefined && isPaymentStatus(current.status)) {
      // Admin explicitly recording payment on a legacy payment-state
      // order: normalize its stored status to the fulfillment
      // equivalent in the same write, otherwise un-marking collection
      // could never take effect (status="paid" reads as paid). This is
      // an explicit admin action, not display code mutating data, and
      // it is not a fulfillment change, so no statusChangedAt stamp.
      data.status = fulfillmentStatus(current.status) as OrderStatus;
    }
    if (isPaid !== undefined) {
      data.isPaid = isPaid;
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
