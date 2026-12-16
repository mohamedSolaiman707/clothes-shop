import { NextResponse } from "next/server";

import { requireAdmin } from "@/lib/admin";
import {
  DEFAULT_BRAND_CALIBRATION,
  validateBrandCalibration,
} from "@/lib/fit-engine";
import {
  getBrandCalibrationServer,
  saveBrandCalibrationServer,
} from "@/lib/fit-calibration-server";

// Fit-simple phase: admin brand calibration («معايرة مقاسات البراند»)
// — one max-weight per size, set once in settings, inherited by every
// product. GET returns the stored rows (or the Egyptian-market
// defaults, flagged isDefault, so the form is never blank); PUT
// validates server-side (weights must rise with size) and stores JSON
// in StoreSetting. No cm, no measuring — the admin answers in the
// language he already sells in: «المقاس ده بيلبس لحد كام كيلو؟».

export async function GET() {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  const calibration = await getBrandCalibrationServer();
  return NextResponse.json({
    calibration:
      calibration.length > 0 ? calibration : DEFAULT_BRAND_CALIBRATION,
    isDefault: calibration.length === 0,
  });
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
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "طلب غير صالح" }, { status: 400 });
  }

  const checked = validateBrandCalibration(body.calibration);
  if (!checked.ok) {
    return NextResponse.json({ error: checked.error }, { status: 400 });
  }
  await saveBrandCalibrationServer(checked.calibration);
  return NextResponse.json({ calibration: checked.calibration });
}
