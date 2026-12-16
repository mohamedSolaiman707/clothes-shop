import { type Metadata } from "next";
import { notFound } from "next/navigation";

import ProductItem from "./_components/product-item";
import Footer from "@/components/footer";
import JsonLd from "@/components/json-ld";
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
  getProductReviewsServer,
} from "@/lib/reviews-server";
import {
  getCategorySizesServer,
  getFreeShippingThresholdServer,
  getShippingEstimatesServer,
  getProductServer,
  getRelatedProductsServer,
} from "@/lib/server-data";
import {
  getExchangeDaysServer,
  getShippingCoverageServer,
} from "@/lib/store-settings-server";

// SEO + speed phase: the product page is server-rendered from
// Prisma directly (product + related + category sizes in one
// server pass) instead of mounting an empty client shell that
// fetched our own API three times. force-dynamic keeps price and
// stock honest: an admin edit shows on the next request.
export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ productId: string }>;
}): Promise<Metadata> {
  const { productId } = await params;
  const product = await getProductServer(productId).catch(() => null);

  if (!product) {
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

const ProductPage = async ({
  params,
}: {
  params: Promise<{ productId: string }>;
}) => {
  const { productId } = await params;
  const product = await getProductServer(productId);

  if (!product) notFound();

  const [
    related,
    categorySizes,
    freeShippingThreshold,
    shippingEstimates,
    productReviews,
    answeredQuestions,
    exchangeDays,
    shippingCoverage,
  ] = await Promise.all([
    getRelatedProductsServer(product),
    getCategorySizesServer(
      (product as { categoryId?: string }).categoryId ?? ""
    ),
    // Creative-display phase: honest delivery line on the product page
    // (real configured threshold; 0 = no free-shipping promise).
    getFreeShippingThresholdServer(),
    getShippingEstimatesServer(),
    // Reviews + Q&A phase: approved reviews / answered questions only.
    // Degrade to honest empty states if the tables aren't pushed yet.
    getProductReviewsServer(product.id).catch(() => ({
      summary: null,
      fitLabel: null,
      fitCounts: null,
      reviews: [],
    })),
    getAnsweredQuestionsServer(product.id).catch(() => []),
    getExchangeDaysServer(),
    getShippingCoverageServer(),
  ]);
  const faq = faqJsonLd(answeredQuestions);

  return (
    <div>
      {/* SEO: Product + Breadcrumb structured data from real
          price/stock. aggregateRating appears ONLY with real
          approved reviews; FAQPage ONLY from real answered Q&As. */}
      <JsonLd data={productJsonLd(product, productReviews.summary)} />
      {faq ? <JsonLd data={faq} /> : null}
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
        related={related}
        categorySizes={categorySizes}
        freeShippingThreshold={freeShippingThreshold}
        shippingEstimates={shippingEstimates}
        productReviews={productReviews}
        answeredQuestions={answeredQuestions}
        exchangeDays={exchangeDays}
        shippingCoverageLabel={shippingCoverage.label}
      />
      <Footer />
    </div>
  );
};

export default ProductPage;
