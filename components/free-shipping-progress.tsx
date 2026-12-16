"use client";

// Shipping-upgrade phase: «باقي X ج.م على الشحن المجاني» progress bar
// shared by cart and checkout. `subtotal` is the after-discount goods
// total (checkout passes discountedSubtotal; the cart has no coupon
// yet, so its subtotal is the same figure the server will judge once
// any coupon is applied at checkout). Renders nothing when no
// threshold is configured.

import { formatPrice } from "@/lib/format";
import { freeShippingProgress } from "@/lib/shipping";

export default function FreeShippingProgress({
  threshold,
  subtotal,
}: {
  threshold: number;
  subtotal: number;
}) {
  const progress = freeShippingProgress(threshold, subtotal);
  if (!progress) return null;

  return (
    <div
      className={`border-2 px-3 py-2.5 ${
        progress.isFree
          ? "border-green-700 bg-green-50"
          : "border-ink/20 bg-paper"
      }`}
      role="status"
    >
      <p
        className={`text-sm font-extrabold ${
          progress.isFree ? "text-green-800" : "text-ink"
        }`}
      >
        {progress.isFree
          ? "الشحن مجاني 🎉"
          : `باقي ${formatPrice(progress.remaining)} على الشحن المجاني`}
      </p>
      <div
        className="mt-2 h-2.5 w-full border border-ink/30 bg-white"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress.percent}
        aria-label="التقدم نحو الشحن المجاني"
      >
        <div
          className={`h-full transition-all duration-500 ${
            progress.isFree ? "bg-green-600" : "bg-brand"
          }`}
          style={{ width: `${progress.percent}%` }}
        />
      </div>
    </div>
  );
}
