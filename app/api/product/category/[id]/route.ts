import { db } from "@/lib/db";
import { NOT_ARCHIVED_WHERE } from "@/lib/hardening";
import { NextResponse } from "next/server";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const product = await db.product.findMany({
      where: {
        category: id,
        AND: [NOT_ARCHIVED_WHERE],
      } as never,
      // Design phase: variants included for product-card stock badges
      // (additive, same as the main product list endpoint).
      include: {
        // Quick-fixes phase: same additive size data as the main list
        // endpoint, for the shop size filter.
        variants: { include: { size: { select: { name: true } } } },
        productSizes: true,
      },
    });

    return NextResponse.json(product);
  } catch (error) {
    return NextResponse.json({ error: "Error getting product" }, { status: 500 });
  }
}
