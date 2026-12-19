import { NextResponse } from "next/server";
import { revalidateAdmin, revalidateCatalog } from "@/lib/revalidate-catalog";

import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";

// Reviews phase: moderate ONE review — approve or reject only. The
// admin cannot edit rating/text/sizeFit (trust boundary): any other
// field in the body is ignored, and only `action` is read.
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  const { id } = await params;
  const body = await req.json().catch(() => null);
  const action = body?.action;
  if (action !== "approve" && action !== "reject") {
    return NextResponse.json({ error: "إجراء غير صالح." }, { status: 400 });
  }
  try {
    const review = await db.review.update({
      where: { id },
      data: {
        status: action === "approve" ? "approved" : "rejected",
        moderatedAt: new Date(),
      },
      select: { id: true, status: true },
    });
    revalidateAdmin(); revalidateCatalog();
    return NextResponse.json({ review });
  } catch (error: any) {
    if (error?.code === "P2025") {
      return NextResponse.json({ error: "التقييم غير موجود." }, { status: 404 });
    }
    console.error("Review moderation failed:", error);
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
    await db.review.delete({ where: { id } });
    revalidateAdmin(); revalidateCatalog();
    return NextResponse.json({ ok: true });
  } catch (error: any) {
    if (error?.code === "P2025") {
      return NextResponse.json({ error: "التقييم غير موجود." }, { status: 404 });
    }
    console.error("Review delete failed:", error);
    return NextResponse.json({ error: "حصلت مشكلة." }, { status: 500 });
  }
}
