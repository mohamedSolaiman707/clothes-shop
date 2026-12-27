"use client";

// Perf phase 2: cart/checkout stay dynamic — money/stock never ISR.
export const dynamic = "force-dynamic";

import { useEffect, useMemo, useState } from "react";

import useCart from "@/hooks/use-cart";
import CartItem from "./_components/cart-item";
import LookSuggestion from "./_components/look-suggestion";
import SaveCartBox from "@/components/recovery/save-cart-box";
import Footer from "@/components/footer";
import { ShoppingCart } from "lucide-react";
import Summary from "./_components/summary";
import SectionBoundary from "@/components/section-boundary";
import Link from "next/link";
import {http as axios} from "@/lib/http";
import {cartChangeMessages} from "@/lib/resilience";

const CartPage = () => {
  const [isMounted, setIsMounted] = useState(false); const [changes,setChanges]=useState<string[]>([]);
  const cart = useCart();
  const items = useMemo(() => (Array.isArray(cart.items) ? cart.items.filter(Boolean) : []), [cart.items]);

  useEffect(() => { setIsMounted(true); }, []);
  useEffect(()=>{if(!items.length)return;axios.post("/api/cart/validate",{items:items.map(i=>({productId:i.id,title:i.title,color:i.color,size:i.size,quantity:i.quantity}))},{timeoutMs:8000}).then(({data})=>{const byId=new Map(items.map(i=>[i.id,i]));setChanges(cartChangeMessages((data.changes??[]).map((c:any)=>({...c,oldPrice:Number(byId.get(c.productId)?.finalPrice||byId.get(c.productId)?.price||0)}))));}).catch(()=>{});},[items]);

  if (!isMounted) return <div className="mx-auto max-w-4xl px-4 py-6 sm:py-10" aria-busy="true"><div className="h-8 w-40 animate-pulse rounded-full bg-[#DDEEE5]"/><div className="mt-6 space-y-4">{[1,2,3].map(i=><div key={i} className="h-28 animate-pulse rounded-[28px] bg-[#EEF6F1]"/>)}</div></div>;

  const isEmpty = items.length === 0;

  return (
    <div>
      <div className={isEmpty ? "mx-auto max-w-7xl" : "mx-auto max-w-7xl min-h-screen"}>
        {/* Empty-cart centering (Mo approved 2026-12-28, centering only):
            title stays at the top, the card centers in the remaining
            viewport between header (marquee 2rem + navbar 3.75rem mobile /
            4.75rem md+) and the mobile bottom nav (3.5rem + safe area,
            md:hidden). Non-empty cart keeps its exact previous classes. */}
        <div className={isEmpty
          ? "flex min-h-[calc(100dvh-9.25rem-env(safe-area-inset-bottom))] flex-col px-4 py-6 sm:px-6 sm:py-8 md:min-h-[calc(100dvh-6.75rem)] lg:px-8"
          : "px-4 py-6 pb-40 sm:px-6 sm:py-8 lg:px-8 lg:pb-8"}>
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
          {changes.length?<div role="status" className="mt-4 rounded-3xl bg-[#FFF7E8] p-4 font-bold ring-1 ring-[#F3DFB8]"><p>حصل تحديث في سلتك:</p><ul className="mt-2 list-disc ps-5">{changes.map((m,i)=><li key={i}>{m}</li>)}</ul></div>:null}
          {isEmpty && (
            <div className="flex flex-1 items-center justify-center py-6">
              <div className="mx-auto flex w-full max-w-md flex-col items-center justify-center rounded-[28px] bg-white px-5 py-8 text-center sm:px-6 sm:py-14 ring-1 ring-[#DDEEE5]">
                <span className="flex h-20 w-20 items-center justify-center rounded-full bg-[#E3F2E9] text-[#2FA37C]"><ShoppingCart className="h-[2.6rem] w-[2.6rem]" strokeWidth={1.8} /></span>
                <p className="mt-4 text-lg font-extrabold">سلتك لسه فاضية</p>
                <p className="mt-1 text-sm font-semibold text-neutral-500">اختاري قطعة لطفلك وهنحفظها لك هنا.</p>
                <Link href="/shop" className="mt-5 flex h-12 items-center rounded-full bg-[#2FA37C] px-8 font-extrabold text-white shadow-sm hover:bg-[#278A6A]">كمّلي تسوق</Link>
              </div>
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
            {items.length > 0 && (<SectionBoundary scope="cart-summary" fallback={<div className="mt-6 rounded-3xl bg-white p-5 sm:p-6 font-bold lg:col-span-5 lg:mt-0">معرفناش نحمّل ملخص الطلب دلوقتي. حدّثي الصفحة وحاولي مرة أخرى.</div>}><Summary /></SectionBoundary>)}
          </div>
        </div>
      </div>
      <SectionBoundary scope="footer"><Footer /></SectionBoundary>
    </div>
  );
};

export default CartPage;
