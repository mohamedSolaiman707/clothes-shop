import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import {
  FREE_SHIPPING_THRESHOLD_KEY,
  GOVERNORATES,
} from "@/lib/governorates";

// Phase 2: shipping rates per governorate + free-shipping threshold.
// GET is public (the storefront cart needs it). PUT is admin-only.
// Phase 4: the guard is lib/admin's requireAdmin (Clerk publicMetadata) —
// the Phase 2 version checked unsafeMetadata, which users can set on
// themselves from the browser.

async function buildShippingResponse() {
  const [rows, setting] = await Promise.all([
    db.shippingRate.findMany(),
    db.storeSetting.findUnique({
      where: { key: FREE_SHIPPING_THRESHOLD_KEY },
    }),
  ]);

  const priceByGovernorate = new Map<string, number>(
    rows.map((row: { governorate: string; price: number }) => [
      row.governorate,
      row.price,
    ])
  );

  const rates = GOVERNORATES.map((governorate) => ({
    governorate,
    price: priceByGovernorate.get(governorate) ?? 0,
  }));

  const parsedThreshold = setting ? Number(setting.value) : 0;

  return {
    rates,
    freeShippingThreshold:
      Number.isNaN(parsedThreshold) || parsedThreshold < 0
        ? 0
        : parsedThreshold,
  };
}

export async function GET() {
  try {
    const data = await buildShippingResponse();
    return NextResponse.json(data);
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { error: "Error getting shipping rates." },
      { status: 500 }
    );
  }
}

export async function PUT(req: Request) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  try {
    const body = await req.json();
    const rates = Array.isArray(body?.rates) ? body.rates : [];
    const threshold = Number(body?.freeShippingThreshold);

    for (const rate of rates) {
      const governorate = String(rate?.governorate ?? "");
      const price = Number(rate?.price);

      if (!(GOVERNORATES as readonly string[]).includes(governorate)) {
        return NextResponse.json(
          { error: `Unknown governorate: ${governorate}` },
          { status: 400 }
        );
      }
      if (Number.isNaN(price) || price < 0) {
        return NextResponse.json(
          { error: `Invalid price for governorate: ${governorate}` },
          { status: 400 }
        );
      }

      await db.shippingRate.upsert({
        where: { governorate },
        update: { price },
        create: { governorate, price },
      });
    }

    if (body?.freeShippingThreshold !== undefined) {
      if (Number.isNaN(threshold) || threshold < 0) {
        return NextResponse.json(
          { error: "Invalid free shipping threshold" },
          { status: 400 }
        );
      }
      await db.storeSetting.upsert({
        where: { key: FREE_SHIPPING_THRESHOLD_KEY },
        update: { value: String(threshold) },
        create: { key: FREE_SHIPPING_THRESHOLD_KEY, value: String(threshold) },
      });
    }

    const data = await buildShippingResponse();
    return NextResponse.json(data);
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { error: "Error updating shipping rates." },
      { status: 500 }
    );
  }
}
