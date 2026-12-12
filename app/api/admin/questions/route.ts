import { NextResponse } from "next/server";

import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";

// Q&A phase: admin questions list (pending first by filter). Phone is
// included ONLY here so the owner can reply manually on WhatsApp — it
// is never exposed on the storefront.
export async function GET(req: Request) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  const status = new URL(req.url).searchParams.get("status");
  const where =
    status === "pending" || status === "answered" || status === "rejected"
      ? { status }
      : {};

  const [questions, pendingCount] = await Promise.all([
    db.question.findMany({
      where,
      include: { product: { select: { id: true, title: true } } },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    db.question.count({ where: { status: "pending" } }),
  ]);

  return NextResponse.json({
    questions: questions.map((q: any) => ({ ...q, askerIpHash: undefined })),
    pendingCount,
  });
}
