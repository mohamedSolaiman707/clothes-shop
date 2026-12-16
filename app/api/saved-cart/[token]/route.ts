import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { cleanSavedCartLines } from "@/lib/smart-recovery";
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
    if (!row || row.status === "dismissed") {
      return NextResponse.json(
        { error: "الرابط ده مش صالح أو السلة اتمسحت." },
        { status: 404 }
      );
    }
    const lines = cleanSavedCartLines(row.items);
    const productIds = Array.from(new Set(lines.map((line) => line.productId)));
    const products = await db.product.findMany({
      where: { id: { in: productIds } },
      include: {
        variants: { include: { size: { select: { name: true } } } },
        productSizes: true,
      },
    });
    const productById = new Map(products.map((p: any) => [p.id, p]));

    const items = lines
      .filter((line) => productById.has(line.productId))
      .map((line) => ({
        product: productById.get(line.productId),
        color: line.color,
        size: line.size,
        quantity: line.quantity,
      }));

    return NextResponse.json({
      items,
      missingCount: lines.length - items.length,
      status: row.status,
    });
  } catch (error) {
    console.log("[SAVED_CART_GET]", error);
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
    console.log("[SAVED_CART_DELETE]", error);
    return NextResponse.json(
      { error: "معرفناش نمسح السلة دلوقتي. حاول مرة أخرى." },
      { status: 500 }
    );
  }
}
