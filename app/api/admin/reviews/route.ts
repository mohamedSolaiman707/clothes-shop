import { NextResponse } from "next/server";

import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";

// Reviews phase: admin moderation list. TRUST BOUNDARY: the admin can
// approve / reject / delete a review but can NEVER edit its stars or
// text — there is deliberately no such endpoint (see [id]/route.ts).
export async function GET(req: Request) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  const status = new URL(req.url).searchParams.get("status");
  const where =
    status === "pending" || status === "approved" || status === "rejected"
      ? { status }
      : {};

  const [reviews, pendingCount] = await Promise.all([
    db.review.findMany({
      where,
      include: {
        product: { select: { id: true, title: true } },
        order: { select: { orderNumber: true, customerName: true } },
        orderItem: { select: { color: true, size: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    db.review.count({ where: { status: "pending" } }),
  ]);

  return NextResponse.json({ reviews, pendingCount });
}
