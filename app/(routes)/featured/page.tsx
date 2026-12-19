import Container from "@/components/ui/container";
import { getFeaturedProductsServer } from "@/lib/server-data";
import filteredData from "@/app/utils/filteredData";
import { formatProductCount } from "@/lib/format";
import { Product } from "@/types";
import ProductCard from "@/components/ui/product-card";
import Link from "next/link";
import { buildMetadata } from "@/lib/seo";
import { isKidsLikeTheme, themeCopy } from "@/lib/kids-theme";
import { getStoreThemeServer } from "@/lib/store-settings-server";
import FacetChips from "../shop/_components/facet-chips";
import { toCardProducts, SHOP_PAGE_LIMIT } from "@/lib/card-product";

// SEO + speed phase: direct Prisma read, always fresh.
export const revalidate = 60;

export const metadata = buildMetadata({
  title: "المميزة",
  description:
    "منتجات مميزة مختارة من ZOMA — كل احتياجاتك انتي والبيبي في مكان واحد، والأسعار واضحة على كل قطعة.",
  path: "/featured",
});

const FeaturedPage = async (props: {
  searchParams: Promise<{
    [key: string]: string | string[] | undefined;
  }>;
}) => {
  const searchParams = await props.searchParams;
  const [data, storeTheme] = await Promise.all([
    getFeaturedProductsServer(),
    getStoreThemeServer(),
  ]);

  // Always through filteredData: even with no params it partitions
  // sold-out products last in the default order.
  const products = filteredData(searchParams, data ?? [], {
    theme: storeTheme,
  });

  return (
    <Container>
      <div className="flex flex-col gap-y-8 mt-2">
        {/* Quick-fixes phase: page heading + live result count. */}
        <div className="flex flex-wrap items-end gap-x-4 gap-y-1">
          <h1 className="text-[24px] font-extrabold lg:text-[32px]">
            المميزة
            <span className="mt-2 block h-1.5 w-16 bg-brand" />
          </h1>
          <p className="pb-1 font-bold text-neutral-500">
            {formatProductCount(products.length)}
          </p>
        </div>

        {isKidsLikeTheme(storeTheme) && (
          <FacetChips
            basePath="/featured"
            searchParams={searchParams}
            resultCount={products.length}
            showGender
          />
        )}

        {products.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-lg font-bold text-neutral-600">
              {themeCopy(storeTheme).emptyFilters}
            </p>
            <Link
              href="/featured"
              className="mt-5 inline-flex min-h-11 items-center border-2 border-ink bg-ink px-4 py-1.5 font-extrabold text-paper shadow-hard"
            >
              مسح كل الفلاتر
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-6">
            {toCardProducts(products, SHOP_PAGE_LIMIT).map((product: Product) => (
              <ProductCard key={product.id} data={product} />
            ))}
          </div>
        )}
      </div>
    </Container>
  );
};

export default FeaturedPage;
