"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

import Gallery from "@/components/gallery/gallery";
import Info from "@/components/gallery/info";
import dynamic from "next/dynamic";

// Perf phase 3: below-fold complete-look loads after first paint.
const CompleteLook = dynamic(() => import("./complete-look"), { ssr: false });
import type { FitCounts } from "@/lib/reviews";
import EditorialSections from "./editorial-sections";
import Container from "@/components/ui/container";
import { type Product } from "@/types";
import { DEFAULT_COLOR, colorOptionsFor } from "@/lib/variants";
import useTasteProfile from "@/hooks/use-taste-profile";
import {
  filterImagesForColor,
  normalizeProductImages,
  spinFramesFromImages,
} from "@/lib/images";

type ProductItemProps = {
  product: Product;
  categorySizes: { id: string; name: string }[];
  /** Creative-display phase: configured free-shipping threshold (0 = none). */
  freeShippingThreshold?: number;
  /** Shipping-upgrade phase: admin-entered zone delivery estimates. */
  shippingEstimates?: { zoneName: string; estimate: string }[];
  /** Fit engine: verified fit counts for the fit card (cheap
   *  aggregate fetched with the first paint). */
  fitCounts?: FitCounts | null;
  /** Fast-nav phase: related + reviews + Q&A, server-rendered by
   *  the page behind Suspense and slotted in below the fold so they
   *  never block the gallery/price/CTA paint. A ReactNode slot keeps
   *  this client component free of their data fetching. */
  belowFold?: React.ReactNode;
  /** Hardening: exchange window + coverage label (server props). */
  exchangeDays?: number;
  shippingCoverageLabel?: string;
  /** Bosta customer phase: trust line only when admin-enabled. */
  bostaEnabled?: boolean;
};

// SEO + speed phase: product and category sizes arrive as
// server-rendered props (lib/server-data via the page) instead of
// client fetches to our own API after mount. Fast-nav phase:
// related/reviews/Q&A arrive as the belowFold server slot. Only the
// selected color/size remain client state, exactly as before.
const ProductItem = ({
  product,
  categorySizes,
  freeShippingThreshold = 0,
  shippingEstimates = [],
  fitCounts = null,
  belowFold,
  exchangeDays = 14,
  shippingCoverageLabel = "شحن داخل مصر",
  bostaEnabled = false,
}: ProductItemProps) => {
  // Per-color images: the selected color lives here so the gallery and
  // the info panel (color picker) always share it.
  const [selectedColor, setSelectedColor] = useState<string>("");
  const [selectedSizeName, setSelectedSizeName] = useState<string>("");

  // Smart package 2: viewing a product teaches the on-device taste
  // profile (category/colors), once per product per mount.
  const tasteRecordedFor = useRef<string | null>(null);
  useEffect(() => {
    if (tasteRecordedFor.current === product.id) return;
    tasteRecordedFor.current = product.id;
    useTasteProfile.getState().record(product, "view");
  }, [product]);

  // Per-color images: effective color = the shopper's choice when it is
  // one of this product's colors, else the first color (same default the
  // info panel uses). The gallery shows that color's images plus the
  // generic ones; legacy products have no tagged images, so they get the
  // full gallery exactly as before.
  const colorOptions = colorOptionsFor(product);
  const effectiveColor = colorOptions.includes(selectedColor)
    ? selectedColor
    : colorOptions[0] ?? DEFAULT_COLOR;
  const filteredImages = filterImagesForColor(
    normalizeProductImages(product),
    effectiveColor
  );
  const galleryImages = filteredImages.map((img) => img.url);
  // AI model-photo phase: drag-to-rotate frames + honesty-note URLs,
  // from the same color-filtered set the gallery shows.
  const spinFrames = spinFramesFromImages(filteredImages);
  const aiImageUrls = filteredImages
    .filter((img) => img.isAiGenerated)
    .map((img) => img.url);

  // Color-crossfade phase: other colors' first images, warmed by the
  // gallery at idle so switching color is usually instant.
  const allImages = normalizeProductImages(product);
  const preloadImages = Array.from(
    new Set(
      colorOptions
        .filter((color) => color !== effectiveColor)
        .map((color) => filterImagesForColor(allImages, color)[0]?.url)
        .filter((url): url is string => Boolean(url))
    )
  );

  const completeLook = product.completeLook;

  return (
    <div>
      <Container>
        <div className="px-4 py-4 sm:px-6 lg:px-16 lg:py-10">
          {/* Design phase: breadcrumb */}
          <nav
            aria-label="breadcrumb"
            className="flex flex-wrap items-center gap-x-2 gap-y-1 mb-3 text-xs font-bold sm:text-sm lg:mb-8"
          >
            <Link href="/" className="hover:text-brand">
              الرئيسية
            </Link>
            <span className="text-brand font-extrabold">/</span>
            <Link href="/shop" className="hover:text-brand">
              المتجر
            </Link>
            <span className="text-brand font-extrabold">/</span>
            <Link
              href={`/shop/${product?.category}`}
              className="hover:text-brand"
            >
              {product?.category}
            </Link>
            <span className="text-brand font-extrabold">/</span>
            <span className="text-neutral-500">{product?.title}</span>
          </nav>

          <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-12">
            {/* Color-crossfade phase: no remount on color change —
                resetKey resets the gallery to the new color's first
                image while the old image stays visible until the
                new one loads, then crossfades (no white flash). */}
            <Gallery
              resetKey={effectiveColor}
              preloadImages={preloadImages}
              images={galleryImages}
              alt={product.title}
              spinFrames={spinFrames}
              aiImageUrls={aiImageUrls}
              videoUrl={product.videoUrl}
            />
            <div className="mt-4 sm:mt-6 lg:mt-0 lg:sticky lg:top-24">
              <Info
                data={product}
                categories={categorySizes}
                availableSizes={product.productSizes ?? []}
                selectedColor={effectiveColor}
                onColorChange={setSelectedColor}
                selectedSizeName={selectedSizeName}
                onSizeNameChange={setSelectedSizeName}
                freeShippingThreshold={freeShippingThreshold}
                shippingEstimates={shippingEstimates}
                fitCounts={fitCounts}
                exchangeDays={exchangeDays}
                shippingCoverageLabel={shippingCoverageLabel}
                bostaEnabled={bostaEnabled}
              />
            </div>
          </div>

          {/* Creative-display phase: كمّل اللوك, then editorial rows,
              then the below-fold slot (related rail when it isn't
              the fallback, reviews, Q&A). */}
          <CompleteLook
            key={product.id}
            hero={product}
            completeLook={completeLook}
            heroColor={effectiveColor}
            heroSizeName={selectedSizeName}
            onHeroSelectionChange={(color, sizeName) => {
              setSelectedColor(color);
              setSelectedSizeName(sizeName);
            }}
          />
          <EditorialSections
            blocks={product.editorialBlocks}
            productTitle={product.title}
          />

          {/* Fast-nav phase: related / reviews / Q&A stream in
              here (server slot from the page). */}
          {belowFold}

          {/* Spacer so the sticky mobile add-to-cart bar never covers content */}
          <div className="h-[calc(7.5rem+env(safe-area-inset-bottom))] lg:hidden" />
        </div>
      </Container>
    </div>
  );
};

export default ProductItem;
