import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { getAdminAlertCount } from "@/lib/analytics-server";
import { db } from "@/lib/db";

// Admin analytics phase: sidebar badge count (pending-old +
// shipped-old + low-stock + featured-out), same rules as the
// dashboard alerts section.
// Hardening Group C: pending counters for the grouped sidebar
// (new orders / pending reviews / unanswered questions). Each count
// degrades to 0 on its own so a not-yet-pushed table never breaks
// the sidebar. Recovery queue keeps its own summary endpoint.
async function safeCount(run: () => Promise<number>): Promise<number> {
  try {
    return await run();
  } catch {
    return 0;
  }
}

export async function GET() {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  const [count, newOrders, pendingReviews, unansweredQuestions] =
    await Promise.all([
      getAdminAlertCount(),
      safeCount(() =>
        db.order.count({
          where: {
            status: { in: ["pending_confirmation", "pending_payment"] },
          } as never,
        })
      ),
      safeCount(() =>
        (db as never as { review: { count: (a: unknown) => Promise<number> } }).review.count({
          where: { status: "pending" },
        })
      ),
      safeCount(() =>
        (db as never as { question: { count: (a: unknown) => Promise<number> } }).question.count({
          where: { status: "pending" },
        })
      ),
    ]);
  return NextResponse.json({
    count,
    counters: { newOrders, pendingReviews, unansweredQuestions },
  });
}
