import { NextResponse } from "next/server";

import { validateExchangeRequestInput } from "@/lib/exchange";
import {
  availableSizesForProduct,
  createExchangeRequest,
  getExchangeRequestsForOrderServer,
  loadOwnedOrderItem,
} from "@/lib/exchange-server";

// Fit Engine phase: «بدّل المقاس» from the tracking page / «طلباتي».
//
//   GET  ?orderItemId=  (credentials in x-tracking-token /
//        x-order-number + x-order-phone headers, never the URL)
//        → { sizes, requests } for the picker (ownership re-verified;
//          signed-in owners need no extra credentials)
//   POST { orderItemId, toSize, note?, trackingToken? |
//          orderNumber? + phone? }
//        → creates a pending exchange request. NO stock is touched —
//          the admin decides from the orders screen (see lib/exchange.ts).

function credentialsFrom(req: Request) {
  // Headers, not query params: phone/token must not land in URL logs.
  return {
    trackingToken: req.headers.get("x-tracking-token") ?? undefined,
    orderNumber: req.headers.get("x-order-number") ?? undefined,
    phone: req.headers.get("x-order-phone") ?? undefined,
  };
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const orderItemId = searchParams.get("orderItemId") ?? "";
  if (!orderItemId) {
    return NextResponse.json(
      { error: "القطعة المطلوب تبديل مقاسها مطلوبة." },
      { status: 400 }
    );
  }

  try {
    const owned = await loadOwnedOrderItem(
      orderItemId,
      credentialsFrom(req)
    );
    if (!owned) {
      return NextResponse.json(
        { error: "مش لاقيين القطعة دي في طلبك." },
        { status: 404 }
      );
    }
    const [sizes, requests] = await Promise.all([
      availableSizesForProduct(owned.item.productId),
      getExchangeRequestsForOrderServer(owned.order.id),
    ]);
    return NextResponse.json({
      sizes,
      requests: requests.filter((r) => r.orderItemId === orderItemId),
    });
  } catch (error) {
    console.error("[EXCHANGE_GET]", error);
    return NextResponse.json(
      { error: "حصلت مشكلة. حاول مرة أخرى." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "بيانات غير صالحة. حدّث الصفحة وحاول مرة أخرى." },
      { status: 400 }
    );
  }

  const checked = validateExchangeRequestInput(body);
  if (!checked.ok) {
    return NextResponse.json({ error: checked.error }, { status: 400 });
  }

  try {
    const result = await createExchangeRequest(checked.data, {
      trackingToken: body?.trackingToken,
      orderNumber: body?.orderNumber,
      phone: body?.phone,
    });
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status }
      );
    }
    return NextResponse.json({ request: result.request }, { status: 201 });
  } catch (error) {
    console.error("[EXCHANGE_POST]", error);
    return NextResponse.json(
      { error: "حصلت مشكلة واحنا بنسجل طلب التبديل. حاول مرة أخرى." },
      { status: 500 }
    );
  }
}
