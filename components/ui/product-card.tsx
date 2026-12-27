"use client";

import { useRef } from "react";
import SafeImage from "@/components/safe-image";
import { useRouter } from "next/navigation";
import { Product } from "@/types";
import { formatPrice } from "@/lib/format";
import { colorHex } from "@/lib/color-map";
import { DEFAULT_COLOR, priceDisplay } from "@/lib/variants";
import Link from "next/link";
import FavoriteButton from "@/components/favorite-button";
import Stars from "@/components/reviews/stars";
import { ageRangeLabel, genderLabel, isKidsLikeTheme } from "@/lib/kids-theme";
import { useStoreTheme } from "@/components/store-theme-context";
import { resolveImageUrl, validStoredImagePaths } from "@/lib/images";

interface ProductCard {
  data: Product;
}

const NEW_BADGE_WINDOW_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

const ProductCard: React.FC<ProductCard> = ({ data }) => {
  const isKidsTheme = isKidsLikeTheme(useStoreTheme());
  const ageLabel = ageRangeLabel(data);
  const genderText = genderLabel(data.gender);
  const router = useRouter();

  // Fast-nav phase: the whole-card tap target is this div onClick +
  // router.push, which Next never prefetches (only <Link> does) — so
  // the main tap used to start loading only AFTER the tap. Prefetch
  // on first intent (hover / focus / touchstart), once per card: by
  // tap time the loading shell + route payload are already warm.
  const prefetchedRef = useRef(false);
  const prefetchProduct = () => {
    if (prefetchedRef.current || !data?.id) return;
    prefetchedRef.current = true;
    router.prefetch(`/product/${data.id}`);
  };

  const handleClick = () => {
    // Announce to the top progress bar (not an anchor click).
    window.dispatchEvent(new Event("zayy:navigation-start"));
    router.push(`/product/${data?.id}`);
  };

  // ---------- Design phase: badges, dots and stock state ----------
  const variants = (Array.isArray(data.variants) ? data.variants : []).filter(
    (variant) => variant && typeof variant === "object"
  );
  const hasVariants = variants.length > 0;
  const totalStock = variants.reduce(
    (sum, v) => sum + (Number.isFinite(Number(v.stock)) ? Number(v.stock) : 0),
    0
  );
  const soldOut = hasVariants && totalStock <= 0;

  const isNew = (() => {
    if (!data.createdAt) return false;
    const created = new Date(data.createdAt).getTime();
    if (Number.isNaN(created)) return false;
    return Date.now() - created <= NEW_BADGE_WINDOW_MS;
  })();

  // Honest price: min in-stock variant, compare-at only when
  // genuinely higher (lib/variants priceDisplay) — the card and the
  // product page header always show the same number.
  const display = priceDisplay(data);
  const hasDiscount = display.discountPercent !== null && display.discountPercent > 0;

  const dotColors = (() => {
    const fromField = (Array.isArray(data.colors) ? data.colors : []).filter(
      (c): c is string => typeof c === "string" && Boolean(c) && c !== DEFAULT_COLOR
    );
    const names =
      fromField.length > 0
        ? fromField
        : Array.from(new Set(variants.map((v) => v.color))).filter(
            (c): c is string =>
              typeof c === "string" && Boolean(c) && c !== DEFAULT_COLOR
          );
    return names.slice(0, 6);
  })();

  // Kids-demo repair: never render `${host}${imageURLs[0]}` blindly —
  // an imageless product produced «…amazonaws.comundefined». Only
  // valid stored paths render; otherwise a neutral placeholder.
  const validImages = validStoredImagePaths(data.imageURLs);
  const mainImage = resolveImageUrl(validImages[0]);
  const secondImage = resolveImageUrl(validImages[1]);

  return (
    <div
      onClick={handleClick}
      onMouseEnter={prefetchProduct}
      onFocus={prefetchProduct}
      onTouchStart={prefetchProduct}
      className="product-card group self-start cursor-pointer bg-white border-2 border-ink rounded-none p-0 overflow-hidden transition-all duration-200 hover:shadow-hard hover:-translate-x-0.5 hover:-translate-y-0.5"
    >
      {/* Image — unified 3:4, second image swaps in on hover */}
      <div className="aspect-[4/5] sm:aspect-[3/4] bg-gray-100 relative overflow-hidden border-b-2 border-ink">
        {mainImage ? (
          <SafeImage
            src={mainImage}
            alt={data.title}
            fill
            className="object-cover opacity-0 duration-300 transition-opacity"
            onLoad={(event: React.SyntheticEvent<HTMLImageElement, Event>) =>
              event.currentTarget.classList.remove("opacity-0")
            }
            sizes="(max-width: 768px) 50vw, (max-width: 1200px) 33vw, 25vw"
          />
        ) : (
          <div
            aria-hidden
            className="absolute inset-0 flex items-center justify-center bg-[#FDF3E7] px-3 text-center text-sm font-extrabold text-neutral-400"
          >
            صورة المنتج قريبًا
          </div>
        )}
        {secondImage && (
          <SafeImage
            src={secondImage}
            alt={data.title}
            fill
            // Thumb-hover phase: second-image swap only on devices
            // with a real hover pointer, so touch taps never stick
            // on the second image. The image is already rendered
            // (preloaded) behind the first — no flicker, no shift.
            className="object-cover opacity-0 transition-opacity duration-300 motion-reduce:transition-none [@media(hover:hover)_and_(pointer:fine)]:group-hover:opacity-100"
            sizes="(max-width: 768px) 50vw, (max-width: 1200px) 33vw, 25vw"
            loading="lazy"
          />
        )}

        {/* Sticker badges */}
        <div className="absolute top-2 start-2 flex flex-col items-start gap-1.5 z-10 sm:top-3 sm:start-3 sm:gap-2">
          {hasDiscount && (
            <span className="bg-brand-dark text-white text-xs font-black px-2 py-0.5 border-2 border-ink -rotate-6 sm:text-sm sm:px-2.5 sm:py-1 shadow-hard">
              خصم <bdi dir="ltr">{display.discountPercent}%</bdi>
            </span>
          )}
          {isNew && !soldOut && (
            <span className="bg-ink text-paper text-[11px] font-black px-2 py-0.5 border-2 border-ink rotate-2 sm:text-xs sm:px-2.5 sm:py-1">
              جديد
            </span>
          )}
          {soldOut && (
            <span className="bg-ink text-paper text-xs font-black px-2 py-0.5 border-2 border-ink -rotate-3 sm:text-sm sm:px-2.5 sm:py-1">
              نفدت الكمية
            </span>
          )}
        </div>

        {/* Wishlist phase: heart toggle, opposite corner from the
            sticker badges; tapping it never opens the product. */}
        <FavoriteButton
          productId={data.id}
          product={data}
          productTitle={data.title}
          className="absolute top-2 end-2 z-20 sm:top-3 sm:end-3"
        />

        {/* Hover CTA bar */}
        <div
          className={`absolute inset-x-0 bottom-0 z-10 flex min-h-11 items-center justify-center py-2 text-center text-xs font-extrabold sm:py-2.5 sm:text-sm translate-y-full [@media(hover:hover)_and_(pointer:fine)]:group-hover:translate-y-0 transition-transform duration-200 motion-reduce:transition-none ${
            soldOut ? "bg-neutral-500 text-white" : "bg-ink text-paper"
          }`}
        >
          {soldOut ? "نفدت الكمية" : hasVariants ? (isKidsTheme ? "اختاري مقاس طفلك" : "اختر مقاسك") : "عرض المنتج"}
        </div>
      </div>

      {/* Body */}
      <div className="p-2 space-y-1 sm:p-3 sm:space-y-2">
        <div>
          <Link
            href={`/product/${data.id}`}
            prefetch
            onClick={(event) => event.stopPropagation()}
            className="font-bold text-[15px] leading-snug hover:text-brand-dark hover:underline"
          >
            {data.title}
          </Link>
          <p className="truncate text-xs font-semibold text-neutral-500">
            {/* Brands phase: brand first (mothers scan by brand),
                category after it; unbranded pieces keep category only. */}
            {data.brand?.name ? (
              <>
                <span className="font-extrabold text-brand-dark">
                  {data.brand.name}
                </span>
                {typeof data.category === "string" && data.category
                  ? ` • ${data.category[0].toUpperCase() + data.category.slice(1)}`
                  : ""}
              </>
            ) : typeof data.category === "string" && data.category ? (
              data.category[0].toUpperCase() + data.category.slice(1)
            ) : (
              ""
            )}
          </p>
        </div>

        {/* Kids-fixes: age + gender badges when the data exists —
            mothers scan by age first. */}
        {(ageLabel || genderText) && (
          <div className="flex flex-wrap gap-1.5">
            {ageLabel && (
              <span className="rounded-full bg-[#E3F2E9] px-2 py-0.5 text-[11px] font-extrabold text-[#1F7A5C] sm:text-xs">
                {ageLabel}
              </span>
            )}
            {genderText && (
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold sm:text-xs ${
                  data.gender === "girls"
                    ? "bg-[#FDE8EF] text-[#8A3B57]"
                    : data.gender === "boys"
                      ? "bg-[#E1F0FA] text-[#2C5F7C]"
                      : "bg-[#FFF3D6] text-[#8A6414]"
                }`}
              >
                {genderText}
              </span>
            )}
          </div>
        )}

        {dotColors.length > 0 && (
          <div className="flex items-center gap-1.5">
            {dotColors.map((colorName) => (
              <span
                key={colorName}
                title={colorName}
                className="inline-block h-3.5 w-3.5 rounded-full border-2 border-ink sm:h-4 sm:w-4"
                style={{ backgroundColor: colorHex(colorName) }}
              />
            ))}
          </div>
        )}

        {/* Reviews phase: stars ONLY from real approved reviews. */}
        {data.ratingSummary &&
        Number.isFinite(Number(data.ratingSummary.average)) &&
        Number(data.ratingSummary.count) > 0 ? (
          <div className="flex items-center gap-1.5">
            <Stars value={data.ratingSummary.average} size={14} />
            <span className="text-xs font-black">
              {data.ratingSummary.average}
            </span>
            <span className="text-xs font-semibold text-neutral-500">
              ({data.ratingSummary.count})
            </span>
          </div>
        ) : null}

        <div className="flex flex-wrap items-baseline gap-2">
          {display.isFromPrice && (
            <span className="text-xs font-bold text-neutral-500">يبدأ من</span>
          )}
          <span
            className={`text-base font-black ${
              display.compareAt ? "text-brand-dark" : ""
            }`}
          >
            {formatPrice(display.price)}
          </span>
          {display.compareAt !== null && (
            <span className="text-xs font-semibold text-neutral-500 line-through sm:text-sm">
              {formatPrice(display.compareAt)}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

export default ProductCard;
