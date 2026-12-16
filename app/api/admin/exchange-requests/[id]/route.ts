import { NextResponse } from "next/server";

import { requireAdmin } from "@/lib/admin";
import { isExchangeStatus } from "@/lib/exchange";
import {
  exchangeRequests,
  toPublicExchangeRequest,
} from "@/lib/exchange-server";

// Fit Engine phase: admin decision on a «بدّل المقاس» request from the
// orders screen. PATCH { status: pending|approved|rejected|done }.
// This records the decision ONLY — variant stock is never mutated here
// (see lib/exchange.ts); the admin handles the physical swap and any
// manual stock adjustment themselves.

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  const { id } = await params;

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "طلب غير صالح" }, { status: 400 });
  }
  if (!isExchangeStatus(body?.status)) {
    return NextResponse.json(
      { error: "حالة طلب التبديل مش صالحة." },
      { status: 400 }
    );
  }

  try {
    const row = await exchangeRequests.update({
      where: { id },
      data: {
        status: body.status,
        decidedAt: body.status === "pending" ? null : new Date(),
      },
    });
    return NextResponse.json({ request: toPublicExchangeRequest(row) });
  } catch (error) {
    console.error("[ADMIN_EXCHANGE_PATCH]", error);
    return NextResponse.json(
      { error: "طلب التبديل مش موجود أو حصلت مشكلة. حدّث الصفحة." },
      { status: 404 }
    );
  }
}
