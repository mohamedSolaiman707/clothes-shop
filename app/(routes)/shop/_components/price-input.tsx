"use client";

import { getCategoryProducts } from "@/lib/apiCalls";
import { Product } from "@/types";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import Skeleton from "@/components/ui/skeleton";
import { formatPrice } from "@/lib/format";

type PriceInputProps = {
  data: Product[];
};

// Suspense-fix phase (Next 15): useSearchParams() must sit inside a
// <Suspense> boundary or the production build fails while prerendering
// any page that renders this component (dev mode hides it). The default
// export below is the boundary; the inner component is unchanged.
const PriceInputInner = ({ data }: PriceInputProps) => {
  const pathName = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();

  const [minPrice, setMinPrice] = useState<number>();
  const [maxPrice, setMaxPrice] = useState<number>();
  const [value, setValue] = useState<number>();

  const handleSortChange = useCallback(
    async (value: string) => {
      const current = new URLSearchParams(Array.from(searchParams.entries()));

      if (!value || +value === maxPrice) {
        current.delete("price");
      } else {
        current.set("price", value);
      }
      const search = current.toString();
      const query = search ? `?${search}` : "";

      await router.replace(`${pathName}${query}`);
    },
    [searchParams, pathName, router, maxPrice]
  );

  useEffect(() => {
    const fetchProductPrice = async () => {
      if (pathName.startsWith("/shop/") && pathName !== "/shop") {
        const urlString = pathName.substring("/shop/".length);
        const data = await getCategoryProducts(urlString);
        const prices = data?.map((product: Product) => {
          if (product.finalPrice && product.finalPrice > 0) {
            return product.finalPrice;
          } else {
            return product.price;
          }
        });
        setMaxPrice(Math.max(...prices));
        setMinPrice(Math.min(...prices));
        setValue(maxPrice);
      } else {
        const prices = data?.map((product: Product) => {
          if (product.finalPrice && product.finalPrice > 0) {
            return product.finalPrice;
          } else {
            return +product.price;
          }
        });
        setMaxPrice(Math.max(...prices));
        setMinPrice(Math.min(...prices));
        setValue(maxPrice);
      }
    };

    fetchProductPrice();
  }, [pathName, data, maxPrice]);

  return (
    <div className="range-container mt-2">
      <div className="range-label flex justify-between">
        <div className="flex flex-col gap-y-1">
          <p className="font-black text-lg">
            السعر
            <span className="mt-1 block h-1 w-10 bg-brand" />
          </p>
          <span className="font-extrabold">{formatPrice(value ?? 0)}</span>
        </div>
      </div>
      <input
        type="range"
        min={minPrice}
        max={maxPrice}
        value={value || 0}
        step="0.01"
        onChange={(e) => {
          handleSortChange(e.target.value);
          setValue(parseFloat(e.target.value));
        }}
        className=" accent-brand w-full h-2 bg-neutral-300 appearance-none cursor-pointer"
      />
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
