import { NextResponse } from "next/server";

import { WHATSAPP_NUMBER } from "@/lib/brand";
import { normalizePhoneForTracking } from "@/lib/tracking";
import {
  checkRateLimit,
  clientIpFromRequest,
  RATE_LIMIT_MESSAGE,
} from "@/lib/rate-limit-server";

// ZOMA tracking privacy: a phone number alone is public knowledge, so
// this endpoint NEVER looks up or discloses order existence/status.
// It only rate-limits and hands back a WhatsApp verification link.
// The customer must send it from her own WhatsApp number; the store
// compares the sender with the order phone before replying with the
// signed tracking link. The response is identical whether or not any
// order exists for the typed number (no enumeration oracle).
export async function POST(req: Request) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    body = {};
  }
  const phone = normalizePhoneForTracking(body?.phone);
  const [ipAllowed, phoneAllowed] = await Promise.all([
    checkRateLimit("trackingPhoneOnlyPerIp", clientIpFromRequest(req)),
    /^01\d{9}$/.test(phone)
      ? checkRateLimit("trackingPhoneOnlyPerPhone", phone)
      : Promise.resolve(true),
  ]);
  if (!ipAllowed || !phoneAllowed) {
    return NextResponse.json({ error: RATE_LIMIT_MESSAGE }, { status: 429 });
  }
  if (!/^01\d{9}$/.test(phone)) {
    return NextResponse.json(
      { error: "اكتبي رقم موبايل مصري صحيح من 11 رقم يبدأ بـ01." },
      { status: 400 }
    );
  }
  const message =
    `أهلًا ZOMA، عايزة رابط تتبع طلبي. ` +
    `رقم الطلب مسجل على ${phone}، وببعت لكم من نفس الرقم على واتساب للتحقق. ` +
    `من فضلكم ابعتوا رابط التتبع هنا بعد ما تتأكدوا إن رقم المرسل هو نفس الرقم.`;
  return NextResponse.json({
    ok: true,
    message:
      "لحماية خصوصيتك مش هنعرض حالة الطلب برقم الموبايل بس. ابعتي الرسالة الجاهزة من واتساب رقمك، وهنرد عليكي برابط التتبع بعد التحقق من رقم المرسل.",
    whatsappUrl: `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`,
  });
}
