import { NextResponse } from "next/server";

import { submitQuestion } from "@/lib/reviews-server";

// Q&A phase: ask a product question (anyone; lands pending until the
// admin answers). Spam guard + validation in lib/reviews-server.ts.
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    null;
  try {
    const result = await submitQuestion({
      productId: body?.productId,
      askerName: body?.askerName,
      question: body?.question,
      phone: body?.phone,
      honeypot: body?.website,
      ip,
    });
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error, fieldErrors: result.fieldErrors },
        { status: result.status }
      );
    }
    return NextResponse.json(
      { message: "سؤالك وصل، وهيظهر هنا مع الرد." },
      { status: result.status }
    );
  } catch (error) {
    console.error("Question submit failed:", error);
    return NextResponse.json(
      { error: "حصلت مشكلة واحنا بنبعت السؤال." },
      { status: 500 }
    );
  }
}
