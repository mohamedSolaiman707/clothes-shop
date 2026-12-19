import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { getAdminAlertCount } from "@/lib/analytics-server";
import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { ADMIN_CACHE_TAG } from "@/lib/revalidate-catalog";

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

// Admin-speed: sidebar counters cached 30s, tag-invalidated on
// order/review/question mutations.
const getCounters = unstable_cache(
  async () => {
    const [newOrders, pendingReviews, unansweredQuestions] =
      await Promise.all([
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
    return { newOrders, pendingReviews, unansweredQuestions };
  },
  ["admin-sidebar-counters"],
  { revalidate: 30, tags: [ADMIN_CACHE_TAG] }
);

export async function GET() {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  const [count, counters] = await Promise.all([
    getAdminAlertCount(),
    getCounters(),
  ]);
  return NextResponse.json({
    count,
    counters,
  });
}
