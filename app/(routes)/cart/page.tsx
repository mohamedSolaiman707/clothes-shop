"use client";

// Perf phase 2: cart/checkout stay dynamic — money/stock never ISR.
export const dynamic = "force-dynamic";

import { useEffect, useState } from "react";

import useCart from "@/hooks/use-cart";
import CartItem from "./_components/cart-item";
import LookSuggestion from "./_components/look-suggestion";
import SaveCartBox from "@/components/recovery/save-cart-box";
import Footer from "@/components/footer";
import { ShoppingCart } from "lucide-react";
import Summary from "./_components/summary";
import SectionBoundary from "@/components/section-boundary";
import Link from "next/link";

const CartPage = () => {
  const [isMounted, setIsMounted] = useState(false);
  const cart = useCart();
  const items = Array.isArray(cart.items) ? cart.items.filter(Boolean) : [];

  useEffect(() => {
    setIsMounted(true);
  }, []);

  if (!isMounted) {
    return null;
  }

  return (
    <div>
      <div className="mx-auto max-w-7xl min-h-screen">
        <div className="px-4 py-6 pb-40 sm:px-6 sm:py-8 lg:px-8 lg:pb-8">
          <h1 className="text-[24px] font-extrabold lg:text-[32px]">
            سلة التسوق
            <span className="mt-1.5 block h-1 w-12 lg:mt-2 lg:h-1.5 lg:w-16 bg-brand" />
          </h1>
          {cart.sanitizedNotice ? (
            <div
              role="status"
              className="mt-4 flex items-start justify-between gap-3 rounded-3xl border-2 border-dashed border-brand bg-[#E3F2E9] px-4 py-3 font-bold leading-relaxed"
            >
              <p>{cart.sanitizedNotice}</p>
              <button
                type="button"
                onClick={cart.clearSanitizedNotice}
                aria-label="إغلاق التنبيه"
                className="shrink-0 font-black text-brand-dark"
              >
                ✕
              </button>
            </div>
          ) : null}
          {items.length === 0 && (
            <div className="mx-auto mt-8 flex max-w-md flex-col items-center justify-center rounded-[28px] bg-white px-6 py-14 text-center ring-1 ring-[#DDEEE5]">
              <span className="flex h-20 w-20 items-center justify-center rounded-full bg-[#E3F2E9] text-[#2FA37C]"><ShoppingCart className="h-[2.6rem] w-[2.6rem]" strokeWidth={1.8} /></span>
              <p className="mt-4 text-lg font-extrabold">سلتك لسه فاضية</p>
              <p className="mt-1 text-sm font-semibold text-neutral-500">اختاري قطعة لطفلك وهنحفظها لك هنا.</p>
              <Link href="/shop" className="mt-5 flex h-12 items-center rounded-full bg-[#2FA37C] px-8 font-extrabold text-white shadow-sm hover:bg-[#278A6A]">كمّلي تسوق</Link>
            </div>
          )}
          <div className="lg:grid lg:grid-cols-12 lg:items-start gap-x-12">
            <div className="lg:col-span-7">
              <ul>
                {items.map((item, index) => (
                  <SectionBoundary key={item.id ?? index} scope="cart-item"><CartItem data={item} /></SectionBoundary>
                ))}
              </ul>
              {items.length > 0 && (<SectionBoundary scope="cart-look"><LookSuggestion /></SectionBoundary>)}
              {items.length > 0 && (<SectionBoundary scope="cart-save"><SaveCartBox /></SectionBoundary>)}
            </div>
            {items.length > 0 && (<SectionBoundary scope="cart-summary" fallback={<div className="mt-16 rounded-3xl bg-white p-6 font-bold lg:col-span-5 lg:mt-0">معرفناش نحمّل ملخص الطلب دلوقتي. حدّثي الصفحة وحاولي مرة أخرى.</div>}><Summary /></SectionBoundary>)}
          </div>
        </div>
      </div>
      <SectionBoundary scope="footer"><Footer /></SectionBoundary>
    </div>
  );
};

export default CartPage;
