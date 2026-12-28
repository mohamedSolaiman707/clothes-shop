import { NextResponse } from "next/server";

import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { GOVERNORATES } from "@/lib/governorates";
import {
  BOSTA_ENABLED_KEY,
  BOSTA_PICKUP_KEY,
  BOSTA_WEBHOOK_SECRET_HEADER,
  parseBostaPickup,
  validateBostaPickup,
} from "@/lib/bosta";
import {
  bostaWebhookUrl,
  getBostaEnv,
  getBostaSettingsServer,
} from "@/lib/bosta-server";
import { revalidateStoreSettings } from "@/lib/store-settings-map";

// Bosta prep: admin settings for the shipping integration. The API
// key / webhook secret are env-only — this route reports only
// configured-or-not, never a value. PUT saves toggle + pickup;
// enabling requires a complete pickup (validated server-side).
export async function GET() {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  const [settings, env] = await Promise.all([
    getBostaSettingsServer(),
    Promise.resolve(getBostaEnv()),
  ]);
  return NextResponse.json({
    enabled: settings.enabled,
    pickup: settings.pickup,
    keyConfigured: env.keyConfigured,
    secretConfigured: env.secretConfigured,
    mode: env.mode,
    webhookUrl: bostaWebhookUrl(),
    webhookSecretHeader: BOSTA_WEBHOOK_SECRET_HEADER,
  });
}

export async function PUT(req: Request) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  let body: { enabled?: unknown; pickup?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "طلب غير صالح" }, { status: 400 });
  }
  if (typeof body.enabled !== "boolean") {
    return NextResponse.json(
      { error: "تفعيل ربط Bosta لازم يكون تشغيل أو إيقاف" },
      { status: 400 }
    );
  }
  const pickup = parseBostaPickup(body.pickup);
  if (body.enabled) {
    const problem = validateBostaPickup(pickup, GOVERNORATES);
    if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  }
  try {
    await Promise.all([
      db.storeSetting.upsert({
        where: { key: BOSTA_ENABLED_KEY },
        update: { value: String(body.enabled) },
        create: { key: BOSTA_ENABLED_KEY, value: String(body.enabled) },
      }),
      db.storeSetting.upsert({
        where: { key: BOSTA_PICKUP_KEY },
        update: { value: JSON.stringify(pickup) },
        create: { key: BOSTA_PICKUP_KEY, value: JSON.stringify(pickup) },
      }),
    ]);
    revalidateStoreSettings();
    const env = getBostaEnv();
    return NextResponse.json({
      enabled: body.enabled,
      pickup,
      keyConfigured: env.keyConfigured,
      secretConfigured: env.secretConfigured,
      mode: env.mode,
      webhookUrl: bostaWebhookUrl(),
      webhookSecretHeader: BOSTA_WEBHOOK_SECRET_HEADER,
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { error: "تعذر حفظ إعدادات Bosta" },
      { status: 500 }
    );
  }
}
