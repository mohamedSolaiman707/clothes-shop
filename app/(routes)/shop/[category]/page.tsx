import filteredData from "@/app/utils/filteredData";
import JsonLd from "@/components/json-ld";
import ProductCard from "@/components/ui/product-card";
import Link from "next/link";
import { formatProductCount } from "@/lib/format";
import {
  breadcrumbJsonLd,
  buildMetadata,
  categoryCanonicalPath,
  categoryLabel,
} from "@/lib/seo";
import {
  getCategoryByNameServer,
  getCategoryProductsServer,
} from "@/lib/server-data";
import { Product } from "@/types";
import {
  isAdultCategoryName,
  isKidsLikeTheme,
  themeCopy,
} from "@/lib/kids-theme";
import { redirect } from "next/navigation";
import { getStoreThemeServer } from "@/lib/store-settings-server";
import FacetChips from "../_components/facet-chips";
import { toCardProducts, SHOP_PAGE_LIMIT } from "@/lib/card-product";
import { type Metadata } from "next";

// SEO + speed phase: direct Prisma reads, always fresh so admin
// edits (price/stock/photo) show on the next request.
export const revalidate = 60;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ category: string }>;
}): Promise<Metadata> {
  const { category } = await params;
  const categoryName = decodeURIComponent(category);
  const [record, products] = await Promise.all([
    getCategoryByNameServer(categoryName).catch(() => null),
    getCategoryProductsServer(categoryName).catch(() => []),
  ]);
  const label = categoryLabel(record?.category ?? categoryName);
  return buildMetadata({
    title: label,
    description: `تسوّقي ${label} من ZOMA — كل احتياجاتك انتي والبيبي في مكان واحد، والأسعار واضحة على كل قطعة.`,
    path: categoryCanonicalPath(record?.category ?? categoryName),
    image: record?.imageURL ?? products[0]?.imageURLs?.[0] ?? null,
  });
}

const SearchPage = async (props: {
  params: Promise<{ category: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) => {
  const params = await props.params;
  const searchParams = await props.searchParams;
  // ZOMA-only: adult categories never render, even by direct URL.
  if (isAdultCategoryName(decodeURIComponent(params.category))) {
    redirect("/shop");
  }
  const [data, storeTheme] = await Promise.all([
    getCategoryProductsServer(params.category),
    getStoreThemeServer(),
  ]);

  // Always through filteredData: even with no params it partitions
  // sold-out products last in the default order.
  const products = filteredData(searchParams, data ?? [], {
    theme: storeTheme,
  });
  const categoryName = decodeURIComponent(params.category);

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "الرئيسية", path: "/" },
          { name: "المتجر", path: "/shop" },
          {
            name: categoryLabel(categoryName),
            path: categoryCanonicalPath(categoryName),
          },
        ])}
      />
      {/* Quick-fixes phase: category heading + live result count. */}
      <div className="mb-3 mt-4 flex flex-wrap items-end gap-x-4 gap-y-1 md:mb-5 md:mt-0">
        <h1 className="text-[24px] font-extrabold lg:text-[32px]">
          {categoryName}
          <span className="mt-2 block h-1.5 w-16 bg-brand" />
        </h1>
        <p className="pb-1 font-bold text-neutral-500">
          {formatProductCount(products.length)}
        </p>
      </div>

      {/* Kids-fixes: age/gender chips persist inside a category too
          (kids mode only — street category page is unchanged). */}
      {isKidsLikeTheme(storeTheme) && (
        <div className="hidden md:block">
        <FacetChips
          basePath={`/shop/${encodeURIComponent(decodeURIComponent(params.category))}`}
          searchParams={searchParams}
          resultCount={products.length}
          showGender
        />
        </div>
      )}

      {products.length === 0 ? (
        <div className="py-16 text-center">
          <p className="text-lg font-bold text-neutral-600">
            {themeCopy(storeTheme).emptyFilters}
          </p>
          <Link
            href={`/shop/${encodeURIComponent(categoryName)}`}
            className="mt-5 inline-flex min-h-11 items-center border-2 border-ink bg-ink px-4 py-1.5 font-extrabold text-paper shadow-hard"
          >
            مسح كل الفلاتر
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-3 gap-3 sm:gap-6">
          {toCardProducts(products, SHOP_PAGE_LIMIT).map((product: Product) => (
            <ProductCard key={product.id} data={product} />
          ))}
        </div>
      )}
    </>
  );
};

export default SearchPage;
