"use client";

import { Product } from "@/types";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Skeleton from "@/components/ui/skeleton";
import { formatPrice, roundPriceDisplay } from "@/lib/format";
import { priceDisplay } from "@/lib/variants";

type PriceInputProps = {
  data: Product[];
};

// Suspense-fix phase (Next 15): useSearchParams() must sit inside a
// <Suspense> boundary or the production build fails while prerendering
// any page that renders this component (dev mode hides it). The default
// export below is the boundary; the inner component is unchanged.
//
// Hardening (Group B): URL ↔ slider state sync. The label always
// equals the thumb value; the thumb initialises from ?price= (deep
// links / back button / clear-filters all re-sync it — the old code
// kept a stale local value that disagreed with the URL). Dragging
// updates the label instantly and commits to the URL once on release
// instead of firing a navigation per tick. The slider itself is
// dir="ltr" so min→max runs left→right like every price scale,
// inside the RTL page; the min/max captions sit under their ends.
const PriceInputInner = ({ data }: PriceInputProps) => {
  const pathName = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();

  // Bounds from the catalog the server already sent (scoped to the
  // current category), priced the way cards price (min in-stock
  // variant) so the slider range matches what shoppers see.
  const bounds = useMemo(() => {
    const categoryName =
      pathName.startsWith("/shop/") && pathName !== "/shop"
        ? decodeURIComponent(pathName.substring("/shop/".length))
        : null;
    const scoped = categoryName
      ? data.filter((product) => product.category === categoryName)
      : data;
    const prices = scoped
      .map((product) => priceDisplay(product).price)
      .filter((price) => Number.isFinite(price) && price > 0);
    if (prices.length === 0) return null;
    // Kids-demo repair: whole-pound bounds matching card display
    // (551.65 shows as 552 on the card — the slider max must too,
    // not snap down to 551).
    return {
      min: Math.floor(Math.min(...prices)),
      max: roundPriceDisplay(Math.max(...prices)),
    };
  }, [pathName, data]);

  const priceParam = searchParams.get("price");
  const urlValue = useMemo(() => {
    if (!bounds) return null;
    const parsed = priceParam ? Number(priceParam) : NaN;
    if (!Number.isFinite(parsed)) return bounds.max;
    return Math.min(bounds.max, Math.max(bounds.min, parsed));
  }, [bounds, priceParam]);

  const [value, setValue] = useState<number | null>(null);
  const draggingRef = useRef(false);

  // Sync thumb from the URL whenever it changes around us (deep link,
  // back/forward, clear-all-filters) — never while dragging.
  useEffect(() => {
    if (!draggingRef.current) setValue(urlValue);
  }, [urlValue]);

  const commit = useCallback(
    (next: number) => {
      if (!bounds) return;
      const current = new URLSearchParams(Array.from(searchParams.entries()));
      if (next >= bounds.max) current.delete("price");
      else current.set("price", String(Math.round(next)));
      const search = current.toString();
      router.replace(`${pathName}${search ? `?${search}` : ""}`);
    },
    [bounds, searchParams, pathName, router]
  );

  if (!bounds || value === null) return null;

  return (
    <div className="range-container mt-2">
      <div className="range-label flex justify-between">
        <div className="flex flex-col gap-y-1">
          <p className="font-extrabold text-lg">
            السعر
            <span className="mt-1 block h-1 w-10 bg-brand" />
          </p>
          <span className="font-extrabold" aria-live="polite">
            {value >= bounds.max ? "كل الأسعار" : `لحد ${formatPrice(value)}`}
          </span>
        </div>
      </div>
      <input
        type="range"
        dir="ltr"
        min={bounds.min}
        max={bounds.max}
        value={value}
        step={1}
        aria-label="أقصى سعر"
        aria-valuetext={
          value >= bounds.max ? "كل الأسعار" : `لحد ${formatPrice(value)}`
        }
        onChange={(e) => {
          draggingRef.current = true;
          setValue(parseFloat(e.target.value));
        }}
        onPointerUp={(e) => {
          draggingRef.current = false;
          commit(parseFloat((e.target as HTMLInputElement).value));
        }}
        onKeyUp={(e) => {
          draggingRef.current = false;
          commit(parseFloat((e.target as HTMLInputElement).value));
        }}
        onBlur={(e) => {
          if (draggingRef.current) {
            draggingRef.current = false;
            commit(parseFloat(e.target.value));
          }
        }}
        className="accent-brand h-11 w-full cursor-pointer"
      />
      <div
        dir="ltr"
        className="flex justify-between text-xs font-bold text-neutral-500"
        aria-hidden
      >
        <span>{formatPrice(bounds.min)}</span>
        <span>{formatPrice(bounds.max)}</span>
      </div>
    </div>
  );
};

const PriceInput = ({ data }: PriceInputProps) => (
  <Suspense
    fallback={
      <div className="mt-2" aria-label="جاري تحميل فلتر السعر">
        <Skeleton className="h-24 w-full rounded-none" />
      </div>
    }
  >
    <PriceInputInner data={data} />
  </Suspense>
);

export default PriceInput;
