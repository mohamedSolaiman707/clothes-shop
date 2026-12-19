import Image from "next/image";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Category } from "@/types";
import { STORE_NAME } from "@/lib/brand";
import { resolveImageUrl } from "@/lib/images";

type CategoryTileProps = {
  category: Category;
  /** Kids/ZOMA: tile image must be a real product photo from THIS
   *  category — never the stale adult billboard fallback (live defect:
   *  «حديثي ولادة» tile showed an adult man). No product photo yet =
   *  neutral kids placeholder. Street keeps billboard fallback. */
  kidsMode?: boolean;
};

// Design-fix: homepage category tile at a fixed landscape size.
// The image comes from GET /api/categories (first product image of the
// category, billboard image as fallback) — no per-tile client fetching.
const CategoryTile = ({ category, kidsMode = false }: CategoryTileProps) => {
  const src = resolveImageUrl(
    kidsMode ? category.productImageURL : category.imageURL
  );
  const name = category.category
    ? category.category[0].toUpperCase() + category.category.slice(1)
    : "";

  return (
    <Link
      href={`/shop/${category.category}`}
      className="group block bg-white border-2 border-ink overflow-hidden transition-all duration-200 hover:shadow-hard hover:-translate-x-0.5 hover:-translate-y-0.5"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-paper">
        {!src && (
          <div
            aria-hidden
            className="absolute inset-0 flex items-center justify-center bg-[#FDF3E7] text-4xl"
          >
            {kidsMode ? "🧸" : ""}
          </div>
        )}
        {src && (
          <Image
            src={src}
            alt={`تصنيف ${name}`}
            fill
            className="object-cover transition-transform duration-300 group-hover:scale-105"
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 50vw, 33vw"
            loading="lazy"
          />
        )}
        {/* Header-categories phase: the repeated «تسوّق الآن» chip on
            every tile was visual noise — the whole tile is the link, so
            the name plate plus a small arrow affordance is enough. */}
        <div className="absolute start-2.5 bottom-2.5 flex items-center gap-1.5 sm:start-4 sm:bottom-4 sm:gap-2">
          <p className="bg-paper text-ink font-extrabold text-[15px] px-2 py-0.5 border-2 border-ink -rotate-1 sm:text-lg sm:px-3 sm:py-1">
            {name}
          </p>
          <span
            aria-hidden
            className="flex h-7 w-7 items-center justify-center bg-ink text-paper border-2 border-ink transition-colors group-hover:bg-brand group-hover:text-white sm:h-9 sm:w-9"
          >
            <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" strokeWidth={2.6} />
          </span>
        </div>
      </div>
    </Link>
  );
};

// Header-categories phase: brand tile appended to the homepage
// categories grid when the category count would leave an orphan cell
// (e.g. 3 categories in the mobile 2-column grid). Ink background with
// the Z mark and bold type — deliberately no photo, so it reads as a
// designed brand block next to the photo tiles, same size and borders.
export const AllProductsTile = ({ kidsMode = false }: { kidsMode?: boolean }) => (
  <Link
    href="/shop"
    className="group block bg-ink border-2 border-ink overflow-hidden transition-all duration-200 hover:shadow-hard hover:-translate-x-0.5 hover:-translate-y-0.5"
  >
    <div className="relative flex aspect-[4/3] flex-col items-center justify-center gap-2 overflow-hidden px-3 text-center sm:gap-3">
      {kidsMode ? (
        <span dir="ltr" className="text-paper font-black text-2xl leading-tight">
          ZOMA
        </span>
      ) : (
      <Image
        src="/logo.png"
        alt={STORE_NAME}
        width={52}
        height={52}
        sizes="(max-width: 640px) 52px, 64px"
        className="rounded-sm border-2 border-paper sm:h-16 sm:w-16"
      />
      )}
      <p className="text-paper font-extrabold text-base leading-tight sm:text-xl">
        كل المنتجات
      </p>
      <span aria-hidden className="block h-1.5 w-10 bg-brand transition-all duration-200 group-hover:w-14" />
    </div>
  </Link>
);

export default CategoryTile;
