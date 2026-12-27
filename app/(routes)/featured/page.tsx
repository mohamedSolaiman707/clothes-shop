import Container from "@/components/ui/container";
import { getShopFilteredServer } from "@/lib/shop-filter-server";
import { formatProductCount } from "@/lib/format";
import { Product } from "@/types";
import ProductCard from "@/components/ui/product-card";
import Link from "next/link";
import { buildMetadata, withListingFilterRobots } from "@/lib/seo";
import { isKidsLikeTheme, themeCopy } from "@/lib/kids-theme";
import { getStoreThemeServer } from "@/lib/store-settings-server";
import { getFilterableBrandsServer } from "@/lib/server-data";
import FacetChips from "../shop/_components/facet-chips";

// SEO + speed phase: direct Prisma read, always fresh.
export const revalidate = 60;

export async function generateMetadata(props: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const searchParams = await props.searchParams;
  return withListingFilterRobots(
    buildMetadata({
      title: "المميزة",
      description:
        "منتجات مميزة مختارة من ZOMA — كل احتياجاتك انتي والبيبي في مكان واحد، والأسعار واضحة على كل قطعة.",
      path: "/featured",
    }),
    searchParams
  );
}

const FeaturedPage = async (props: {
  searchParams: Promise<{
    [key: string]: string | string[] | undefined;
  }>;
}) => {
  const searchParams = await props.searchParams;
  const storeTheme = await getStoreThemeServer();
  // ZOMA scale: featured-only paginated DB query + facets.
  const [{ params: filterParams, result }, brands] = await Promise.all([
    getShopFilteredServer(searchParams, storeTheme, { featuredOnly: true }),
    getFilterableBrandsServer().catch(() => []),
  ]);
  const products = result.cards;
  const pageHref = (page: number) => {
    const p = new URLSearchParams(filterParams);
    if (page > 1) p.set("page", String(page));
    else p.delete("page");
    const qs = p.toString();
    return qs ? `/featured?${qs}` : "/featured";
  };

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
            {formatProductCount(result.total)}
          </p>
        </div>

        {isKidsLikeTheme(storeTheme) && (
          <FacetChips
            basePath="/featured"
            searchParams={searchParams}
            resultCount={result.total}
            showGender
            brands={brands}
          />
        )}

        {products.length === 0 ? (
          <div className="py-10 text-center sm:py-16">
            <p className="text-base font-bold text-neutral-600 sm:text-lg">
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
            {products.map((product: Product) => (
              <ProductCard key={product.id} data={product} />
            ))}
          </div>
        )}
      </div>
    </Container>
  );
};

export default FeaturedPage;
