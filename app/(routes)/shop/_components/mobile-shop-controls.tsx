"use client";

// ZOMA shop mobile concept 1 «منتجات أولًا»: sticky search, gender
// segmented control, age chips in one horizontal scroll row, compact
// sort + a filter button that opens a bottom sheet (category, age,
// gender, size, price, rating). The huge filter panel no longer sits
// above the products on mobile; desktop keeps its sidebar untouched.
// Every control writes the exact same URL params as before
// (q/gender/age/sort/category-path/size/price/rating), preserving all
// other params, so filteredData logic is unchanged.

import { Suspense, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { AGE_PRESETS } from "@/lib/kids-theme";
import { formatPrice } from "@/lib/format";
import { groupSizeNames } from "@/lib/sizes";
import { LIVE_SEARCH_DEBOUNCE_MS } from "@/lib/live-search";

type Bounds = { min: number; max: number } | null;

export interface MobileShopControlsProps {
  categories: { id: string; category: string }[];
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

interface Draft {
  category: string | null;
  age: string | null;
  gender: string | null;
  size: string | null;
  price: number | null;
  rating: boolean;
}

const chip = (active: boolean) =>
  `flex min-h-11 shrink-0 items-center justify-center border-2 px-3 text-[13px] font-extrabold transition ${
    active
      ? "border-brand bg-brand text-white shadow-hard-brand"
      : "border-[#f3d9e2] bg-white text-ink hover:bg-paper"
  }`;

function MobileShopControlsInner({
  categories,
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

  const sectionTitle = "mb-2 text-sm font-extrabold text-neutral-500";

  return (
    <div className="md:hidden">
      {/* Sticky search under the 60px mobile header. */}
      <div className="sticky top-[60px] z-30 -mx-4 bg-paper/95 px-4 pb-2 pt-2 backdrop-blur">
        <form onSubmit={submitSearch} role="search">
          <label className="relative block">
            <span className="sr-only">ابحثي عن منتج لطفلك</span>
            <Search
              className="pointer-events-none absolute start-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-brand-dark"
              aria-hidden
            />
            <input
              value={query}
              onChange={(e) => { setTyping(true); setQuery(e.target.value); }}
              onBlur={() => setTyping(false)}
              type="search"
              enterKeyHint="search"
              placeholder="ابحثي عن منتج لطفلك…"
              className="min-h-11 w-full border-2 border-[#bfe3d2] bg-white ps-10 pe-3.5 text-sm font-bold shadow-hard outline-none placeholder:text-neutral-400 focus:border-brand"
            />
          </label>
        </form>
      </div>

      {/* Gender segmented control. */}
      {kidsMode && (
        <div
          className="mt-1 grid grid-cols-3 gap-1 rounded-full border-2 border-[#f3d9e2] bg-white p-1"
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
                className={`min-h-11 text-sm font-extrabold transition ${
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
          className="-mx-4 mt-3 flex snap-x gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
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

      {/* Filter button + compact sort on one row. */}
      <div className="mt-2 flex items-center gap-2">
        <button
          type="button"
          onClick={openSheet}
          aria-haspopup="dialog"
          className="relative flex min-h-11 shrink-0 items-center gap-1.5 border-2 border-ink bg-white px-3 text-[13px] font-extrabold shadow-hard"
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden />
          فلترة
          {activeFilterCount > 0 && (
            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1 text-[11px] font-extrabold text-white">
              {activeFilterCount}
            </span>
          )}
        </button>
        <label className="flex min-w-0 flex-1 items-center gap-2">
          <span className="shrink-0 text-sm font-extrabold text-neutral-500">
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
            className="min-h-11 min-w-0 flex-1 border-2 border-[#f3d9e2] bg-white px-2 text-sm font-bold"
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
            className="min-h-11 shrink-0 px-1 text-sm font-extrabold text-brand-dark underline underline-offset-4"
          >
            مسح
          </button>
        )}
      </div>

      {/* Bottom sheet filters. */}
      {sheetOpen && (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="فلترة المنتجات">
          <button
            type="button"
            aria-label="إغلاق الفلاتر"
            onClick={() => setSheetOpen(false)}
            className="absolute inset-0 h-full w-full cursor-default bg-ink/50"
          />
          <div className="absolute inset-x-0 bottom-0 flex max-h-[88dvh] flex-col rounded-t-[28px] bg-white shadow-hard-lg">
            <div className="flex items-center justify-between px-5 pb-2 pt-4">
              <div>
                <p className="text-lg font-extrabold">فلترة المنتجات</p>
                <p className="text-sm font-bold text-neutral-500">
                  اختاري الأنسب لطفلك
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                aria-label="إغلاق"
                className="flex h-11 w-11 items-center justify-center border-2 border-[#f3d9e2] bg-paper"
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>

            <div className="overflow-y-auto px-5 pb-4">
              <p className={sectionTitle}>التصنيف</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  aria-pressed={!draft.category}
                  onClick={() =>
                    setDraft((d) => ({ ...d, category: null, price: priceBounds?.max ?? null }))
                  }
                  className={chip(!draft.category)}
                >
                  الكل
                </button>
                {categories.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={draft.category === c.category}
                    onClick={() =>
                      setDraft((d) => ({
                        ...d,
                        category: c.category,
                        price: boundsFor(c.category)?.max ?? null,
                      }))
                    }
                    className={chip(draft.category === c.category)}
                  >
                    {c.category}
                  </button>
                ))}
              </div>

              {kidsMode && (
                <>
                  <p className={`${sectionTitle} mt-5`}>العمر</p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      aria-pressed={!draft.age}
                      onClick={() => setDraft((d) => ({ ...d, age: null }))}
                      className={chip(!draft.age)}
                    >
                      كل الأعمار
                    </button>
                    {AGE_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        aria-pressed={draft.age === preset.id}
                        onClick={() =>
                          setDraft((d) => ({
                            ...d,
                            age: d.age === preset.id ? null : preset.id,
                          }))
                        }
                        className={chip(draft.age === preset.id)}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  <p className={`${sectionTitle} mt-5`}>النوع</p>
                  <div className="flex flex-wrap gap-2">
                    {GENDERS.map((g) => {
                      const active =
                        g.id === null ? !draft.gender : draft.gender === g.id;
                      return (
                        <button
                          key={g.label}
                          type="button"
                          aria-pressed={active}
                          onClick={() =>
                            setDraft((d) => ({ ...d, gender: g.id }))
                          }
                          className={chip(active)}
                        >
                          {g.label}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              {sizeGroups.length > 0 && (
                <>
                  <p className={`${sectionTitle} mt-5`}>المقاس</p>
                  {sizeGroups.map((group) => (
                    <div key={group.key} className="mt-2">
                      <p className="mb-1.5 text-xs font-black text-neutral-500">
                        {group.label}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {group.sizes.map((size) => (
                          <button
                            key={size}
                            type="button"
                            aria-pressed={draft.size === size}
                            aria-label={`مقاس ${size}`}
                            onClick={() =>
                              setDraft((d) => ({
                                ...d,
                                size: d.size === size ? null : size,
                              }))
                            }
                            className={`${chip(draft.size === size)} min-w-[44px]`}
                          >
                            {size}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </>
              )}

              {draftBounds && draft.price !== null && (
                <>
                  <div className="mt-5 flex items-center justify-between">
                    <p className={sectionTitle}>السعر</p>
                    <span className="text-sm font-extrabold" aria-live="polite">
                      {draft.price >= draftBounds.max
                        ? "كل الأسعار"
                        : `لحد ${formatPrice(draft.price)}`}
                    </span>
                  </div>
                  <input
                    type="range"
                    dir="ltr"
                    min={draftBounds.min}
                    max={draftBounds.max}
                    step={1}
                    value={draft.price}
                    aria-label="أقصى سعر"
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, price: Number(e.target.value) }))
                    }
                    className="h-11 w-full cursor-pointer accent-brand"
                  />
                  <div
                    dir="ltr"
                    className="flex justify-between text-xs font-bold text-neutral-500"
                    aria-hidden
                  >
                    <span>{formatPrice(draftBounds.min)}</span>
                    <span>{formatPrice(draftBounds.max)}</span>
                  </div>
                </>
              )}

              <p className={`${sectionTitle} mt-5`}>التقييم</p>
              <button
                type="button"
                aria-pressed={draft.rating}
                onClick={() => setDraft((d) => ({ ...d, rating: !d.rating }))}
                className={chip(draft.rating)}
              >
                ★ 4 نجوم فأعلى
              </button>
            </div>

            <div className="flex gap-2 border-t-2 border-[#f3d9e2] bg-white px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={clearDraft}
                className="min-h-11 shrink-0 border-2 border-ink bg-white px-4 font-extrabold"
              >
                مسح الكل
              </button>
              <button
                type="button"
                onClick={applyDraft}
                className="min-h-11 flex-1 bg-brand font-extrabold text-white shadow-hard-brand"
              >
                {draftCount > 0
                  ? `عرض النتائج (${draftCount} فلتر)`
                  : "عرض كل المنتجات"}
              </button>
            </div>
          </div>
        </div>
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
