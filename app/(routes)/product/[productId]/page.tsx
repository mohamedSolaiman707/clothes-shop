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
  productCanonicalPath,
  productJsonLd,
  productMetaDescription,
} from "@/lib/seo";
import {
  getCategorySizesServer,
  getFreeShippingThresholdServer,
  getProductServer,
  getRelatedProductsServer,
} from "@/lib/server-data";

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
    title: product.title,
    description: productMetaDescription(product),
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

  const [related, categorySizes, freeShippingThreshold] = await Promise.all([
    getRelatedProductsServer(product),
    getCategorySizesServer(
      (product as { categoryId?: string }).categoryId ?? ""
    ),
    // Creative-display phase: honest delivery line on the product page
    // (real configured threshold; 0 = no free-shipping promise).
    getFreeShippingThresholdServer(),
  ]);

  return (
    <div>
      {/* SEO: Product + Breadcrumb structured data from real
          price/stock — no fabricated ratings or reviews. */}
      <JsonLd data={productJsonLd(product)} />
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
      />
      <Footer />
    </div>
  );
};

export default ProductPage;
