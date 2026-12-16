import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import {
  isValidEgyptianMobile,
  normalizeEgyptianMobile,
  stockAlertDedupeKey,
} from "@/lib/smart-recovery";
import {
  clientIp,
  rateLimitOk,
  stockAlerts,
} from "@/lib/smart-recovery-server";

// Smart-recovery phase: «علّمني لما يرجع» subscriptions.
// POST   { productId, color?, size?, phone, consent: true }
// DELETE { productId, color?, size?, phone }  (one-tap opt-out)
// The product/variant are re-read from the DB: subscribing to a size
// that is actually in stock is answered honestly («متوفر دلوقتي»)
// instead of storing a pointless alert. Dedupe by unique key.

function parseBody(body: any) {
  return {
    productId: typeof body?.productId === "string" ? body.productId.trim() : "",
    color: typeof body?.color === "string" ? body.color.trim().slice(0, 80) : null,
    size: typeof body?.size === "string" ? body.size.trim().slice(0, 40) : null,
    phone: normalizeEgyptianMobile(
      typeof body?.phone === "string" ? body.phone : ""
    ),
  };
}

export async function POST(req: Request) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "بيانات غير صالحة." }, { status: 400 });
  }

  if (body?.consent !== true) {
    return NextResponse.json(
      { error: "لازم توافق على التنبيه الأول." },
      { status: 400 }
    );
  }
  const { productId, color, size, phone } = parseBody(body);
  if (!productId || !size) {
    return NextResponse.json({ error: "اختر المقاس الأول." }, { status: 400 });
  }
  if (!isValidEgyptianMobile(phone)) {
    return NextResponse.json(
      { error: "اكتب رقم موبايل مصري صحيح من 11 رقم ويبدأ بـ 01." },
      { status: 400 }
    );
  }
  if (!rateLimitOk(`stock-alert:${phone}:${clientIp(req)}`, 20)) {
    return NextResponse.json(
      { error: "حاولت كتير في وقت قصير. استنى شوية وحاول تاني." },
      { status: 429 }
    );
  }

  try {
    const product = await db.product.findUnique({
      where: { id: productId },
      select: {
        id: true,
        title: true,
        archivedAt: true,
        variants: {
          select: {
            id: true,
            color: true,
            stock: true,
            size: { select: { name: true } },
          },
        },
      },
    });
    if (!product || (product as { archivedAt?: Date | null }).archivedAt) {
      return NextResponse.json({ error: "المنتج ده مش موجود." }, { status: 404 });
    }
    const variant = (product.variants ?? []).find(
      (v: any) =>
        (v.color ?? "") === (color ?? "") && (v.size?.name ?? "") === size
    );
    if (!variant) {
      return NextResponse.json(
        { error: "المقاس ده مش متاح للمنتج ده." },
        { status: 400 }
      );
    }
    if (Number(variant.stock ?? 0) > 0) {
      return NextResponse.json({
        ok: true,
        alreadyInStock: true,
        message: "المقاس ده متوفر دلوقتي، تقدر تطلبه على طول.",
      });
    }

    let userId: string | null = null;
    try {
      userId = (await auth())?.userId ?? null;
    } catch {
      userId = null;
    }

    const dedupeKey = stockAlertDedupeKey({ phone, productId, color, size });
    const existing = await stockAlerts.findUnique({ where: { dedupeKey } });
    if (existing) {
      // Re-subscribing after a sent/dismissed alert re-arms it; a
      // waiting one is already exactly what she asked for.
      if (existing.status !== "waiting") {
        await stockAlerts.update({
          where: { id: existing.id },
          data: { status: "waiting", sentAt: null, userId: userId ?? existing.userId },
        });
      }
      return NextResponse.json({
        ok: true,
        message: "تمام، هنعلمك على واتساب أول ما المقاس يرجع.",
      });
    }

    await stockAlerts.create({
      data: {
        productId,
        productName: product.title,
        variantId: variant.id,
        color,
        size,
        phone,
        userId,
        dedupeKey,
        status: "waiting",
      },
    });
    return NextResponse.json({
      ok: true,
      message: "تمام، هنعلمك على واتساب أول ما المقاس يرجع.",
    });
  } catch (error) {
    console.error("[STOCK_ALERT_POST]", error);
    return NextResponse.json(
      { error: "معرفناش نسجل التنبيه دلوقتي. حاول مرة أخرى." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "بيانات غير صالحة." }, { status: 400 });
  }
  const { productId, color, size, phone } = parseBody(body);
  if (!productId || !size || !isValidEgyptianMobile(phone)) {
    return NextResponse.json({ error: "بيانات غير صالحة." }, { status: 400 });
  }
  try {
    const dedupeKey = stockAlertDedupeKey({ phone, productId, color, size });
    await stockAlerts.deleteMany({ where: { dedupeKey } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[STOCK_ALERT_DELETE]", error);
    return NextResponse.json(
      { error: "معرفناش نلغي التنبيه دلوقتي. حاول مرة أخرى." },
      { status: 500 }
    );
  }
}
