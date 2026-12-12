import { NextResponse } from "next/server";

import { requireAdmin } from "@/lib/admin";
import { getFashnPrediction, isFashnConfigured } from "@/lib/fashn";

// AI model-photo phase: poll one FASHN prediction (admin only, key
// stays server-side). Returns only status + output URLs.
export async function GET(req: Request) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  if (!isFashnConfigured()) {
    return NextResponse.json(
      { error: "مفتاح FASHN غير مضبوط", code: "FASHN_NOT_CONFIGURED" },
      { status: 503 }
    );
  }
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!id) {
    return NextResponse.json({ error: "معرّف التوليد مفقود" }, { status: 400 });
  }
  try {
    const prediction = await getFashnPrediction(id);
    return NextResponse.json({
      status: prediction.status,
      output: prediction.output ?? [],
      failed: prediction.status === "failed",
    });
  } catch (error) {
    console.error("[AI_MODEL_STATUS]", error);
    return NextResponse.json(
      { error: "تعذر جلب حالة التوليد، أعد المحاولة" },
      { status: 502 }
    );
  }
}
