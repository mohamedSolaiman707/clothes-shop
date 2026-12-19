import { NextResponse } from "next/server";

import { requireAdmin } from "@/lib/admin";
import { revalidateStoreSettings } from "@/lib/store-settings-map";
import { db } from "@/lib/db";
import { isFashnConfigured } from "@/lib/fashn";
import { AI_MODEL_PANEL_KEY } from "@/lib/hardening";
import { getAiModelPanelEnabledServer } from "@/lib/store-settings-server";

// AI model-photo phase: lets the admin panel show setup guidance
// instead of a dead button when FASHN_API_KEY is missing. Returns
// booleans only — never the key.
//
// Hardening (Group B): the PAID panel is gated behind the
// StoreSetting "ai_model_panel_enabled" (default OFF). GET reports
// the gate so the panel can stay hidden; PUT (admin, from the
// settings screen) flips it knowingly.
export async function GET() {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  return NextResponse.json({
    configured: isFashnConfigured(),
    enabled: await getAiModelPanelEnabledServer(),
  });
}

export async function PUT(req: Request) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  let body: { enabled?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "طلب غير صالح" }, { status: 400 });
  }
  if (typeof body.enabled !== "boolean") {
    return NextResponse.json(
      { error: "قيمة التفعيل لازم تكون true أو false" },
      { status: 400 }
    );
  }
  try {
    await db.storeSetting.upsert({
      where: { key: AI_MODEL_PANEL_KEY },
      update: { value: body.enabled ? "true" : "false" },
      create: {
        key: AI_MODEL_PANEL_KEY,
        value: body.enabled ? "true" : "false",
      },
    });
    revalidateStoreSettings();
    return NextResponse.json({ enabled: body.enabled });
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { error: "تعذر حفظ إعداد لوحة الذكاء الاصطناعي" },
      { status: 500 }
    );
  }
}
