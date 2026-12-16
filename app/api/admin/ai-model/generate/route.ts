import { NextResponse } from "next/server";

import { getAdminUser } from "@/lib/admin";
import { db } from "@/lib/db";
import { resolveImageUrl } from "@/lib/images";
import { isFashnConfigured, startFashnGeneration } from "@/lib/fashn";
import { getAiModelPanelEnabledServer } from "@/lib/store-settings-server";
import {
  estimateAiCredits,
  isAiAngle,
  isAiBackground,
  isAiModelPreset,
  type AiAngle,
} from "@/lib/ai-model-shared";

// AI model-photo phase: start a FASHN product-to-model generation
// batch (one prediction per requested angle) for a product. Admin
// only; the FASHN key never leaves the server. Nothing is published
// here — results come back through /status and only an explicit
// owner approval (/approve) adds an image to the gallery.

function dailyImageCap(): number {
  const raw = Number(process.env.AI_MODEL_DAILY_IMAGE_CAP);
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 24;
}

export async function POST(req: Request) {
  const admin = await getAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "غير مصرّح" }, { status: 401 });
  }
  // Paid-panel gate (default OFF): generation is blocked server-side
  // too, not just hidden in the UI.
  if (!(await getAiModelPanelEnabledServer())) {
    return NextResponse.json(
      {
        error:
          "لوحة توليد صور الذكاء الاصطناعي مقفولة حاليًا. فعّلها من الإعدادات لو عايز تستخدمها — التوليد مدفوع بالكريديت.",
        code: "AI_PANEL_DISABLED",
      },
      { status: 403 }
    );
  }
  if (!isFashnConfigured()) {
    return NextResponse.json(
      {
        error:
          "مفتاح FASHN غير مضبوط. أضف FASHN_API_KEY في متغيرات البيئة (.env محليًا وVercel للإنتاج) ثم أعد المحاولة.",
        code: "FASHN_NOT_CONFIGURED",
      },
      { status: 503 }
    );
  }

  let body: {
    productId?: unknown;
    sourceImageUrl?: unknown;
    sourceImageData?: unknown;
    preset?: unknown;
    background?: unknown;
    angles?: unknown;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "طلب غير صالح" }, { status: 400 });
  }

  const productId = typeof body.productId === "string" ? body.productId : "";
  const preset = isAiModelPreset(body.preset) ? body.preset : null;
  const background = isAiBackground(body.background) ? body.background : null;
  const angles: AiAngle[] = Array.isArray(body.angles)
    ? Array.from(new Set(body.angles.filter(isAiAngle)))
    : [];
  if (!productId || !preset || !background || angles.length === 0) {
    return NextResponse.json(
      { error: "اختر صورة المصدر والموديل والخلفية وزاوية واحدة على الأقل" },
      { status: 400 }
    );
  }

  const product = await db.product.findUnique({
    where: { id: productId },
    select: { id: true, imageURLs: true, images: true },
  });
  if (!product) {
    return NextResponse.json({ error: "المنتج غير موجود" }, { status: 404 });
  }

  // Source garment image: either an existing gallery image of THIS
  // product (validated against stored URLs) or a fresh upload sent as
  // a data URI (FASHN accepts data URIs; capped to keep payloads sane).
  let productImage: string | null = null;
  if (typeof body.sourceImageData === "string" && body.sourceImageData) {
    const data = body.sourceImageData;
    if (!/^data:image\/(jpeg|jpg|png|webp);base64,/.test(data)) {
      return NextResponse.json(
        { error: "صورة المصدر لازم تكون JPG أو PNG أو WebP" },
        { status: 400 }
      );
    }
    if (data.length > 12_000_000) {
      return NextResponse.json(
        { error: "صورة المصدر كبيرة جدًا (الحد حوالي 9 ميجا)" },
        { status: 400 }
      );
    }
    productImage = data;
  } else if (typeof body.sourceImageUrl === "string" && body.sourceImageUrl) {
    const stored = new Set<string>([
      ...((product.imageURLs ?? []) as string[]),
      ...((product.images ?? []) as { url: string }[]).map((i) => i.url),
    ]);
    if (!stored.has(body.sourceImageUrl)) {
      return NextResponse.json(
        { error: "صورة المصدر مش من صور المنتج ده" },
        { status: 400 }
      );
    }
    productImage = resolveImageUrl(body.sourceImageUrl);
  }
  if (!productImage) {
    return NextResponse.json(
      { error: "اختر صورة مصدر أو ارفع صورة القطعة" },
      { status: 400 }
    );
  }

  // Cost control: per-product daily image cap (env-tunable). Counted
  // from today's generation logs (UTC day) before starting anything.
  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);
  const todaysLogs = await db.aiGenerationLog.findMany({
    where: { productId, createdAt: { gte: startOfDay } },
    select: { angles: true },
  });
  const usedToday = todaysLogs.reduce(
    (sum: number, log: { angles: string[] }) => sum + log.angles.length,
    0
  );
  const cap = dailyImageCap();
  if (usedToday + angles.length > cap) {
    return NextResponse.json(
      {
        error: `وصلت لحد التوليد اليومي للمنتج ده (${cap} صورة في اليوم، استخدمت ${usedToday}). جرّب بكرة أو ارفع الحد من AI_MODEL_DAILY_IMAGE_CAP.`,
        code: "DAILY_CAP",
      },
      { status: 429 }
    );
  }

  const creditsEstimate = estimateAiCredits(angles.length);
  const log = await db.aiGenerationLog.create({
    data: {
      productId,
      adminUserId: admin.id,
      preset,
      background,
      angles,
      creditsEstimate,
      status: "started",
    },
  });

  // One seed per batch: best-effort identity consistency across angles.
  const seed = Math.floor(Math.random() * 2 ** 31);
  const jobs: { angle: AiAngle; predictionId: string }[] = [];
  try {
    for (const angle of angles) {
      const predictionId = await startFashnGeneration({
        productImage,
        preset,
        background,
        angle,
        seed,
      });
      jobs.push({ angle, predictionId });
    }
  } catch (error) {
    await db.aiGenerationLog
      .update({ where: { id: log.id }, data: { status: "failed" } })
      .catch(() => null);
    console.error("[AI_MODEL_GENERATE]", error);
    return NextResponse.json(
      {
        error:
          "تعذر بدء التوليد من FASHN. تأكد من المفتاح ورصيد الكريديت ثم أعد المحاولة — لم يتم نشر أي صورة.",
      },
      { status: 502 }
    );
  }

  return NextResponse.json({ jobs, creditsEstimate, logId: log.id });
}
