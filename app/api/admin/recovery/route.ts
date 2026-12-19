import { NextResponse } from "next/server";

import { requireAdmin } from "@/lib/admin";
import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { ADMIN_CACHE_TAG, revalidateAdmin } from "@/lib/revalidate-catalog";
import { effectivePrice } from "@/lib/variants";
import {
  isSavedCartStatus,
  isStockAlertStatus,
} from "@/lib/smart-recovery";
import {
  buildRecoveryQueue,
  savedCarts,
  stockAlerts,
} from "@/lib/smart-recovery-server";

// Smart-recovery phase: the admin «الاسترجاع والتنبيهات» queue.
// GET  -> full queue (saved carts + ready restock alerts + wishlist
//         price drops) with prefilled wa.me links. ?summary=1 returns
//         counts only (sidebar badge).
// PATCH { kind: "savedCart"|"stockAlert"|"priceDrop", id, status }
//       -> record the admin's decision. Sending itself happens in the
//          admin's own WhatsApp (free constraint — no auto-send).
// Admin-guarded on every handler; phones only ever leave through here.

// Admin-speed: sidebar badge counts cached 30s (full queue page
// still reads fresh). Tag-invalidated on recovery decisions.
const getRecoveryCounts = unstable_cache(
  async () => (await buildRecoveryQueue()).counts,
  ["admin-recovery-counts"],
  { revalidate: 30, tags: [ADMIN_CACHE_TAG] }
);

export async function GET(req: Request) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  try {
    if (new URL(req.url).searchParams.get("summary") === "1") {
      return NextResponse.json({ counts: await getRecoveryCounts() });
    }
    const queue = await buildRecoveryQueue();
    return NextResponse.json(queue);
  } catch (error) {
    console.error("[ADMIN_RECOVERY_GET]", error);
    return NextResponse.json(
      { error: "معرفناش نجيب قائمة الاسترجاع دلوقتي." },
      { status: 500 }
    );
  }
}

const favoriteDelegate = (
  db as unknown as {
    favorite: {
      findUnique: (args: unknown) => Promise<any>;
      update: (args: unknown) => Promise<any>;
    };
  }
).favorite;

export async function PATCH(req: Request) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "بيانات غير صالحة." }, { status: 400 });
  }
  const kind = body?.kind;
  const id = typeof body?.id === "string" ? body.id.trim() : "";
  const status = body?.status;
  if (!id) {
    return NextResponse.json({ error: "بيانات غير صالحة." }, { status: 400 });
  }

  try {
    if (kind === "savedCart") {
      if (!isSavedCartStatus(status)) {
        return NextResponse.json({ error: "حالة غير صالحة." }, { status: 400 });
      }
      await savedCarts.update({
        where: { id },
        data: {
          status,
          contactedAt: status === "contacted" ? new Date() : undefined,
          recoveredAt: status === "recovered" ? new Date() : undefined,
        },
      });
    } else if (kind === "stockAlert") {
      if (!isStockAlertStatus(status) || status === "waiting") {
        return NextResponse.json({ error: "حالة غير صالحة." }, { status: 400 });
      }
      await stockAlerts.update({
        where: { id },
        data: { status, sentAt: status === "sent" ? new Date() : undefined },
      });
    } else if (kind === "priceDrop") {
      if (status !== "sent" && status !== "dismissed") {
        return NextResponse.json({ error: "حالة غير صالحة." }, { status: 400 });
      }
      // Record the price we notified/dismissed at — a further drop
      // below it re-arms the alert, the same drop never repeats.
      const favorite = await favoriteDelegate.findUnique({
        where: { id },
        include: {
          product: { select: { price: true, finalPrice: true } },
        },
      });
      if (!favorite?.product) {
        return NextResponse.json({ error: "مش موجود." }, { status: 404 });
      }
      await favoriteDelegate.update({
        where: { id },
        data: {
          alertSentPrice: effectivePrice(favorite.product, null),
          alertSentAt: new Date(),
        },
      });
    } else {
      return NextResponse.json({ error: "بيانات غير صالحة." }, { status: 400 });
    }
    revalidateAdmin();
    return NextResponse.json(await buildRecoveryQueue());
  } catch (error) {
    console.error("[ADMIN_RECOVERY_PATCH]", error);
    return NextResponse.json(
      { error: "معرفناش نحدّث الحالة دلوقتي. حاول مرة أخرى." },
      { status: 500 }
    );
  }
}
