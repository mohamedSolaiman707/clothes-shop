"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import Skeleton from "@/components/ui/skeleton";

// Suspense-fix phase (Next 15): useSearchParams() must sit inside a
// <Suspense> boundary or the production build fails while prerendering
// any page that renders this component (dev mode hides it). The default
// export below is the boundary; the inner component is unchanged.
//
// Top-rated phase: «الأعلى تقييمًا» sort + «4 نجوم فأعلى» filter chip
// (?rating=4), both preserving every other URL param. This component
// is shared by shop / category / featured layouts and stacks above the
// grid on mobile, so parity is automatic. The select now initialises
// from the URL (deep links like /shop?sort=top-rated keep their sort
// instead of being wiped on mount).
//
// Filter-line fix: the old streetwear decorative divider (flex-grow
// black bar) was removed — once the rating chip joined the bar it read
// as a stray line stretching across empty space beside the chip.
const SortItemsInner = () => {
  const pathName = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();

  // URL is the source of truth; an unknown sort value (hand-edited
  // link) falls back to the default instead of a blank select.
  const KNOWN_SORTS = [
    "",
    "best-selling",
    "top-rated",
    "latest-arrivals",
    "price-low-to-high",
    "price-high-to-low",
  ];
  const rawSort = searchParams.get("sort") ?? "";
  const sortParam = KNOWN_SORTS.includes(rawSort) ? rawSort : "";
  const ratingActive = searchParams.get("rating") === "4";
  const hasAnyFilter = Boolean(
    sortParam ||
      ratingActive ||
      searchParams.get("price") ||
      searchParams.get("size") ||
      searchParams.get("q") ||
      searchParams.get("age") ||
      searchParams.get("gender")
  );
  const [selectedSort, setSelectedSort] = useState<string>(sortParam);

  // Keep the select in sync when the URL changes around us (back
  // button, homepage «الأعلى تقييمًا» link, category navigation).
  useEffect(() => {
    setSelectedSort(sortParam);
  }, [sortParam]);

  const replaceParams = useCallback(
    (mutate: (current: URLSearchParams) => void) => {
      const current = new URLSearchParams(Array.from(searchParams.entries()));
      mutate(current);
      const search = current.toString();
      router.replace(`${pathName}${search ? `?${search}` : ""}`);
    },
    [searchParams, pathName, router]
  );

  const handleSortChange = (value: string) => {
    setSelectedSort(value);
    replaceParams((current) => {
      if (!value) current.delete("sort");
      else current.set("sort", value);
    });
  };

  const toggleRatingFilter = () => {
    replaceParams((current) => {
      if (ratingActive) current.delete("rating");
      else current.set("rating", "4");
    });
  };

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-3 mb-6">
      <button
        type="button"
        onClick={toggleRatingFilter}
        aria-pressed={ratingActive}
        className={`min-h-11 border-2 border-ink px-3 py-1.5 text-sm font-bold transition-colors ${
          ratingActive ? "bg-ink text-paper" : "bg-white hover:bg-paper"
        }`}
      >
        ★ 4 نجوم فأعلى
      </button>
      {hasAnyFilter && (
        <button
          type="button"
          onClick={() => router.replace(pathName)}
          className="min-h-11 border-2 border-ink bg-white px-3 py-1.5 text-sm font-extrabold shadow-hard transition hover:bg-paper"
        >
          مسح كل الفلاتر
        </button>
      )}
      <div className="flex items-center ms-auto">
        <label htmlFor="shop-sort" className="font-extrabold text-sm">
          ترتيب حسب
        </label>
        <select
          className="ms-2 h-12 border-2 border-ink bg-white p-1.5 text-sm font-bold"
          name="sorting"
          id="shop-sort"
          aria-label="ترتيب المنتجات"
          value={selectedSort}
          onChange={(e) => handleSortChange(e.target.value)}
        >
          <option value="">الأكثر صلة</option>
          <option value="best-selling">الأكثر مبيعًا</option>
          <option value="top-rated">الأعلى تقييمًا</option>
          <option value="latest-arrivals">الأحدث</option>
          <option value="price-low-to-high">السعر: من الأقل للأعلى</option>
          <option value="price-high-to-low">السعر: من الأعلى للأقل</option>
        </select>
      </div>
    </div>
  );
};

const SortItems = () => (
  <Suspense
    fallback={
      <div className="flex items-center mb-6" aria-label="جاري تحميل خيارات الترتيب">
        <Skeleton className="h-9 w-52 rounded-none ms-auto" />
      </div>
    }
  >
    <SortItemsInner />
  </Suspense>
);

export default SortItems;
