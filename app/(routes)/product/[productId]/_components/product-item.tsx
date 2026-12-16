"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

import Gallery from "@/components/gallery/gallery";
import Info from "@/components/gallery/info";
import CompleteLook from "./complete-look";
import ProductReviews from "@/components/reviews/product-reviews";
import ProductQa from "@/components/reviews/product-qa";
import type { ProductReviewsData } from "@/lib/reviews-server";
import type { PublicQuestion } from "@/lib/reviews";
import EditorialSections from "./editorial-sections";
import Container from "@/components/ui/container";
import ProductCard from "@/components/ui/product-card";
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
  related: Product[];
  categorySizes: { id: string; name: string }[];
  /** Creative-display phase: configured free-shipping threshold (0 = none). */
  freeShippingThreshold?: number;
  /** Shipping-upgrade phase: admin-entered zone delivery estimates. */
  shippingEstimates?: { zoneName: string; estimate: string }[];
  /** Reviews phase: approved reviews + summary (server-fetched). */
  productReviews?: ProductReviewsData;
  /** Q&A phase: answered questions (server-fetched). */
  answeredQuestions?: PublicQuestion[];
  /** Hardening: exchange window + coverage label (server props). */
  exchangeDays?: number;
  shippingCoverageLabel?: string;
};

// SEO + speed phase: product, related products and category sizes
// now arrive as server-rendered props (lib/server-data via the page)
// instead of three client fetches to our own API after mount — the
// page paints with real content, crawlers see it, and there is no
// loading skeleton on the normal path. Only the selected color
// remains client state, exactly as before.
const ProductItem = ({
  product,
  related,
  categorySizes,
  freeShippingThreshold = 0,
  shippingEstimates = [],
  productReviews,
  answeredQuestions = [],
  exchangeDays = 14,
  shippingCoverageLabel = "شحن داخل مصر",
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

  // Creative-display phase: complete-the-look + editorial ride on the
  // product detail read. When the look fell back to same-category
  // suggestions it IS the «منتجات مشابهة» section, so the old related
  // rail hides instead of duplicating heading and products; with
  // owner picks, related stays but never repeats a picked product.
  const completeLook = product.completeLook;
  const completeLookIds = new Set(
    (completeLook?.products ?? []).map((p) => p.id)
  );
  const showRelated =
    related.length > 0 &&
    !(completeLook?.isFallback && completeLook.products.length > 0);
  const relatedToShow = related.filter((p) => !completeLookIds.has(p.id));

  return (
    <div>
      <Container>
        <div className="px-4 py-6 sm:px-6 lg:px-16 lg:py-10">
          {/* Design phase: breadcrumb */}
          <nav
            aria-label="breadcrumb"
            className="flex flex-wrap items-center gap-x-2 gap-y-1 mb-5 text-xs font-bold sm:text-sm lg:mb-8"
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
            {/* Remounting on color change resets the gallery to the
                first image of the newly filtered set. */}
            <Gallery
              key={effectiveColor}
              images={galleryImages}
              alt={product.title}
              spinFrames={spinFrames}
              aiImageUrls={aiImageUrls}
              videoUrl={product.videoUrl}
            />
            <div className="mt-6 sm:mt-12 lg:mt-0 lg:sticky lg:top-24">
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
                fitCounts={productReviews?.fitCounts ?? null}
                exchangeDays={exchangeDays}
                shippingCoverageLabel={shippingCoverageLabel}
              />
            </div>
          </div>

          {/* Creative-display phase: كمّل اللوك, then editorial rows,
              then the related rail (when it isn't the fallback). */}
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

          {showRelated && relatedToShow.length > 0 && (
            <div className="mt-12 space-y-4 lg:mt-16 lg:space-y-6">
              <h3 className="font-extrabold text-[22px] lg:text-3xl">
                منتجات مشابهة
                <span className="mt-1.5 block h-1.5 w-12 bg-brand lg:mt-2 lg:w-16" />
              </h3>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-6">
                {relatedToShow.map((item: Product) => {
                  return <ProductCard key={item.id} data={item} />;
                })}
              </div>
            </div>
          )}

          {/* Reviews + Q&A phase: verified reviews, then questions. */}
          {productReviews ? (
            <ProductReviews
              summary={productReviews.summary}
              fitLabel={productReviews.fitLabel}
              fitCounts={productReviews.fitCounts}
              reviews={productReviews.reviews}
            />
          ) : null}
          <ProductQa productId={product.id} questions={answeredQuestions} />

          {/* Spacer so the sticky mobile add-to-cart bar never covers content */}
          <div className="h-16 lg:hidden" />
        </div>
      </Container>
    </div>
  );
};

export default ProductItem;
