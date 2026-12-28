import { Suspense } from "react";
import { type Metadata } from "next";
import { notFound } from "next/navigation";

import ProductItem from "./_components/product-item";
import Footer from "@/components/footer";
import JsonLd from "@/components/json-ld";
import ProductCard from "@/components/ui/product-card";
import Skeleton from "@/components/ui/skeleton";
import dynamic from "next/dynamic";

// Perf phase 3: reviews/Q&A are below-fold client islands.
const ProductReviews = dynamic(() => import("@/components/reviews/product-reviews"));
const ProductQa = dynamic(() => import("@/components/reviews/product-qa"));
import {
  breadcrumbJsonLd,
  buildMetadata,
  categoryCanonicalPath,
  categoryLabel,
  faqJsonLd,
  productCanonicalPath,
  productJsonLd,
  productMetaDescription,
} from "@/lib/seo";
import {
  getAnsweredQuestionsServer,
  getProductRatingFitSummaryServer,
  getProductReviewsServer,
} from "@/lib/reviews-server";
import {
  getCategorySizesServer,
  getFreeShippingThresholdServer,
  getProductCoreServer,
  getProductDisplayExtrasServer,
  getRelatedProductsServer,
  getShippingEstimatesServer,
} from "@/lib/server-data";
import {
  getBostaEnabledServer,
  getExchangeDaysServer,
  getShippingCoverageServer,
} from "@/lib/store-settings-server";
import type { Product } from "@/types";
import { toCardProduct } from "@/lib/card-product";
import { isAdultCategoryProduct } from "@/lib/kids-theme";

// SEO + speed phase: the product page is server-rendered from
// Prisma directly instead of mounting an empty client shell that
// fetched our own API three times. force-dynamic keeps price and
// stock honest: an admin edit shows on the next request, the core
// product row is never cached across requests, and checkout
// recomputes every total from the DB — display prices are never
// trusted for money (AGENTS.md rule 3).
export const revalidate = 60;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ productId: string }>;
}): Promise<Metadata> {
  const { productId } = await params;
  // Fast-nav phase: metadata reads the CORE row only (one query,
  // shared with the page via React cache) — it used to trigger the
  // full display-extras chain (complete-look pool, fit, ratings).
  const product = await getProductCoreServer(productId).catch(() => null);

  if (!product || isAdultCategoryProduct(product)) {
    return {
      title: "المنتج غير موجود",
      robots: { index: false, follow: false },
    };
  }

  return buildMetadata({
    // Smart-admin: admin-approved SEO copy wins when present.
    title: product.seoTitle?.trim() || product.title,
    description: product.seoDescription?.trim() || productMetaDescription(product),
    path: productCanonicalPath(product.id),
    image: product.imageURLs?.[0] ?? null,
  });
}

/**
 * Fast-nav phase: below-the-fold sections (related rail, reviews,
 * Q&A + FAQ JSON-LD) stream in behind Suspense so they never block
 * the gallery/price/CTA first paint. They are still server-rendered
 * into the streamed HTML — crawlers receive the full content,
 * including the FAQ structured data, in the same response.
 */
async function ProductBelowFold({ product }: { product: Product }) {
  const [related, productReviews, answeredQuestions] = await Promise.all([
    getRelatedProductsServer(product),
    // Reviews + Q&A phase: approved reviews / answered questions only.
    // Degrade to honest empty states if the tables aren't pushed yet.
    getProductReviewsServer(product.id).catch(() => ({
      summary: null,
      fitLabel: null,
      fitCounts: null,
      reviews: [],
    })),
    getAnsweredQuestionsServer(product.id).catch(() => []),
  ]);
  const faq = faqJsonLd(answeredQuestions);

  // Creative-display phase: when the complete look fell back to
  // same-category suggestions it IS the «منتجات مشابهة» section, so
  // the related rail hides instead of duplicating heading and
  // products; with owner picks, related stays but never repeats a
  // picked product. (Logic moved verbatim from product-item.)
  const completeLook = product.completeLook;
  const completeLookIds = new Set(
    (completeLook?.products ?? []).map((p) => p.id)
  );
  const showRelated =
    related.length > 0 &&
    !(completeLook?.isFallback && completeLook.products.length > 0);
  const relatedToShow = related.filter((p) => !completeLookIds.has(p.id));

  return (
    <>
      {faq ? <JsonLd data={faq} /> : null}
      {showRelated && relatedToShow.length > 0 && (
        <div className="mt-7 space-y-4 lg:mt-16 lg:space-y-6">
          <h3 className="font-extrabold text-[22px] lg:text-3xl">
            منتجات مشابهة
            <span className="mt-1.5 block h-1.5 w-12 bg-brand lg:mt-2 lg:w-16" />
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-6">
            {relatedToShow.map((item: Product) => {
              return <ProductCard key={item.id} data={toCardProduct(item)} />;
            })}
          </div>
        </div>
      )}

      {/* Reviews + Q&A phase: verified reviews, then questions. */}
      <ProductReviews
        summary={productReviews.summary}
        fitLabel={productReviews.fitLabel}
        fitCounts={productReviews.fitCounts}
        reviews={productReviews.reviews}
      />
      <ProductQa productId={product.id} questions={answeredQuestions} />
    </>
  );
}

const BelowFoldFallback = () => (
  <div
    className="mt-7 space-y-4 lg:mt-16"
    role="status"
    aria-busy="true"
    aria-label="جارٍ تحميل المزيد عن المنتج"
  >
    <span className="sr-only">جارٍ تحميل المزيد عن المنتج…</span>
    <div aria-hidden className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-6">
      <Skeleton className="aspect-[3/4] rounded-none" />
      <Skeleton className="aspect-[3/4] rounded-none" />
      <Skeleton className="hidden aspect-[3/4] rounded-none md:block" />
      <Skeleton className="hidden aspect-[3/4] rounded-none md:block" />
    </div>
  </div>
);

const ProductPage = async ({
  params,
}: {
  params: Promise<{ productId: string }>;
}) => {
  const { productId } = await params;
  const core = await getProductCoreServer(productId);

  if (!core) notFound();
  // ZOMA-only: an adult-category product is gone from the storefront,
  // even by direct link, while its DB row remains for admin/history.
  if (isAdultCategoryProduct(core)) notFound();

  // Fast-nav phase: only what the first paint needs, all in ONE
  // parallel round — display extras (complete look / size guide /
  // fit), category sizes, shipping threshold + estimates, exchange
  // window, coverage, and the cheap rating/fit aggregate (Product
  // JSON-LD + fit card). Layout reads of threshold/exchange/coverage
  // are shared with this render via React cache, so they cost no
  // extra queries here. Related/reviews/Q&A stream below the fold.
  const [
    extras,
    categorySizes,
    freeShippingThreshold,
    shippingEstimates,
    exchangeDays,
    shippingCoverage,
    bostaEnabled,
    ratingFit,
  ] = await Promise.all([
    getProductDisplayExtrasServer(core),
    getCategorySizesServer(
      (core as { categoryId?: string }).categoryId ?? ""
    ),
    // Creative-display phase: honest delivery line on the product page
    // (real configured threshold; 0 = no free-shipping promise).
    getFreeShippingThresholdServer(),
    getShippingEstimatesServer(),
    getExchangeDaysServer(),
    getShippingCoverageServer(),
    // Bosta customer phase: trust line gate (admin toggle).
    getBostaEnabledServer(),
    getProductRatingFitSummaryServer(core.id).catch(() => ({
      summary: null,
      fitCounts: null,
    })),
  ]);
  const product: Product = { ...core, ...extras };

  return (
    <div>
      {/* SEO: Product + Breadcrumb structured data from real
          price/stock. aggregateRating appears ONLY with real
          approved reviews (cheap aggregate above); FAQPage streams
          with the below-fold section — both in the same HTML. */}
      <JsonLd data={productJsonLd(product, ratingFit.summary)} />
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "الرئيسية", path: "/" },
          { name: "المتجر", path: "/shop" },
          ...(product.category
            ? [
                {
                  name: categoryLabel(product.category),
                  path: categoryCanonicalPath(product.category),
                },
              ]
            : []),
          { name: product.title, path: productCanonicalPath(product.id) },
        ])}
      />
      <ProductItem
        product={product}
        categorySizes={categorySizes}
        freeShippingThreshold={freeShippingThreshold}
        shippingEstimates={shippingEstimates}
        fitCounts={ratingFit.fitCounts}
        exchangeDays={exchangeDays}
        shippingCoverageLabel={shippingCoverage.label}
        bostaEnabled={bostaEnabled}
        belowFold={
          <Suspense fallback={<BelowFoldFallback />}>
            <ProductBelowFold product={product} />
          </Suspense>
        }
      />
      <Footer />
    </div>
  );
};

export default ProductPage;
