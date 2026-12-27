"use client";

// ZOMA shop mobile concept 1 «منتجات أولًا»: sticky search, gender
// segmented control, age chips in one horizontal scroll row, compact
// sort + a filter button that opens a bottom sheet (category, age,
// Compact-filters phase (2026-12-28): denser mobile scale — 40px
// search, 36px gender/filter/sort, 32px chips — so products start
// above the fold at 390px. Params/logic unchanged.
// gender, size, price, rating). The huge filter panel no longer sits
// above the products on mobile; desktop keeps its sidebar untouched.
// Every control writes the exact same URL params as before
// (q/gender/age/sort/category-path/size/price/rating), preserving all
// other params, so filteredData logic is unchanged.

import { Suspense, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, SlidersHorizontal } from "lucide-react";
import { AGE_PRESETS } from "@/lib/kids-theme";
import { groupSizeNames } from "@/lib/sizes";
import { LIVE_SEARCH_DEBOUNCE_MS } from "@/lib/live-search";

import type { FilterBounds as Bounds, FilterDraft as Draft } from "./mobile-filter-sheet";
import dynamic from "next/dynamic";

const MobileFilterSheet = dynamic(() => import("./mobile-filter-sheet"), { ssr: false });

export interface MobileShopControlsProps {
  categories: { id: string; category: string }[];
  /** Brands phase: filterable brands (>=1 visible product). */
  brands?: { name: string; slug: string; productCount: number }[];
  sizes: string[];
  priceBounds: Bounds;
  priceBoundsByCategory: Record<string, Bounds>;
  kidsMode?: boolean;
}

const SORTS = [
  { value: "", label: "الأكثر صلة" },
  { value: "best-selling", label: "الأكثر مبيعًا" },
  { value: "top-rated", label: "الأعلى تقييمًا" },
  { value: "latest-arrivals", label: "الأحدث" },
  { value: "price-low-to-high", label: "السعر: الأقل" },
  { value: "price-high-to-low", label: "السعر: الأعلى" },
];

const GENDERS = [
  { id: null as string | null, label: "الكل" },
  { id: "girls", label: "بناتي" },
  { id: "boys", label: "ولادي" },
];


const chip = (active: boolean) =>
  `flex min-h-8 shrink-0 items-center justify-center border-2 px-2.5 text-xs font-extrabold transition ${
    active
      ? "border-brand bg-brand text-white shadow-hard-brand"
      : "border-[#f3d9e2] bg-white text-ink hover:bg-paper"
  }`;

function MobileShopControlsInner({
  categories,
  brands = [],
  sizes,
  priceBounds,
  priceBoundsByCategory,
  kidsMode = false,
}: MobileShopControlsProps) {
  const pathName = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();

  const currentCategory =
    pathName.startsWith("/shop/") && pathName !== "/shop"
      ? decodeURIComponent(pathName.substring("/shop/".length))
      : null;

  const [query, setQuery] = useState(searchParams.get("q") ?? "");
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    if (!typing) setQuery(searchParams.get("q") ?? "");
  }, [searchParams, typing]);

  // Live search: typing auto-filters after 300ms (min 2 chars, empty
  // clears), replacing the URL without scroll jump or history spam.
  useEffect(() => {
    if (!typing) return;
    const timer = setTimeout(() => {
      const q = query.trim();
      if (q.length === 1) return;
      const current = new URLSearchParams(Array.from(searchParams.entries()));
      if (q) current.set("q", q);
      else current.delete("q");
      const search = current.toString();
      router.replace(`${pathName}${search ? `?${search}` : ""}`, {
        scroll: false,
      });
    }, LIVE_SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, typing]);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>({
    category: null,
    age: null,
    gender: null,
    size: null,
    price: null,
    rating: false,
  });

  // Lock body scroll + Escape closes while the sheet is open.
  useEffect(() => {
    if (!sheetOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSheetOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [sheetOpen]);

  const boundsFor = (category: string | null): Bounds =>
    category ? priceBoundsByCategory[category] ?? priceBounds : priceBounds;

  const draftBounds = boundsFor(draft.category);

  const replaceParams = (mutate: (p: URLSearchParams) => void) => {
    const current = new URLSearchParams(Array.from(searchParams.entries()));
    mutate(current);
    const search = current.toString();
    router.replace(`${pathName}${search ? `?${search}` : ""}`, { scroll: false });
  };

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    replaceParams((p) => {
      const q = query.trim();
      if (q) p.set("q", q);
      else p.delete("q");
    });
  };

  const activeGender = searchParams.get("gender");
  const activeAge = searchParams.get("age");
  const activeBrand = searchParams.get("brand");
  const sortValue = SORTS.some((s) => s.value === searchParams.get("sort"))
    ? searchParams.get("sort") ?? ""
    : "";

  const activeFilterCount = [
    currentCategory,
    activeAge,
    activeGender,
    searchParams.get("size"),
    searchParams.get("price"),
    searchParams.get("rating"),
    activeBrand,
  ].filter(Boolean).length;

  const openSheet = () => {
    const bounds = boundsFor(currentCategory);
    const priceParam = searchParams.get("price");
    setDraft({
      category: currentCategory,
      age: activeAge,
      gender: activeGender,
      size: searchParams.get("size"),
      price:
        bounds && priceParam
          ? Math.min(bounds.max, Math.max(bounds.min, Number(priceParam)))
          : bounds?.max ?? null,
      rating: searchParams.get("rating") === "4",
    });
    setSheetOpen(true);
  };

  const draftCount = [
    draft.category,
    draft.age,
    draft.gender,
    draft.size,
    draftBounds && draft.price !== null && draft.price < draftBounds.max
      ? "price"
      : null,
    draft.rating ? "rating" : null,
  ].filter(Boolean).length;

  const applyDraft = () => {
    // Preserve q/sort and any other params; managed keys are rewritten.
    const params = new URLSearchParams(Array.from(searchParams.entries()));
    const setOrDelete = (key: string, value: string | null) => {
      if (value) params.set(key, value);
      else params.delete(key);
    };
    setOrDelete("age", draft.age);
    setOrDelete("gender", draft.gender);
    setOrDelete("size", draft.size);
    setOrDelete(
      "price",
      draftBounds && draft.price !== null && draft.price < draftBounds.max
        ? String(Math.round(draft.price))
        : null
    );
    setOrDelete("rating", draft.rating ? "4" : null);
    const base = draft.category
      ? `/shop/${encodeURIComponent(draft.category)}`
      : "/shop";
    const search = params.toString();
    setSheetOpen(false);
    router.replace(`${base}${search ? `?${search}` : ""}`);
  };

  const clearDraft = () =>
    setDraft({
      category: null,
      age: null,
      gender: null,
      size: null,
      price: priceBounds?.max ?? null,
      rating: false,
    });

  const sizeGroups = useMemo(
    () =>
      (kidsMode
        ? groupSizeNames(sizes)
            .filter((g) => g.key === "other" || g.key === "letter")
            .map((g) =>
              g.key === "other" ? { ...g, label: "مقاس بالعمر" } : g
            )
            .sort((a, b) => (a.key === "other" ? -1 : b.key === "other" ? 1 : 0))
        : groupSizeNames(sizes)),
    [sizes, kidsMode]
  );

  return (
    <div className="md:hidden">
      {/* Sticky search under the 60px mobile header. */}
      <div className="sticky top-[60px] z-30 -mx-4 bg-paper/95 px-4 pb-1.5 pt-1.5 backdrop-blur">
        <form onSubmit={submitSearch} role="search">
          <label className="relative block">
            <span className="sr-only">ابحثي عن منتج لطفلك</span>
            <Search
              className="pointer-events-none absolute start-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-brand-dark"
              aria-hidden
            />
            <input
              value={query}
              onChange={(e) => { setTyping(true); setQuery(e.target.value); }}
              onBlur={() => setTyping(false)}
              type="search"
              enterKeyHint="search"
              placeholder="ابحثي عن منتج لطفلك…"
              className="h-10 w-full border-2 border-[#bfe3d2] bg-white ps-9 pe-3 text-[13px] font-bold shadow-hard outline-none placeholder:text-neutral-400 focus:border-brand"
            />
          </label>
        </form>
      </div>

      {/* Gender segmented control. */}
      {kidsMode && (
        <div
          className="mt-1 grid grid-cols-3 gap-0.5 rounded-full border-2 border-[#f3d9e2] bg-white p-0.5"
          role="group"
          aria-label="التسوق حسب النوع"
        >
          {GENDERS.map((g) => {
            const active = g.id === null ? !activeGender : activeGender === g.id;
            return (
              <button
                key={g.label}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  replaceParams((p) => {
                    if (g.id) p.set("gender", g.id);
                    else p.delete("gender");
                  })
                }
                className={`min-h-9 text-[13px] font-extrabold transition ${
                  active ? "bg-brand text-white shadow-hard-brand" : "text-ink"
                }`}
              >
                {g.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Age chips: one horizontal scroll row, never wraps. */}
      {kidsMode && (
        <div
          className="-mx-4 mt-2 flex snap-x gap-1.5 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          aria-label="التسوق حسب العمر"
        >
          <button
            type="button"
            aria-pressed={!activeAge}
            onClick={() => replaceParams((p) => p.delete("age"))}
            className={`${chip(!activeAge)} snap-start`}
          >
            كل الأعمار
          </button>
          {AGE_PRESETS.map((preset) => {
            const active = activeAge === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  replaceParams((p) => {
                    if (active) p.delete("age");
                    else p.set("age", preset.id);
                  })
                }
                className={`${chip(active)} snap-start`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Brands phase: brand chips, one horizontal scroll row like
          age. Only brands with visible pieces; DB-filtered ?brand=. */}
      {brands.length > 0 && (
        <div
          className="-mx-4 mt-1.5 flex snap-x gap-1.5 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          aria-label="التسوق حسب البراند"
        >
          <button
            type="button"
            aria-pressed={!activeBrand}
            onClick={() => replaceParams((p) => p.delete("brand"))}
            className={`${chip(!activeBrand)} snap-start`}
          >
            كل البراندات
          </button>
          {brands.map((brand) => {
            const active = activeBrand === brand.slug;
            return (
              <button
                key={brand.slug}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  replaceParams((p) => {
                    if (active) p.delete("brand");
                    else p.set("brand", brand.slug);
                  })
                }
                className={`${chip(active)} snap-start`}
              >
                {brand.name}
                <span className="ms-1 text-[10px] opacity-70">
                  ({brand.productCount})
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Filter button + compact sort on one row. */}
      <div className="mt-1.5 flex items-center gap-1.5">
        <button
          type="button"
          onClick={openSheet}
          aria-haspopup="dialog"
          className="relative flex min-h-9 shrink-0 items-center gap-1 border-2 border-ink bg-white px-2.5 text-xs font-extrabold shadow-hard"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden />
          فلترة
          {activeFilterCount > 0 && (
            <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-brand px-1 text-[10px] font-extrabold text-white">
              {activeFilterCount}
            </span>
          )}
        </button>
        <label className="flex min-w-0 flex-1 items-center gap-1.5">
          <span className="shrink-0 text-xs font-extrabold text-neutral-500">
            ترتيب
          </span>
          <select
            aria-label="ترتيب المنتجات"
            value={sortValue}
            onChange={(e) =>
              replaceParams((p) => {
                if (e.target.value) p.set("sort", e.target.value);
                else p.delete("sort");
              })
            }
            className="min-h-9 min-w-0 flex-1 border-2 border-[#f3d9e2] bg-white px-2 text-[13px] font-bold"
          >
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        {activeFilterCount > 0 && (
          <button
            type="button"
            onClick={() => router.replace(pathName)}
            className="min-h-9 shrink-0 px-1 text-xs font-extrabold text-brand-dark underline underline-offset-4"
          >
            مسح
          </button>
        )}
      </div>

      {sheetOpen && (
        <MobileFilterSheet
          categories={categories}
          kidsMode={kidsMode}
          draft={draft}
          setDraft={setDraft}
          boundsFor={boundsFor}
          draftBounds={draftBounds}
          priceBounds={priceBounds}
          sizeGroups={sizeGroups}
          draftCount={draftCount}
          clearDraft={clearDraft}
          applyDraft={applyDraft}
          onClose={() => setSheetOpen(false)}
        />
      )}
    </div>
  );
}

const MobileShopControls = (props: MobileShopControlsProps) => (
  <Suspense fallback={null}>
    <MobileShopControlsInner {...props} />
  </Suspense>
);

export default MobileShopControls;
