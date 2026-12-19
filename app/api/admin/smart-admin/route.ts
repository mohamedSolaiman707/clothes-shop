import { NextResponse } from "next/server";
import { revalidateAdmin, revalidateProduct } from "@/lib/revalidate-catalog";
import { refreshProductScaleFields } from "@/lib/catalog-counters-server";

import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { validateForecastSettings } from "@/lib/inventory-forecast";
import {
  BRACKET_PLACEHOLDER_ERROR,
  hasBracketPlaceholder,
} from "@/lib/auto-copy";
import {
  getSmartAdminDataServer,
  saveForecastSettingsServer,
} from "@/lib/smart-admin-server";

// Smart-admin phase: «المخزون الذكي» + auto-copy approval.
// GET = forecast + missing-copy queue (or ?summary=1 for badges).
// PUT = forecast settings (lead time / cover days), validated.
// POST = approve copy fields for one product — only fields the
// admin explicitly approved are written, never a silent overwrite.

export async function GET(req: Request) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  const data = await getSmartAdminDataServer();
  if (new URL(req.url).searchParams.get("summary") === "1") {
    return NextResponse.json({
      urgentCount: data.urgentCount,
      missingCopyCount: data.missingCopy.length,
    });
  }
  return NextResponse.json(data);
}

export async function PUT(req: Request) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "طلب غير صالح" }, { status: 400 });
  }
  const checked = validateForecastSettings(body);
  if (!checked.ok) {
    return NextResponse.json({ error: checked.error }, { status: 400 });
  }
  await saveForecastSettingsServer(checked.settings);
  revalidateAdmin();
  return NextResponse.json({ settings: checked.settings });
}

const cleanField = (v: unknown, max: number) =>
  typeof v === "string" ? v.trim().slice(0, max) : null;

export async function POST(req: Request) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "طلب غير صالح" }, { status: 400 });
  }
  const productId = typeof body.productId === "string" ? body.productId : "";
  if (!productId) {
    return NextResponse.json({ error: "منتج غير محدد" }, { status: 400 });
  }
  const data: Record<string, string> = {};
  const description = cleanField(body.description, 4000);
  const seoTitle = cleanField(body.seoTitle, 120);
  const seoDescription = cleanField(body.seoDescription, 300);
  if (
    hasBracketPlaceholder(description) ||
    hasBracketPlaceholder(seoTitle) ||
    hasBracketPlaceholder(seoDescription)
  ) {
    return NextResponse.json(
      { error: BRACKET_PLACEHOLDER_ERROR },
      { status: 400 }
    );
  }
  if (description) data.description = description;
  if (seoTitle) data.seoTitle = seoTitle;
  if (seoDescription) data.seoDescription = seoDescription;
  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: "مفيش حاجة معتمدة للحفظ" }, { status: 400 });
  }
  const product = await db.product.findUnique({
    where: { id: productId },
    select: { id: true },
  });
  if (!product) {
    return NextResponse.json({ error: "المنتج مش موجود" }, { status: 404 });
  }
  await db.product.update({ where: { id: productId }, data });
  await refreshProductScaleFields(productId);
  revalidateAdmin();
  revalidateProduct(productId);
  return NextResponse.json({ ok: true, saved: Object.keys(data) });
}
