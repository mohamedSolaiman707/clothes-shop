import Link from "next/link";

import {
  AGE_PRESETS,
  agePresetById,
  parseProductGender,
} from "@/lib/kids-theme";

// Kids-fixes phase: age + gender facet chips shared by /shop, category
// and featured listings, so the chips (and their active state) persist
// with search/filters everywhere instead of disappearing off /shop.
// Every chip preserves all other URL params; tapping the active chip
// clears just that facet.

type SearchParams = { [key: string]: string | string[] | undefined };

const chipClass = (active: boolean) =>
  `flex min-h-11 items-center border-2 border-ink px-3 py-1.5 text-sm font-extrabold shadow-hard transition ${
    active ? "bg-brand text-white" : "bg-white hover:bg-paper"
  }`;

function hrefWith(
  basePath: string,
  searchParams: SearchParams,
  key: string,
  value: string | null
): string {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(searchParams)) {
    if (k !== key && typeof v === "string") params.set(k, v);
  }
  if (value) params.set(key, value);
  const qs = params.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

export default function FacetChips({
  basePath,
  searchParams,
  resultCount,
  showGender = false,
}: {
  basePath: string;
  searchParams: SearchParams;
  resultCount: number;
  /** Gender row is kids-mode only; street shop keeps its exact UI. */
  showGender?: boolean;
}) {
  const activeGender = parseProductGender(
    typeof searchParams.gender === "string" ? searchParams.gender : null
  );
  const genderChips: { id: string | null; label: string }[] = [
    { id: null, label: "الكل" },
    { id: "girls", label: "بناتي" },
    { id: "boys", label: "ولادي" },
  ];

  return (
    <>
      {/* Gender facet: بناتي/ولادي include unisex pieces. */}
      {showGender && (
      <div
        className="mb-3 flex flex-wrap items-center gap-2"
        aria-label="التسوق حسب النوع"
      >
        <span className="text-sm font-extrabold text-neutral-500">النوع:</span>
        {genderChips.map((chip) => {
          const active =
            chip.id === null ? !activeGender : activeGender === chip.id;
          return (
            <Link
              key={chip.label}
              href={hrefWith(basePath, searchParams, "gender", chip.id)}
              aria-pressed={active}
              className={chipClass(active)}
            >
              {chip.label}
            </Link>
          );
        })}
      </div>
      )}

      {/* Age chips (?age=preset). */}
      <div
        className="mb-5 flex flex-wrap items-center gap-2"
        aria-label="التسوق حسب العمر"
      >
        <span className="text-sm font-extrabold text-neutral-500">
          حسب العمر:
        </span>
        {AGE_PRESETS.map((preset) => {
          const active = searchParams.age === preset.id;
          return (
            <Link
              key={preset.id}
              href={hrefWith(
                basePath,
                searchParams,
                "age",
                active ? null : preset.id
              )}
              aria-pressed={active}
              className={chipClass(active)}
            >
              {preset.label}
              {active ? " ✕" : ""}
            </Link>
          );
        })}
        {agePresetById(searchParams.age) && resultCount === 0 && (
          <span className="text-sm font-bold text-neutral-500">
            لسه مفيش قطع مسجلة للعمر ده
          </span>
        )}
      </div>
    </>
  );
}
