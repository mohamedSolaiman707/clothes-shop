import { NextResponse } from "next/server";
import { revalidateProduct } from "@/lib/revalidate-catalog";
import { refreshProductScaleFields } from "@/lib/catalog-counters-server";

import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { validateGarmentFitInput } from "@/lib/fit-engine";
import { toInputJson } from "@/lib/prisma-json";
import { agePresetById, parseProductGender } from "@/lib/kids-theme";

// Fit Engine phase («مساعد المقاس»): admin save of one product's fit
// data — cut type, fabric stretch and real garment measurements per
// size. Separate partial-save route (same pattern as creative/route):
// the main product edit form never sends these fields, so it can never
// wipe them, and saving fit data never touches price/stock/images.
//
// PUT JSON { fitType, fabricStretch, deviation, measurements: [{ size, chestCm,
// waistCm, lengthCm }] } — chest/waist are FLAT widths in cm.
// Measurements must belong to sizes this product is actually sold in;
// empty measurements clear the stored rows (fit engine then honestly
// falls back to the category size guide / general table).

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ productId: string }> }
) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  const { productId } = await params;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "طلب غير صالح" }, { status: 400 });
  }
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "طلب غير صالح" }, { status: 400 });
  }

  const product = await db.product.findUnique({
    where: { id: productId },
    include: {
      variants: { include: { size: { select: { name: true } } } },
      productSizes: true,
    },
  });
  if (!product) {
    return NextResponse.json({ error: "المنتج غير موجود" }, { status: 404 });
  }

  const allowedSizes = Array.from(
    new Set(
      [
        ...((product as any).variants ?? []).map(
          (v: any) => v.size?.name ?? ""
        ),
        ...((product as any).productSizes ?? []).map(
          (ps: any) => ps.name ?? ""
        ),
      ]
        .map((name: string) => String(name).trim())
        .filter(Boolean)
    )
  );

  // Kids theme: optional age preset ("" clears). Unknown id = 400.
  const agePresetId =
    typeof body.agePresetId === "string" ? body.agePresetId : undefined;
  const agePreset =
    agePresetId === undefined || agePresetId === ""
      ? null
      : agePresetById(agePresetId);
  if (agePresetId && !agePreset) {
    return NextResponse.json({ error: "عمر غير معروف" }, { status: 400 });
  }

  // Kids-fixes: optional gender facet ("" clears). Unknown = 400.
  const genderRaw =
    typeof body.gender === "string" ? body.gender : undefined;
  const gender =
    genderRaw === undefined || genderRaw === ""
      ? null
      : parseProductGender(genderRaw);
  if (genderRaw && !gender) {
    return NextResponse.json({ error: "نوع غير معروف" }, { status: 400 });
  }

  const checked = validateGarmentFitInput(body, allowedSizes);
  if (!checked.ok) {
    return NextResponse.json({ error: checked.error }, { status: 400 });
  }

  const updated = await db.product.update({
    where: { id: productId },
    data: {
      fitType: checked.fitType,
      fabricStretch: checked.fabricStretch,
      fitDeviation: checked.deviation,
      ...(agePresetId !== undefined
        ? {
            ageMinMonths: agePreset?.minMonths ?? null,
            ageMaxMonths: agePreset?.maxMonths ?? null,
          }
        : {}),
      ...(genderRaw !== undefined ? { gender } : {}),
      // Json field: always cross via toInputJson (lib/prisma-json.ts);
      // null clears stored measurements.
      garmentMeasurements:
        checked.measurements.length > 0
          ? toInputJson(checked.measurements)
          : null,
    },
    select: {
      id: true,
      fitType: true,
      fabricStretch: true,
      fitDeviation: true,
      garmentMeasurements: true,
      ageMinMonths: true,
      ageMaxMonths: true,
      gender: true,
    },
  });
  await refreshProductScaleFields(productId);
  revalidateProduct(productId);
  return NextResponse.json(updated);
}
