"use client";

// Perf phase 3: filter sheet is downloaded only on first open.
import type { Dispatch, SetStateAction } from "react";
import { X } from "lucide-react";
import { AGE_PRESETS } from "@/lib/kids-theme";
import { formatPrice } from "@/lib/format";

export type FilterBounds = { min: number; max: number } | null;
export interface FilterDraft {
  category: string | null;
  age: string | null;
  gender: string | null;
  size: string | null;
  price: number | null;
  rating: boolean;
}
const GENDERS = [
  { id: null as string | null, label: "الكل" },
  { id: "girls", label: "بناتي" },
  { id: "boys", label: "ولادي" },
];
const chip = (active: boolean) =>
  `flex min-h-11 shrink-0 items-center justify-center border-2 px-3 text-[13px] font-extrabold transition ${
    active
      ? "border-brand bg-brand text-white shadow-hard-brand"
      : "border-[#f3d9e2] bg-white text-ink hover:bg-paper"
  }`;
const sectionTitle = "mb-2 text-sm font-extrabold text-neutral-500";

export interface MobileFilterSheetProps {
  categories: { id: string; category: string }[];
  kidsMode: boolean;
  draft: FilterDraft;
  setDraft: Dispatch<SetStateAction<FilterDraft>>;
  boundsFor: (category: string | null) => FilterBounds;
  draftBounds: FilterBounds;
  priceBounds: FilterBounds;
  sizeGroups: { key: string; label: string; sizes: string[] }[];
  draftCount: number;
  clearDraft: () => void;
  applyDraft: () => void;
  onClose: () => void;
}

export default function MobileFilterSheet({
  categories, kidsMode, draft, setDraft, boundsFor, draftBounds,
  sizeGroups, priceBounds, draftCount, clearDraft, applyDraft, onClose,
}: MobileFilterSheetProps) {
  return (
<div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="فلترة المنتجات">
  <button
    type="button"
    aria-label="إغلاق الفلاتر"
    onClick={onClose}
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
        onClick={onClose}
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
</div>  );
}
