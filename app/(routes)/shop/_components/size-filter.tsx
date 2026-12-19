"use client";

import { Suspense } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Skeleton from "@/components/ui/skeleton";
import { groupSizeNames } from "@/lib/sizes";

/** Quick-fixes phase: size filter chips for the shop sidebar.
 *  Toggles the ?size= param while preserving sort/price/search. */
// Suspense-fix phase (Next 15): useSearchParams() must sit inside a
// <Suspense> boundary or the production build fails while prerendering
// any page that renders this component (dev mode hides it). The default
// export below is the boundary; the inner component is unchanged.
const SizeFilterInner = ({ sizes, kidsMode = false }: { sizes: string[]; kidsMode?: boolean }) => {
  const pathName = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const selected = searchParams.get("size");

  if (sizes.length === 0) return null;

  const toggle = (size: string) => {
    const current = new URLSearchParams(Array.from(searchParams.entries()));
    if (selected === size) {
      current.delete("size");
    } else {
      current.set("size", size);
    }
    const search = current.toString();
    router.replace(`${pathName}${search ? `?${search}` : ""}`);
  };

  return (
    <div className="mt-2">
      <p className="font-extrabold text-lg">
        المقاس
        <span className="mt-1 block h-1 w-10 bg-brand" />
      </p>
      {/* Grouped letter / waist / EU with headings — a flat mix of
          M, 32 and 42 read as one confusing scale. */}
      {(kidsMode
        ? // Kids-fixes: adult waist (32/34) and EU (36+) groups are
          // street leftovers — mothers filter by age-size labels.
          groupSizeNames(sizes)
            .filter((g) => g.key === "other" || g.key === "letter")
            .map((g) =>
              g.key === "other" ? { ...g, label: "مقاس بالعمر" } : g
            )
            .sort((a, b) => (a.key === "other" ? -1 : b.key === "other" ? 1 : 0))
        : groupSizeNames(sizes)
      ).map((group) => (
        <div key={group.key} className="mt-2.5">
          <p className="text-xs font-black text-neutral-500">{group.label}</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {group.sizes.map((size) => (
              <button
                key={size}
                type="button"
                onClick={() => toggle(size)}
                aria-pressed={selected === size}
                aria-label={`مقاس ${size}`}
                className={`min-h-11 min-w-[44px] border-2 border-ink px-2.5 py-1.5 text-sm font-extrabold transition ${
                  selected === size
                    ? "bg-ink text-paper shadow-hard"
                    : "bg-white hover:bg-paper"
                }`}
              >
                {size}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
};

const SizeFilter = ({ sizes, kidsMode = false }: { sizes: string[]; kidsMode?: boolean }) => {
  if (sizes.length === 0) return null;
  return (
    <Suspense
      fallback={
        <div className="mt-2" aria-label="جاري تحميل فلتر المقاسات">
          <Skeleton className="h-24 w-full rounded-none" />
        </div>
      }
    >
      <SizeFilterInner sizes={sizes} kidsMode={kidsMode} />
    </Suspense>
  );
};

export default SizeFilter;
