import Stripe from "stripe";

import { stripe } from "@/lib/stripe";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { CartItem } from "@/hooks/use-cart";
import {
  resolveCartLines,
  tryDecrementStock,
  releaseStock,
  stockConflictMessage,
} from "@/lib/stock";

const base_URL = "https://mo-clothes-shop-images.s3.eu-north-1.amazonaws.com";

export async function POST(req: Request) {
  const { items } = await req.json();

  if (!items || items.length === 0) {
    return NextResponse.json("Product its are required", { status: 400 });
  }

  // Stock-guard phase: reserve variant stock BEFORE creating the order.
  // Variants are resolved on the server from (product id + color + size);
  // each decrement is a conditional atomic update (see lib/stock.ts), so
  // two simultaneous checkouts cannot both take the last piece. If any
  // line cannot be fully reserved, nothing is decremented, no order is
  // created, and the customer gets a clear Arabic 409.
  const resolved = await resolveCartLines(items as CartItem[]);
  if (!resolved.ok) {
    return NextResponse.json(
      { error: stockConflictMessage(resolved.productTitle) },
      { status: 409 }
    );
  }

  const decremented = await tryDecrementStock(resolved.wanted);
  if (!decremented.ok) {
    return NextResponse.json(
      { error: stockConflictMessage(decremented.productTitle) },
      { status: 409 }
    );
  }

  const line_items: Stripe.Checkout.SessionCreateParams.LineItem[] = [];

  items.forEach((product: CartItem) => {
    line_items.push({
      quantity: product.quantity,
      price_data: {
        currency: "USD",
        product_data: {
          name: product.title,
          images: [`${base_URL}${product.imageURLs[0]}`],
        },
        unit_amount: +product.price * 100,
      },
    });
  });

  try {
    const order = await db.order.create({
      data: {
        isPaid: false,
        orderItems: {
          // Stock-guard phase: record quantity/color/size and the
          // server-resolved variant id per line, so cancelling this
          // order can return exactly what was reserved.
          create: resolved.lines.map(({ item, quantity, variantId }) => ({
            productName: item.title,
            quantity,
            color: item.color ?? null,
            size: item.size ?? null,
            variantId,
            product: {
              connect: {
                id: item.id,
              },
            },
          })),
        },
      },
    });

    const session = await stripe.checkout.sessions.create({
      line_items,
      mode: "payment",
      billing_address_collection: "required",
      phone_number_collection: {
        enabled: true,
      },
      success_url: `${process.env.FRONTEND_STORE_URL}/cart?success=1`,
      cancel_url: `${process.env.FRONTEND_STORE_URL}/cart?canceled=1`,
      metadata: {
        orderdId: order.id,
      },
    });
    return NextResponse.json({ url: session.url });
  } catch (error) {
    // Anything failing after the reservation (order create, Stripe
    // session) must not leak the decremented stock.
    await releaseStock(resolved.wanted);
    console.error("Checkout failed after stock reservation:", error);
    return NextResponse.json(
      { error: "حدث خطأ أثناء إتمام الشراء. حاول مرة أخرى." },
      { status: 500 }
    );
  }
}
