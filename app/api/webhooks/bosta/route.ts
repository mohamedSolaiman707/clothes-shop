import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import {
  BOSTA_WEBHOOK_SECRET_HEADER,
  canBostaTransition,
  parseBostaWebhookEvent,
  verifyBostaWebhookSecret,
} from "@/lib/bosta";
import { getBostaEnv } from "@/lib/bosta-server";
import { fulfillmentStatus } from "@/lib/order-status";
import { cancelOrderAtomic } from "@/lib/order-release-server";
import {
  adjustSoldCounts,
  refreshProductsScaleFields,
} from "@/lib/catalog-counters-server";
import { revalidateAdmin, revalidateProduct } from "@/lib/revalidate-catalog";

// Bosta prep: shipment status webhook. Bosta has no HMAC — the
// dashboard-registered custom header carries our secret, compared
// constant-time and FAIL CLOSED when BOSTA_WEBHOOK_SECRET is unset.
// Valid secret + unknown order = 200 (logged, no retry storm);
// bad secret = 401 before anything is parsed or mutated. Events
// are idempotent: repeated states record the carrier label and
// change nothing twice, and invalid transitions are log-and-ignore.
export async function POST(req: Request) {
  const env = getBostaEnv();
  const provided =
    req.headers.get(BOSTA_WEBHOOK_SECRET_HEADER) ??
    req.headers.get("authorization");
  if (!verifyBostaWebhookSecret(provided, env.webhookSecret)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const body: unknown = await req.json().catch(() => null);
  const event = parseBostaWebhookEvent(body);
  const identifiers = [
    ...(event.deliveryId ? [{ bostaDeliveryId: event.deliveryId }] : []),
    ...(event.trackingNumber
      ? [{ bostaTrackingNumber: event.trackingNumber }]
      : []),
    ...(event.businessReference
      ? [{ orderNumber: event.businessReference }]
      : []),
  ];
  if (identifiers.length === 0) {
    console.error(
      JSON.stringify({ event: "bosta_webhook_no_identifier", state: event.state.code })
    );
    return NextResponse.json({ ok: true, ignored: "no-identifier" });
  }

  const order = await db.order.findFirst({
    where: { OR: identifiers },
    include: { orderItems: true },
  });
  if (!order) {
    console.error(
      JSON.stringify({
        event: "bosta_webhook_unknown_order",
        state: event.state.code,
      })
    );
    return NextResponse.json({ ok: true, ignored: "unknown-order" });
  }

  const current = fulfillmentStatus(order.status);
  const target = event.state.fulfillment;
  const now = new Date();
  const carrierFields = {
    bostaStatus: event.state.label,
    bostaLastEventAt: now,
    ...(event.deliveryId && !order.bostaDeliveryId
      ? { bostaDeliveryId: event.deliveryId }
      : {}),
    ...(event.trackingNumber && !order.bostaTrackingNumber
      ? { bostaTrackingNumber: event.trackingNumber }
      : {}),
  };

  if (!target || target === current || !canBostaTransition(current, target)) {
    if (target && target !== current) {
      console.error(
        JSON.stringify({
          event: "bosta_webhook_invalid_transition",
          orderId: order.id,
          from: current,
          to: target,
          state: event.state.code,
        })
      );
    }
    await db.order.update({ where: { id: order.id }, data: carrierFields });
    return NextResponse.json({ ok: true, recorded: true });
  }

  if (target === "cancelled") {
    // Terminated at Bosta: reuse the atomic cancel so stock/coupon
    // return exactly once, then stamp the carrier fields.
    await cancelOrderAtomic(order.id);
    await db.order.update({ where: { id: order.id }, data: carrierFields });
    revalidateAdmin();
    return NextResponse.json({ ok: true, status: "cancelled" });
  }

  await db.order.update({
    where: { id: order.id },
    data: {
      ...carrierFields,
      status: target,
      statusChangedAt: now,
      // Delivered COD: Bosta collected the cash -> record it.
      ...(target === "delivered" &&
      event.state.codCollected &&
      order.paymentMethod !== "online"
        ? { isPaid: true }
        : {}),
    },
  });

  if (target === "returned" && current !== "returned") {
    // Returned orders stop counting as sales (same rule as the
    // admin PATCH path); stock itself is NOT auto-restored — the
    // physical pieces come back to the store first.
    await adjustSoldCounts(
      order.orderItems.map((item: { productId: string; quantity?: number | null }) => ({
        productId: item.productId,
        quantity: item.quantity ?? 1,
      })),
      -1
    );
    await refreshProductsScaleFields(
      order.orderItems.map((item: { productId: string }) => item.productId)
    );
    for (const item of order.orderItems) revalidateProduct(item.productId);
  }
  revalidateAdmin();
  return NextResponse.json({ ok: true, status: target });
}
