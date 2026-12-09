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
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
          />
        )}
        <div className="absolute start-4 bottom-4 flex flex-col items-start gap-2">
          <p className="bg-paper text-ink font-black text-xl px-3 py-1 border-2 border-ink -rotate-1">
            {name}
          </p>
          <span className="bg-ink text-paper text-sm font-black px-3 py-1.5 border-2 border-ink transition-colors group-hover:bg-brand group-hover:text-white">
            تسوّق الآن
          </span>
        </div>
      </div>
    </Link>
  );
};

export default CategoryTile;
