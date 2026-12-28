import { NextResponse } from "next/server";

import { requireAdmin } from "@/lib/admin";
import { BostaError, createBostaShipment } from "@/lib/bosta-server";
import { revalidateAdmin } from "@/lib/revalidate-catalog";

// Bosta prep: create the shipment for one confirmed order.
// Admin-only; idempotent (existing deliveryId returns as-is);
// dormant with a plain Arabic reason until enabled + key set.
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  const { id } = await params;
  try {
    const result = await createBostaShipment(id);
    revalidateAdmin();
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof BostaError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status }
      );
    }
    console.error(
      JSON.stringify({
        event: "bosta_shipment_failed",
        orderId: id,
        error: error instanceof Error ? error.message : String(error),
      })
    );
    return NextResponse.json(
      { error: "تعذر إنشاء شحنة Bosta — الطلب فضل زي ما هو" },
      { status: 500 }
    );
  }
}
