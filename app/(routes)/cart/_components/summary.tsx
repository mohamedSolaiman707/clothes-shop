"use client";

import useCart from "@/hooks/use-cart";
import { Button } from "@/components/ui/button";
import { formatPrice } from "@/lib/format";
import { http as axios } from "@/lib/http";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import FreeShippingProgress from "@/components/free-shipping-progress";
import { Banknote, Truck } from "lucide-react";

// Concept A: the cart is only items + subtotal + free-shipping progress.
// Governorate is asked once, in checkout delivery details; shipping is
// calculated there. Display totals only — server recomputes at submit.
const Summary = () => {
  const router = useRouter();
  const items = useCart((state) => state.items);
  const [freeShippingThreshold, setFreeShippingThreshold] = useState(0);

  useEffect(() => {
    axios
      .get("/api/shipping")
      .then(({ data }) =>
        setFreeShippingThreshold(Number(data?.freeShippingThreshold) || 0)
      )
      .catch((error) => console.error("Error getting shipping rates", error));
  }, []);

  const safeItems = Array.isArray(items) ? items.filter(Boolean) : [];
  const totalPrice = safeItems.reduce((total, item) => {
    const line = Number(item.totalPrice);
    const fallback =
      Number(item.finalPrice ?? item.price ?? 0) *
      Math.max(1, Math.floor(Number(item.quantity)) || 1);
    const value = Number.isFinite(line) && line >= 0 ? line : fallback;
    return total + (Number.isFinite(value) && value > 0 ? value : 0);
  }, 0);
  const isFreeShipping =
    freeShippingThreshold > 0 && totalPrice >= freeShippingThreshold;

  return (
    <>
      <div className="mt-6 rounded-[28px] bg-white p-5 sm:mt-8 ring-1 ring-[#DDEEE5] sm:p-6 lg:col-span-5 lg:mt-0 lg:p-7">
        <h2 className="text-lg font-extrabold">ملخص الطلب</h2>
        <div className="mt-5 space-y-4">
          <FreeShippingProgress
            threshold={freeShippingThreshold}
            subtotal={totalPrice}
          />
          <div className="flex items-center justify-between">
            <span className="font-bold">المجموع الفرعي</span>
            <span className="text-lg font-extrabold">
              {formatPrice(totalPrice)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 font-bold">
              <Truck size={18} className="text-[#2FA37C]" aria-hidden />
              الشحن
            </span>
            <span className="text-sm font-bold text-neutral-500">
              {isFreeShipping
                ? "شحن مجاني 🎉"
                : "بيتحسب حسب المحافظة عند إتمام الطلب"}
            </span>
          </div>
          <div className="flex items-center justify-between border-t border-[#E3F2E9] pt-4">
            <span className="font-extrabold">الإجمالي قبل الشحن</span>
            <span className="text-xl font-extrabold text-[#1F7A5C]">
              {formatPrice(totalPrice)}
            </span>
          </div>
          <p className="flex items-center gap-2 rounded-2xl bg-[#E3F2E9] px-3 py-2.5 text-sm font-bold text-[#1F7A5C]">
            <Banknote size={18} aria-hidden />
            الدفع عند الاستلام — من غير حساب ومن غير دفع أونلاين.
          </p>
        </div>
        <Button
          onClick={() => router.push("/checkout")}
          className="mt-6 hidden h-12 w-full rounded-full bg-[#2FA37C] text-base font-extrabold text-white shadow-sm hover:bg-[#278A6A] lg:flex"
        >
          إتمام الطلب
        </Button>
      </div>
      {/* Mobile sticky checkout bar, above the bottom navigation. */}
      <div className="fixed inset-x-0 bottom-14 z-40 border-t border-[#DDEEE5] bg-[#FFFBF2]/95 px-4 py-3 backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-xl items-center gap-3">
          <div className="shrink-0">
            <p className="text-[11px] font-bold text-neutral-500">
              قبل الشحن
            </p>
            <p className="font-extrabold leading-tight text-[#1F7A5C]">
              {formatPrice(totalPrice)}
            </p>
          </div>
          <Button
            onClick={() => router.push("/checkout")}
            className="h-12 flex-1 rounded-full bg-[#2FA37C] text-base font-extrabold text-white shadow-sm hover:bg-[#278A6A]"
          >
            إتمام الطلب
          </Button>
        </div>
      </div>
    </>
  );
};

export default Summary;
