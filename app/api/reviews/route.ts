import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

import { submitReview } from "@/lib/reviews-server";

// Reviews phase: create/edit a verified review. The delivered-order +
// ownership guard lives in lib/reviews-server.ts (submitReview) — this
// route only resolves the caller's Clerk userId (null for guests, who
// authenticate with the signed tracking token in the body instead).
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  let userId: string | null = null;
  try {
    userId = (await auth())?.userId ?? null;
  } catch {
    userId = null;
  }

  try {
    const result = await submitReview({
      orderItemId: body?.orderItemId,
      rating: body?.rating,
      text: body?.text,
      sizeFit: body?.sizeFit,
      userId,
      trackingToken: body?.trackingToken,
    });
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error, fieldErrors: result.fieldErrors },
        { status: result.status }
      );
    }
    return NextResponse.json(
      {
        review: result.review,
        message:
          result.status === 201
            ? "شكرًا! تقييمك وصل وهيظهر بعد مراجعته."
            : "اتعدّل تقييمك وهيظهر بعد مراجعته.",
      },
      { status: result.status }
    );
  } catch (error) {
    console.error("Review submit failed:", error);
    return NextResponse.json(
      { error: "حصلت مشكلة واحنا بنحفظ التقييم." },
      { status: 500 }
    );
  }
}
