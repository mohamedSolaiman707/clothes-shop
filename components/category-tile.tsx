import Image from "next/image";
import Link from "next/link";
import { Category } from "@/types";

const baseUrl = "https://mo-clothes-shop-images.s3.eu-north-1.amazonaws.com";

// Product image paths and billboard image paths are stored with
// inconsistent leading slashes in the existing data — normalize so both
// resolve against the bucket exactly once.
const toSrc = (raw?: string | null): string | null => {
  if (!raw) return null;
  if (raw.startsWith("http")) return raw;
  return `${baseUrl}/${raw.replace(/^\/+/, "")}`;
};

type CategoryTileProps = {
  category: Category;
};

// Design-fix: homepage category tile at a fixed landscape size.
// The image comes from GET /api/categories (first product image of the
// category, billboard image as fallback) — no per-tile client fetching.
const CategoryTile = ({ category }: CategoryTileProps) => {
  const src = toSrc(category.imageURL);
  const name = category.category
    ? category.category[0].toUpperCase() + category.category.slice(1)
    : "";

  return (
    <Link
      href={`/shop/${category.category}`}
      className="group block bg-white border-2 border-ink overflow-hidden transition-all duration-200 hover:shadow-hard hover:-translate-x-0.5 hover:-translate-y-0.5"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-paper">
        {src && (
          <Image
            src={src}
            alt={name}
            fill
            className="object-cover transition-transform duration-300 group-hover:scale-105"
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 50vw, 33vw"
          />
        )}
        <div className="absolute start-2.5 bottom-2.5 flex flex-col items-start gap-1.5 sm:start-4 sm:bottom-4 sm:gap-2">
          <p className="bg-paper text-ink font-black text-base px-2 py-0.5 border-2 border-ink -rotate-1 sm:text-xl sm:px-3 sm:py-1">
            {name}
          </p>
          <span className="bg-ink text-paper text-xs font-black px-2 py-1 border-2 border-ink sm:text-sm sm:px-3 sm:py-1.5 transition-colors group-hover:bg-brand group-hover:text-white">
            تسوّق الآن
          </span>
        </div>
      </div>
    </Link>
  );
};

export default CategoryTile;
