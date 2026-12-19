import { NextResponse } from "next/server";
import { revalidateAdmin, revalidateCatalog } from "@/lib/revalidate-catalog";

import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import type { QuestionStatus } from "@/lib/reviews";

// Q&A phase: answer+publish, reject, or delete one question. Answering
// requires a non-empty answer; only answered rows show storefront.
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  const { id } = await params;
  const body = await req.json().catch(() => null);
  const action = body?.action;

  // Typed update payload (structural mirror of the Prisma enum) —
  // Record<string, unknown> is rejected by the real Prisma client.
  let data: { answer?: string; status: QuestionStatus; answeredAt?: Date };
  if (action === "answer") {
    const answer = typeof body?.answer === "string" ? body.answer.trim() : "";
    if (answer.length < 2) {
      return NextResponse.json(
        { error: "اكتب الرد الأول.", fieldErrors: { answer: "الرد مطلوب." } },
        { status: 400 }
      );
    }
    if (answer.length > 1000) {
      return NextResponse.json(
        { error: "الرد طويل أوي — 1000 حرف بالكتير." },
        { status: 400 }
      );
    }
    data = { answer, status: "answered", answeredAt: new Date() };
  } else if (action === "reject") {
    data = { status: "rejected" };
  } else {
    return NextResponse.json({ error: "إجراء غير صالح." }, { status: 400 });
  }

  try {
    const question = await db.question.update({
      where: { id },
      data,
      select: { id: true, status: true, answer: true },
    });
    revalidateAdmin(); revalidateCatalog();
    return NextResponse.json({ question });
  } catch (error: any) {
    if (error?.code === "P2025") {
      return NextResponse.json({ error: "السؤال غير موجود." }, { status: 404 });
    }
    console.error("Question moderation failed:", error);
    return NextResponse.json({ error: "حصلت مشكلة." }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  const { id } = await params;
  try {
    await db.question.delete({ where: { id } });
    revalidateAdmin(); revalidateCatalog();
    return NextResponse.json({ ok: true });
  } catch (error: any) {
    if (error?.code === "P2025") {
      return NextResponse.json({ error: "السؤال غير موجود." }, { status: 404 });
    }
    console.error("Question delete failed:", error);
    return NextResponse.json({ error: "حصلت مشكلة." }, { status: 500 });
  }
}
