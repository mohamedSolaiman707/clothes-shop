import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import {
  generateOrderNumber,
  normalizeEgyptianMobile,
  roundMoney,
  toPlacedOrderSummary,
  validateCheckoutCustomer,
  computeOrderTotals,
} from "@/lib/checkout";
import { GOVERNORATES } from "@/lib/governorates";
import { DISABLED_GOVERNORATE_MESSAGE } from "@/lib/shipping";
import { getShippingConfigServer } from "@/lib/shipping-server";
import {
  releaseStock,
  resolveCartLines,
  stockConflictMessage,
  tryDecrementStock,
  type CheckoutItemInput,
} from "@/lib/stock";
import { createTrackingToken } from "@/lib/tracking-token";
import { markSavedCartsRecovered } from "@/lib/smart-recovery-server";
import {
  evaluateCoupon,
  normalizeCouponCode,
  PER_CUSTOMER_MESSAGE,
} from "@/lib/coupons";
import {
  countCustomerRedemptions,
  releaseCouponUsage,
  tryClaimCouponUsage,
} from "@/lib/coupon-server";
import {
  isPricedShippingRate,
  UNPRICED_GOVERNORATE_MESSAGE,
} from "@/lib/hardening";
import { revalidateProduct } from "@/lib/revalidate-catalog";
import {
  adjustSoldCounts,
  refreshProductsScaleFields,
} from "@/lib/catalog-counters-server";
import {
  checkRateLimit,
  clientIpFromRequest,
  RATE_LIMIT_MESSAGE,
} from "@/lib/rate-limit-server";
import { sweepStalePendingOrdersBestEffort } from "@/lib/order-release-server";
import { cleanGiftMessage, resolveGiftWrapSelection } from "@/lib/kids-theme";
import { getGiftWrapSettingsServer } from "@/lib/store-settings-server";
import { assessOrderRisk, captchaRequired } from "@/lib/resilience";
import { alertAdmin, maintenanceResponse } from "@/lib/admin-alert-server";

// Checkout COD phase (3A): real guest checkout with cash on delivery.
// This replaces the old dummy Stripe session flow entirely — no customer
// path reaches Stripe anymore (Paymob online payment is phase 3B).
//
// Security contract (AGENTS.md rules 2-3):
// - The browser sends ONLY item identifiers (product id + color + size +
//   quantity), customer fields, governorate, paymentMethod and an
//   idempotency key. Any price/total it sends is ignored.
// - Unit prices, subtotal, shipping and total are recomputed here from
//   the database (variant override / product discount, ShippingRate,
//   free-shipping StoreSetting).
// - Stock is reserved through lib/stock.ts' atomic conditional
//   decrements, all-or-nothing with compensation on any failure.
// - Replaying the same idempotencyKey returns the original order
//   instead of creating a duplicate (double-click / retry safe).

const MAX_ITEMS = 50;
const MAX_QUANTITY_PER_LINE = 99;

function badRequest(error: string, fieldErrors?: Record<string, string>) {
  return NextResponse.json({ error, fieldErrors }, { status: 400 });
}

async function findOrderByIdempotencyKey(idempotencyKey: string) {
  return db.order.findUnique({
    where: { idempotencyKey },
    include: { orderItems: true },
  });
}

export async function POST(req: Request) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return badRequest("بيانات الطلب غير صالحة. حاول مرة أخرى.");
  }

  const idempotencyKey =
    typeof body?.idempotencyKey === "string" ? body.idempotencyKey.trim() : "";
  if (!/^[A-Za-z0-9_-]{16,128}$/.test(idempotencyKey)) {
    return badRequest("بيانات الطلب غير صالحة. حدّث الصفحة وحاول مرة أخرى.");
  }

  if (body?.paymentMethod !== "cod") {
    return badRequest(
      body?.paymentMethod === "online"
        ? "الدفع أونلاين غير متاح حاليًا — اختر الدفع عند الاستلام."
        : "اختر طريقة دفع صالحة."
    );
  }

  const customer = {
    customerName:
      typeof body?.customerName === "string" ? body.customerName.trim() : "",
    customerPhone: normalizeEgyptianMobile(
      typeof body?.customerPhone === "string" ? body.customerPhone : ""
    ),
    governorate:
      typeof body?.governorate === "string" ? body.governorate.trim() : "",
    address: typeof body?.address === "string" ? body.address.trim() : "",
    notes: typeof body?.notes === "string" ? body.notes.trim() : "",
  };
  // Kids theme: gift wrap choice + card text. The FEE and even the
  // wrap itself are never taken from the browser — both are resolved
  // below from the admin settings (default hidden: a sent flag is
  // ignored completely when the admin has not enabled wrap).
  const requestedGiftWrap = body?.giftWrap === true;
  const requestedGiftMessage = cleanGiftMessage(body?.giftMessage);

  const fieldErrors = validateCheckoutCustomer(customer);
  if (
    customer.governorate &&
    !(GOVERNORATES as readonly string[]).includes(customer.governorate)
  ) {
    fieldErrors.governorate = "اختر محافظة من القائمة.";
  }
  if (Object.keys(fieldErrors).length > 0) {
    return badRequest("راجع البيانات المظللة وحاول مرة أخرى.", fieldErrors);
  }

  if (!Array.isArray(body?.items) || body.items.length === 0) {
    return badRequest("سلتك فارغة. أضف منتجًا أولًا.");
  }
  if (body.items.length > MAX_ITEMS) {
    return badRequest("عدد بنود السلة كبير جدًا. قلّل البنود وحاول مرة أخرى.");
  }

  const items: CheckoutItemInput[] = [];
  for (const raw of body.items) {
    const productId =
      typeof raw?.productId === "string"
        ? raw.productId
        : typeof raw?.id === "string"
        ? raw.id
        : "";
    const quantity = raw?.quantity;
    if (
      !productId ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > MAX_QUANTITY_PER_LINE
    ) {
      return badRequest("فيه بند غير صالح في سلتك. راجع السلة وحاول مرة أخرى.");
    }
    items.push({
      productId,
      color: typeof raw?.color === "string" ? raw.color.slice(0, 80) : null,
      size: typeof raw?.size === "string" ? raw.size.slice(0, 40) : null,
      quantity,
    });
  }

  try {
    // Hardening: lazy auto-release of stale pending orders (>48h)
    // returns their stock/coupon before this order reserves its own.
    sweepStalePendingOrdersBestEffort();

    const existing = await findOrderByIdempotencyKey(idempotencyKey);
    if (existing) {
      return NextResponse.json({
        order: {
          ...toPlacedOrderSummary(existing),
          trackingToken: createTrackingToken(existing.orderNumber),
        },
        duplicate: true,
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
      resolved.lines.reduce(
        (sum, line) => sum + line.unitPrice * line.quantity,
        0
      )
    );

    // Shipping-upgrade phase: one shared server source for the
    // effective governorate price, its enabled flag and the
    // free-shipping threshold. A disabled governorate is rejected
    // here even if a stale cart/saved address still carries it.
    const shippingConfig = await getShippingConfigServer();
    const rate = shippingConfig.rates.find(
      (item) => item.governorate === customer.governorate
    );
    if (rate && !rate.enabled) {
      return badRequest(DISABLED_GOVERNORATE_MESSAGE, {
        governorate: DISABLED_GOVERNORATE_MESSAGE,
      });
    }
    // Hardening: missing/unpriced rate (no row, or price 0) rejects —
    // shipping is never silently charged as 0. Intentional free
    // shipping goes through the threshold below, not a 0 rate.
    if (!isPricedShippingRate(rate)) {
      return badRequest(UNPRICED_GOVERNORATE_MESSAGE, {
        governorate: UNPRICED_GOVERNORATE_MESSAGE,
      });
    }
    const freeShippingThreshold = shippingConfig.freeShippingThreshold;

    let userId: string | null = null;
    try {
      // Clerk v6: auth() is async (Core 3 server helpers).
      userId = (await auth())?.userId ?? null;
    } catch {
      userId = null;
    }

    // Coupons phase: the browser sends only the code. Every rule is
    // re-validated here against the server-computed subtotal, and the
    // discount is recomputed server-side. An invalid/expired/below-
    // minimum code rejects the order with a clear Arabic message —
    // never a silent full-price charge.
    const couponCode = normalizeCouponCode(body?.couponCode);
    let coupon: Awaited<ReturnType<typeof db.coupon.findUnique>> = null;
    let discountAmount = 0;
    if (couponCode) {
      coupon = await db.coupon.findUnique({ where: { code: couponCode } });
      const evaluation = evaluateCoupon(coupon, subtotal);
      if (!evaluation.ok) {
        return NextResponse.json(
          { error: evaluation.message, couponError: true },
          { status: 400 }
        );
      }
      if (coupon && coupon.perCustomerLimit != null) {
        const used = await countCustomerRedemptions(coupon.id, {
          userId,
          phone: customer.customerPhone,
        });
        if (used >= coupon.perCustomerLimit) {
          return NextResponse.json(
            { error: PER_CUSTOMER_MESSAGE, couponError: true },
            { status: 400 }
          );
        }
      }
      discountAmount = evaluation.discountAmount;
    }
    // Free-shipping threshold is judged AFTER the discount (documented
    // choice): the threshold is about what the customer actually pays
    // for goods, so a coupon can move an order below free shipping —
    // the checkout preview shows the same rule before submitting.
    // Hardening Group C: math lives in pure computeOrderTotals
    // (lib/checkout, unit-tested); rate is already proven priced above.
    const giftSettings = await getGiftWrapSettingsServer();
    const { giftWrap, giftWrapFee } = resolveGiftWrapSelection({
      requested: requestedGiftWrap,
      settings: giftSettings,
      subtotal,
    });
    const giftMessage = giftWrap ? requestedGiftMessage : null;
    const { shippingCost, total } = computeOrderTotals({
      subtotal,
      discountAmount,
      shippingPrice: Number(rate?.price ?? 0),
      freeShippingThreshold,
      giftWrapFee,
    });

    const since24h=new Date(Date.now()-24*60*60*1000);
    const [recentOrders,samePhonePending,cancelledOrReturned]=await Promise.all([
      db.order.count({where:{customerPhone:customer.customerPhone,createdAt:{gte:since24h}}}),
      db.order.count({where:{customerPhone:customer.customerPhone,status:"pending_confirmation"}}),
      db.order.count({where:{customerPhone:customer.customerPhone,status:{in:["cancelled","returned"]}}}),
    ]);
    const risk=assessOrderRisk({total,quantity:items.reduce((n,i)=>n+i.quantity,0),recentOrders,cancelledOrReturned,samePhonePending});
    // CAPTCHA-ready: enforced only when Turnstile secret configured and risk/repeat triggers.
    if(captchaRequired({configured:Boolean(process.env.TURNSTILE_SECRET_KEY),riskScore:risk.score,recentOrders})){
      const token=typeof body?.captchaToken==="string"?body.captchaToken:"";
      let ok=false;
      if(token){try{const verify=await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({secret:process.env.TURNSTILE_SECRET_KEY!,response:token,remoteip:clientIpFromRequest(req)}),signal:AbortSignal.timeout(5000)});ok=Boolean((await verify.json())?.success);}catch{ok=false;}}
      if(!ok)return NextResponse.json({error:"محتاجين تأكيد إضافي إنك مش روبوت قبل تأكيد الطلب.",captchaRequired:true},{status:403});
    }
    // Hardening: DB-backed abuse limits (per phone/day, per IP/hour),
    // checked only for otherwise-valid orders so typos don't burn the
    // budget, and before any stock/coupon is reserved.
    const [phoneAllowed, ipAllowed] = await Promise.all([
      checkRateLimit("orderPerPhone", customer.customerPhone),
      checkRateLimit("orderPerIp", clientIpFromRequest(req)),
    ]);
    if (!phoneAllowed || !ipAllowed) {
      return NextResponse.json(
        { error: RATE_LIMIT_MESSAGE },
        { status: 429 }
      );
    }

    const decremented = await tryDecrementStock(resolved.wanted);
    if (!decremented.ok) {
      return NextResponse.json(
        { error: stockConflictMessage(decremented.productTitle) },
        { status: 409 }
      );
    }

    // Claim one coupon redemption atomically. If the last redemption
    // was taken between preview and submit, reject with 409 and ask
    // the customer to remove/retry — never silently charge full price.
    let couponClaimed = false;
    if (coupon) {
      couponClaimed = await tryClaimCouponUsage(
        coupon.id,
        coupon.usageLimit
      );
      if (!couponClaimed) {
        await releaseStock(resolved.wanted);
        return NextResponse.json(
          {
            error:
              "الكوبون ده استنفد عدد مرات الاستخدام من لحظات. شيل الكوبون وحاول تأكيد الطلب تاني.",
            couponError: true,
          },
          { status: 409 }
        );
      }
    }

    let lastError: unknown = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const order = await db.order.create({
          data: {
            isPaid: false,
            status: "pending_confirmation",
            customerName: customer.customerName,
            customerPhone: customer.customerPhone,
            governorate: customer.governorate,
            address: customer.address,
            notes: customer.notes || null,
            phone: customer.customerPhone,
            subtotal,
            shippingCost,
            total,
            riskScore: risk.score,
            riskFlags: risk.flags,
            needsWhatsAppConfirmation: risk.needsWhatsAppConfirmation,
            giftWrap,
            giftWrapFee,
            giftMessage,
            couponId: coupon?.id ?? null,
            couponCode: coupon?.code ?? null,
            discountAmount,
            paymentMethod: "cod",
            userId,
            orderNumber: generateOrderNumber(),
            idempotencyKey,
            orderItems: {
              create: resolved.lines.map((line) => ({
                productName: line.productTitle,
                quantity: line.quantity,
                color: line.color,
                size: line.size,
                variantId: line.variantId,
                unitPrice: roundMoney(line.unitPrice),
                product: { connect: { id: line.productId } },
              })),
            },
          },
          include: { orderItems: true },
        });
        // Smart-recovery phase: she bought — close any open saved
        // carts for this phone so the admin never reminders someone
        // who already ordered. Best-effort, never fails the order.
        markSavedCartsRecovered(
          customer.customerPhone,
          order.orderNumber
        ).catch(() => {});
        // ZOMA scale: sold counters + display price/stock fields,
        // then precise invalidation per purchased product.
        await adjustSoldCounts(
          resolved.lines.map((line) => ({
            productId: line.productId,
            quantity: line.quantity,
          })),
          1
        );
        await refreshProductsScaleFields(
          resolved.lines.map((line) => line.productId)
        );
        for (const line of resolved.lines) revalidateProduct(line.productId);
        if(risk.needsWhatsAppConfirmation) alertAdmin("order_needs_whatsapp_confirmation",{orderNumber:order.orderNumber,total,riskScore:risk.score,riskFlags:risk.flags}).catch(()=>{});
        return NextResponse.json(
          {
            order: {
              ...toPlacedOrderSummary(order),
              trackingToken: createTrackingToken(order.orderNumber),
            },
          },
          { status: 201 }
        );
      } catch (error: any) {
        lastError = error;
        if (error?.code === "P2002") {
          const winner = await findOrderByIdempotencyKey(idempotencyKey);
          if (winner) {
            await releaseStock(resolved.wanted);
            if (couponClaimed) await releaseCouponUsage(coupon?.id);
            return NextResponse.json({
              order: {
                ...toPlacedOrderSummary(winner),
                trackingToken: createTrackingToken(winner.orderNumber),
              },
              duplicate: true,
            });
          }
          continue;
        }
        break;
      }
    }

    // Hardening: partial-failure compensation — best-effort rollback
    // of the stock reservation + coupon claim, structured log with
    // no PII (no phone/name/address, only the failure shape).
    try {
      await releaseStock(resolved.wanted);
      if (couponClaimed) await releaseCouponUsage(coupon?.id);
    } catch (compensationError) {
      console.error(
        JSON.stringify({
          event: "checkout_compensation_failed",
          variants: resolved.wanted.map((w) => w.variantId),
          couponClaimed,
          error:
            compensationError instanceof Error
              ? compensationError.message
              : String(compensationError),
        })
      );
    }
    console.error(
      JSON.stringify({
        event: "checkout_order_creation_failed",
        error:
          lastError instanceof Error ? lastError.message : String(lastError),
      })
    );
    return NextResponse.json(
      { error: "حدث خطأ أثناء تأكيد الطلب. حاول مرة أخرى." },
      { status: 500 }
    );
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "checkout_failed",
        error: error instanceof Error ? error.message : String(error),
      })
    );
    await alertAdmin("checkout_failed",{error:error instanceof Error?error.message:String(error)});
    return NextResponse.json(maintenanceResponse(), { status: 503 });
  }
}
