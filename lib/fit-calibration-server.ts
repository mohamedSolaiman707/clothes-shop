// Fit-simple phase: server reads/writes for the brand calibration
// («كل مقاس بيلبس لحد كام كيلو», set ONCE by the admin in settings,
// stored as JSON in StoreSetting — no schema change) and the learned
// per-product fit bias aggregated from REAL outcomes only: approved
// reviews' fit answers + approved/done size exchanges (direction from
// fromSize → toSize). Below the signal threshold the bias is null
// direction and the storefront shows nothing — never invented data.
// NEVER import from a client component (pulls Prisma).

import { db } from "@/lib/db";
import {
  BRAND_CALIBRATION_KEY,
  cleanBrandCalibration,
  computeFitBias,
  sortFitSizes,
  type BrandCalibrationEntry,
  type FitBias,
} from "@/lib/fit-engine";

/** Stored calibration, [] when unset/unreadable (engine falls back). */
export async function getBrandCalibrationServer(): Promise<
  BrandCalibrationEntry[]
> {
  try {
    const setting = await db.storeSetting.findUnique({
      where: { key: BRAND_CALIBRATION_KEY },
    });
    return cleanBrandCalibration(setting?.value ?? null);
  } catch {
    return [];
  }
}

/** Persist an already-validated calibration (admin route validates). */
export async function saveBrandCalibrationServer(
  calibration: BrandCalibrationEntry[]
): Promise<void> {
  const value = JSON.stringify(calibration);
  await db.storeSetting.upsert({
    where: { key: BRAND_CALIBRATION_KEY },
    create: { key: BRAND_CALIBRATION_KEY, value },
    update: { value },
  });
}

/**
 * Learned fit bias for one product from real outcomes. Exchanges link
 * to the product through their order item; only approved/done count
 * (a pending ask the admin later rejects is not evidence). Any DB
 * hiccup degrades to "no bias" — the recommendation still works.
 */
export async function getProductFitBiasServer(
  productId: string
): Promise<FitBias> {
  try {
    // Review-fixes: scope exchanges to THIS product's order items
    // first — never scan every exchange in the store per page view.
    const [reviews, ownItems] = await Promise.all([
      db.review.findMany({
        where: { productId, status: "approved", sizeFit: { not: null } },
        select: { sizeFit: true },
      }),
      db.orderItem.findMany({
        where: { productId },
        select: { id: true },
      }),
    ]);
    const ownItemIds = new Set((ownItems as { id: string }[]).map((i) => i.id));
    const exchanges =
      ownItemIds.size > 0
        ? await db.exchangeRequest.findMany({
            where: {
              status: { in: ["approved", "done"] },
              orderItemId: { in: Array.from(ownItemIds) },
            },
            select: { orderItemId: true, fromSize: true, toSize: true },
          })
        : [];

    let reviewSmall = 0;
    let reviewLarge = 0;
    for (const review of reviews as { sizeFit: string | null }[]) {
      if (review.sizeFit === "small") reviewSmall += 1;
      else if (review.sizeFit === "large") reviewLarge += 1;
    }

    let exchangeUp = 0;
    let exchangeDown = 0;
    const rows = exchanges as {
      orderItemId: string;
      fromSize: string | null;
      toSize: string;
    }[];
    if (rows.length > 0) {
      for (const row of rows) {
        if (!ownItemIds.has(row.orderItemId) || !row.fromSize) continue;
        const ordered = sortFitSizes([row.fromSize, row.toSize]);
        if (ordered[0] === ordered[1]) continue;
        // toSize sorts after fromSize → customer needed a bigger size.
        if (ordered[1] === row.toSize && row.fromSize !== row.toSize)
          exchangeUp += 1;
        else exchangeDown += 1;
      }
    }

    return computeFitBias({ reviewSmall, reviewLarge, exchangeUp, exchangeDown });
  } catch {
    return { direction: null, signals: 0 };
  }
}
