"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { Product } from "@/types";
import { formatPrice } from "@/lib/format";
import { colorHex } from "@/lib/color-map";
import { DEFAULT_COLOR } from "@/lib/variants";

interface ProductCard {
  data: Product;
}

const NEW_BADGE_WINDOW_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

const ProductCard: React.FC<ProductCard> = ({ data }) => {
  const baseUrl = "https://mo-clothes-shop-images.s3.eu-north-1.amazonaws.com";
  const router = useRouter();

  const handleClick = () => {
    router.push(`/product/${data?.id}`);
  };

  // ---------- Design phase: badges, dots and stock state ----------
  const variants = data.variants ?? [];
  const hasVariants = variants.length > 0;
  const totalStock = variants.reduce((sum, v) => sum + (v.stock ?? 0), 0);
  const soldOut = hasVariants && totalStock <= 0;

  const isNew = (() => {
    if (!data.createdAt) return false;
    const created = new Date(data.createdAt).getTime();
    if (Number.isNaN(created)) return false;
    return Date.now() - created <= NEW_BADGE_WINDOW_MS;
  })();

  const hasDiscount = !!(data.finalPrice && data.finalPrice > 0 && data.discount);

  const dotColors = (() => {
    const fromField = (data.colors ?? []).filter(
      (c) => c && c !== DEFAULT_COLOR
    );
    const names =
      fromField.length > 0
        ? fromField
        : Array.from(new Set(variants.map((v) => v.color))).filter(
            (c) => c && c !== DEFAULT_COLOR
          );
    return names.slice(0, 6);
  })();

  const secondImage = data.imageURLs?.[1];

  return (
    <div
      onClick={handleClick}
      className="group self-start cursor-pointer bg-white border-2 border-ink rounded-none p-0 overflow-hidden transition-all duration-200 hover:shadow-hard hover:-translate-x-0.5 hover:-translate-y-0.5"
    >
      {/* Image — unified 3:4, second image swaps in on hover */}
      <div className="aspect-[3/4] bg-gray-100 relative overflow-hidden border-b-2 border-ink">
        <Image
          src={`${baseUrl}${data.imageURLs[0]}`}
          alt={data.title}
          fill
          className="object-cover opacity-0 duration-300 transition-opacity"
          onLoad={(event: React.SyntheticEvent<HTMLImageElement, Event>) =>
            event.currentTarget.classList.remove("opacity-0")
          }
          sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
        />
        {secondImage && (
          <Image
            src={`${baseUrl}${secondImage}`}
            alt={data.title}
            fill
            className="object-cover opacity-0 transition-opacity duration-300 group-hover:opacity-100"
            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
          />
        )}

        {/* Sticker badges */}
        <div className="absolute top-3 start-3 flex flex-col items-start gap-2 z-10">
          {hasDiscount && (
            <span className="bg-brand text-white text-sm font-black px-2.5 py-1 border-2 border-ink -rotate-6 shadow-hard">
              خصم {data.discount}%
            </span>
          )}
          {isNew && !soldOut && (
            <span className="bg-ink text-paper text-xs font-black px-2.5 py-1 border-2 border-ink rotate-2">
              جديد
            </span>
          )}
          {soldOut && (
            <span className="bg-ink text-paper text-sm font-black px-2.5 py-1 border-2 border-ink -rotate-3">
              نفدت الكمية
            </span>
          )}
        </div>

        {/* Hover CTA bar */}
        <div
          className={`absolute inset-x-0 bottom-0 z-10 py-2.5 text-center text-sm font-black translate-y-full group-hover:translate-y-0 transition-transform duration-200 ${
            soldOut ? "bg-neutral-500 text-white" : "bg-ink text-paper"
          }`}
        >
          {soldOut ? "نفدت الكمية" : hasVariants ? "اختر مقاسك" : "عرض المنتج"}
        </div>
      </div>

      {/* Body */}
      <div className="p-3 space-y-2">
        <div>
          <p className="font-extrabold text-base leading-snug">{data.title}</p>
          <p className="text-xs font-semibold text-neutral-500">
            {data.category
              ? data.category[0].toUpperCase() + data.category.slice(1)
              : ""}
          </p>
        </div>

        {dotColors.length > 0 && (
          <div className="flex items-center gap-1.5">
            {dotColors.map((colorName) => (
              <span
                key={colorName}
                title={colorName}
                className="inline-block h-4 w-4 rounded-full border-2 border-ink"
                style={{ backgroundColor: colorHex(colorName) }}
              />
            ))}
          </div>
        )}

        <div className="flex items-baseline gap-2">
          {data.finalPrice && data.finalPrice > 0 ? (
            <>
              <span className="text-lg font-black text-brand">
                {formatPrice(data.finalPrice)}
              </span>
              <span className="text-sm font-semibold text-neutral-400 line-through">
                {formatPrice(data?.price)}
              </span>
            </>
          ) : (
            <span className="text-lg font-black">{formatPrice(data?.price)}</span>
          )}
        </div>
      </div>
    </div>
  );
};

export default ProductCard;
