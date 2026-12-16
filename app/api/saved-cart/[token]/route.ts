import { NextResponse } from "next/server";
import { NOT_ARCHIVED_WHERE } from "@/lib/hardening";

import { db } from "@/lib/db";
import {
  classifyRecoveredItem,
  cleanSavedCartLines,
  isRecoveryExpired,
} from "@/lib/smart-recovery";
import {
  savedCarts,
  verifyRecoveryToken,
} from "@/lib/smart-recovery-server";

// Smart-recovery phase: the signed recovery link.
// GET    -> fresh product data for the snapshot lines so the browser
//           can rebuild the cart at CURRENT prices/stock (the stored
//           snapshot is never trusted for money — checkout recomputes
//           anyway, this is display + cart shape only).
// DELETE -> one-tap opt-out: the saved cart is deleted entirely.
// A bad/expired token and a deleted cart look identical (404, no
// enumeration), and no phone/address is ever returned.

async function loadRow(token: string) {
  const id = verifyRecoveryToken(token);
  if (!id) return null;
  return savedCarts.findUnique({ where: { id } });
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  try {
    const row = await loadRow(token);
    if (!row || row.status === "dismissed" || isRecoveryExpired(row.updatedAt)) {
      return NextResponse.json(
        { error: "الرابط ده مش صالح أو السلة اتمسحت." },
        { status: 404 }
      );
    }
    const lines = cleanSavedCartLines(row.items);
    const productIds = Array.from(new Set(lines.map((line) => line.productId)));
    const products = await db.product.findMany({
      where: { id: { in: productIds }, AND: [NOT_ARCHIVED_WHERE] } as never,
      include: {
        variants: { include: { size: { select: { name: true } } } },
        productSizes: true,
      },
    });
    const productById = new Map(products.map((p: any) => [p.id, p]));

    const items: any[] = lines
      .filter((line) => productById.has(line.productId))
      .map((line) => ({
        product: productById.get(line.productId),
        color: line.color,
        size: line.size,
        quantity: line.quantity,
      }));

    // Recover-fix: when a saved piece has NO purchasable variant at
    // all, never dump her on a bare /shop — attach in-stock similar
    // products from the same category so the page can suggest them.
    const unavailableCategoryIds = Array.from(
      new Set(
        items
          .filter(
            (item) =>
              classifyRecoveredItem(
                item.product.variants,
                item.color,
                item.size
              ).state === "unavailable"
          )
          .map((item) => item.product.categoryId)
          .filter(Boolean)
      )
    );
    let similar: any[] = [];
    if (unavailableCategoryIds.length > 0) {
      const candidates = await db.product.findMany({
        where: {
          categoryId: { in: unavailableCategoryIds },
          id: { notIn: productIds },
          AND: [NOT_ARCHIVED_WHERE],
        } as never,
        include: {
          variants: { include: { size: { select: { name: true } } } },
        },
        orderBy: { createdAt: "desc" },
        take: 12,
      });
      similar = candidates
        .filter(
          (p: any) =>
            !p.variants?.length ||
            p.variants.some((v: any) => v.stock > 0)
        )
        .slice(0, 4);
    }

    return NextResponse.json({
      items,
      missingCount: lines.length - items.length,
      status: row.status,
      similar,
    });
  } catch (error) {
    console.error("[SAVED_CART_GET]", error);
    return NextResponse.json(
      { error: "معرفناش نجيب السلة دلوقتي. حاول مرة أخرى." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  try {
    const row = await loadRow(token);
    if (!row) {
      return NextResponse.json(
        { error: "الرابط ده مش صالح أو السلة اتمسحت." },
        { status: 404 }
      );
    }
    await savedCarts.deleteMany({ where: { id: row.id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[SAVED_CART_DELETE]", error);
    return NextResponse.json(
      { error: "معرفناش نمسح السلة دلوقتي. حاول مرة أخرى." },
      { status: 500 }
    );
  }
}
