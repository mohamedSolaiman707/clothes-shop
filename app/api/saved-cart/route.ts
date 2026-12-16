import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

import { resolveCartLines, type CheckoutItemInput } from "@/lib/stock";
import { toInputJson } from "@/lib/prisma-json";
import {
  cartSignature,
  isValidEgyptianMobile,
  normalizeEgyptianMobile,
  savedCartSubtotal,
  type SavedCartLine,
} from "@/lib/smart-recovery";
import {
  clientIp,
  rateLimitOk,
  savedCarts,
} from "@/lib/smart-recovery-server";

// Smart-recovery phase: save a consented cart snapshot.
// POST { phone, consent: true, source: "cart"|"checkout",
//        customerName?, items: [{productId,color,size,quantity}] }
//
// Consent contract: nothing is stored without consent === true (the
// cart opt-in button or the checkout reminder checkbox). Identifiers
// only from the browser — titles/prices are recomputed from the DB
// via resolveCartLines, exactly like checkout. Re-saving the same
// cart for the same phone updates the one open row.

const MAX_ITEMS = 50;

export async function POST(req: Request) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "بيانات غير صالحة." }, { status: 400 });
  }

  if (body?.consent !== true) {
    return NextResponse.json(
      { error: "لازم توافق على حفظ السلة والتذكير الأول." },
      { status: 400 }
    );
  }

  const phone = normalizeEgyptianMobile(
    typeof body?.phone === "string" ? body.phone : ""
  );
  if (!isValidEgyptianMobile(phone)) {
    return NextResponse.json(
      { error: "اكتب رقم موبايل مصري صحيح من 11 رقم ويبدأ بـ 01." },
      { status: 400 }
    );
  }

  if (!Array.isArray(body?.items) || body.items.length === 0) {
    return NextResponse.json({ error: "سلتك فارغة." }, { status: 400 });
  }
  if (body.items.length > MAX_ITEMS) {
    return NextResponse.json(
      { error: "عدد بنود السلة كبير جدًا." },
      { status: 400 }
    );
  }

  if (!rateLimitOk(`saved-cart:${phone}:${clientIp(req)}`, 10)) {
    return NextResponse.json(
      { error: "حاولت كتير في وقت قصير. استنى شوية وحاول تاني." },
      { status: 429 }
    );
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
      quantity > 99
    ) {
      return NextResponse.json(
        { error: "فيه بند غير صالح في سلتك. راجع السلة وحاول مرة أخرى." },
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

  const source = body?.source === "checkout" ? "checkout" : "cart";
  const customerName =
    typeof body?.customerName === "string"
      ? body.customerName.trim().slice(0, 80) || null
      : null;

  try {
    const resolved = await resolveCartLines(items);
    if (!resolved.ok) {
      return NextResponse.json(
        { error: resolved.error },
        { status: resolved.status }
      );
    }

    const lines: SavedCartLine[] = resolved.lines.map((line) => ({
      productId: line.productId,
      title: line.productTitle,
      color: line.color,
      size: line.size,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      variantId: line.variantId,
    }));
    const signature = cartSignature(lines);
    const subtotal = savedCartSubtotal(lines);

    let userId: string | null = null;
    try {
      userId = (await auth())?.userId ?? null;
    } catch {
      userId = null;
    }

    const existing = await savedCarts.findFirst({
      where: { phone, signature, status: { in: ["pending", "contacted"] } },
    });

    const row = existing
      ? await savedCarts.update({
          where: { id: existing.id },
          data: {
            customerName: customerName ?? existing.customerName,
            userId: userId ?? existing.userId,
            source,
            items: toInputJson(lines),
            subtotal,
          },
        })
      : await savedCarts.create({
          data: {
            phone,
            customerName,
            userId,
            source,
            items: toInputJson(lines),
            subtotal,
            signature,
            status: "pending",
          },
        });

    // Review-fixes: never hand the recovery link back to whoever
    // submitted the phone — it goes only to the admin queue / the
    // WhatsApp message to that number.
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[SAVED_CART_POST]", error);
    return NextResponse.json(
      { error: "معرفناش نحفظ السلة دلوقتي. حاول مرة أخرى." },
      { status: 500 }
    );
  }
}
