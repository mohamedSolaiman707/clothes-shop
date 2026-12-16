"use client";

import { useEffect, useState } from "react";
import { Heart } from "lucide-react";

import useFavorites from "@/hooks/use-favorites";
import useTasteProfile from "@/hooks/use-taste-profile";
import type { TasteProduct } from "@/lib/taste-profile";

// Wishlist phase: heart toggle («أعجبني») shared by product cards
// (variant="card", floating over the image) and the product page
// (variant="page", labeled button beside add-to-cart). Saved state is
// a filled accent heart; unsaved is an outline. Tapping never triggers
// the card's navigation.

interface FavoriteButtonProps {
  productId: string;
  variant?: "card" | "page";
  className?: string;
  /** Smart package 2: full product so saving teaches on-device taste. */
  product?: TasteProduct;
  /** Product name for the aria-label (screen readers hear WHICH
   *  product the heart belongs to, not just «المفضلة»). */
  productTitle?: string;
}

const FavoriteButton: React.FC<FavoriteButtonProps> = ({
  productId,
  variant = "card",
  className = "",
  product,
  productTitle,
}) => {
  const ids = useFavorites((state) => state.ids);
  const toggle = useFavorites((state) => state.toggle);

  // Favorites persist in localStorage — render the unsaved state until
  // mounted so server/client markup never mismatches.
  const [isMounted, setIsMounted] = useState(false);
  useEffect(() => {
    setIsMounted(true);
  }, []);

  const isSaved = isMounted && ids.includes(productId);
  const titleForLabel = productTitle ?? product?.title;

  const handleClick = (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    toggle(productId);
    if (!isSaved && product) {
      useTasteProfile.getState().record(product, "wishlist");
    }
  };

  const heart = (
    <Heart
      className={`h-5 w-5 transition ${
        isSaved ? "fill-brand text-brand" : "text-ink"
      }`}
      strokeWidth={2.4}
      aria-hidden
    />
  );

  if (variant === "page") {
    return (
      <button
        type="button"
        onClick={handleClick}
        aria-pressed={isSaved}
        aria-label={
          titleForLabel
            ? isSaved
              ? `شيل ${titleForLabel} من المفضلة`
              : `ضيف ${titleForLabel} للمفضلة`
            : isSaved
              ? "شيل من المفضلة"
              : "ضيف للمفضلة"
        }
        className={`flex h-12 items-center gap-2 border-2 border-ink px-4 font-extrabold text-base shadow-hard transition hover:bg-paper ${
          isSaved ? "bg-white text-brand-dark" : "bg-white text-ink"
        } ${className}`}
      >
        {heart}
        {isSaved ? "في المفضلة" : "المفضلة"}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-pressed={isSaved}
      aria-label={
          titleForLabel
            ? isSaved
              ? `شيل ${titleForLabel} من المفضلة`
              : `ضيف ${titleForLabel} للمفضلة`
            : isSaved
              ? "شيل من المفضلة"
              : "ضيف للمفضلة"
        }
      className={`flex h-11 w-11 items-center justify-center border-2 border-ink bg-white shadow-hard transition hover:bg-paper active:scale-95 ${className}`}
    >
      {heart}
    </button>
  );
};

export default FavoriteButton;
