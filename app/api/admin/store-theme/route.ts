import { NextResponse } from "next/server";

import { requireAdmin } from "@/lib/admin";
import { revalidateStoreSettings } from "@/lib/store-settings-map";
import { db } from "@/lib/db";
import {
  GIFT_WRAP_FEE_KEY,
  STORE_THEME_KEY,
  isValidGiftWrapFee,
  parseStoreTheme,
} from "@/lib/kids-theme";
import {
  getGiftWrapFeeServer,
  getStoreThemeServer,
} from "@/lib/store-settings-server";

// Store identity + gift wrap fee. GET reports both settings; PUT
// saves either/both (admin only). ZOMA is the default/only
// storefront identity; "kids" is an advanced fallback and a legacy
// "street" value maps to "zoma" (never stored back as street).
export async function GET() {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  const [theme, giftWrapFee] = await Promise.all([
    getStoreThemeServer(),
    getGiftWrapFeeServer(),
  ]);
  return NextResponse.json({ theme, giftWrapFee });
}

export async function PUT(req: Request) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  let body: { theme?: unknown; giftWrapFee?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "طلب غير صالح" }, { status: 400 });
  }

  const writes: Array<Promise<unknown>> = [];
  if (body.theme !== undefined) {
    if (body.theme !== "kids" && body.theme !== "zoma") {
      return NextResponse.json(
        { error: "الهوية لازم تكون ZOMA أو أطفال (خيار متقدم)" },
        { status: 400 }
      );
    }
    const theme = parseStoreTheme(body.theme);
    writes.push(
      db.storeSetting.upsert({
        where: { key: STORE_THEME_KEY },
        update: { value: theme },
        create: { key: STORE_THEME_KEY, value: theme },
      })
    );
  }
  if (body.giftWrapFee !== undefined) {
    if (!isValidGiftWrapFee(body.giftWrapFee)) {
      return NextResponse.json(
        { error: "رسوم تغليف الهدية لازم تكون رقم من 0 ل 1000 جنيه" },
        { status: 400 }
      );
    }
    writes.push(
      db.storeSetting.upsert({
        where: { key: GIFT_WRAP_FEE_KEY },
        update: { value: String(body.giftWrapFee) },
        create: { key: GIFT_WRAP_FEE_KEY, value: String(body.giftWrapFee) },
      })
    );
  }
  if (writes.length === 0) {
    return NextResponse.json({ error: "مفيش إعداد للحفظ" }, { status: 400 });
  }

  try {
    await Promise.all(writes);
    revalidateStoreSettings();
    const [theme, giftWrapFee] = await Promise.all([
      getStoreThemeServer(),
      getGiftWrapFeeServer(),
    ]);
    return NextResponse.json({ theme, giftWrapFee });
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { error: "تعذر حفظ هوية المتجر" },
      { status: 500 }
    );
  }
}
