import JsonLd from "@/components/json-ld";
import ProductCard from "@/components/ui/product-card";
import Link from "next/link";
import { formatProductCount } from "@/lib/format";
import {
  breadcrumbJsonLd,
  buildMetadata,
  categoryCanonicalPath,
  categoryLabel,
  withListingFilterRobots,
} from "@/lib/seo";
import { getCategoryByNameServer, getFilterableBrandsServer } from "@/lib/server-data";
import { getShopFilteredServer } from "@/lib/shop-filter-server";
import { Product } from "@/types";
import {
  isAdultCategoryName,
  isKidsLikeTheme,
  themeCopy,
} from "@/lib/kids-theme";
import { redirect } from "next/navigation";
import { getStoreThemeServer } from "@/lib/store-settings-server";
import FacetChips from "../_components/facet-chips";
import { type Metadata } from "next";

// SEO + speed phase: direct Prisma reads, always fresh so admin
// edits (price/stock/photo) show on the next request.
export const revalidate = 60;

export async function generateMetadata(props: {
  params: Promise<{ category: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}): Promise<Metadata> {
  const { category } = await props.params;
  const searchParams = await props.searchParams;
  const categoryName = decodeURIComponent(category);
  const record = await getCategoryByNameServer(categoryName).catch(() => null);
  const label = categoryLabel(record?.category ?? categoryName);
  return withListingFilterRobots(
    buildMetadata({
      title: label,
      description: `تسوّقي ${label} من ZOMA — كل احتياجاتك انتي والبيبي في مكان واحد، والأسعار واضحة على كل قطعة.`,
      path: categoryCanonicalPath(record?.category ?? categoryName),
      image: record?.imageURL ?? null,
    }),
    searchParams
  );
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
  const storeTheme = await getStoreThemeServer();
  const categoryName = decodeURIComponent(params.category);
  // ZOMA scale: one paginated DB query for this category + facets.
  const [{ params: filterParams, result }, brands] = await Promise.all([
    getShopFilteredServer(searchParams, storeTheme, {
      category: categoryName,
    }),
    getFilterableBrandsServer().catch(() => []),
  ]);
  const products = result.cards;
  const pageHref = (page: number) => {
    const p = new URLSearchParams(filterParams);
    if (page > 1) p.set("page", String(page));
    else p.delete("page");
    const qs = p.toString();
    const base = `/shop/${encodeURIComponent(categoryName)}`;
    return qs ? `${base}?${qs}` : base;
  };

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
      <div className="mb-2 mt-2.5 flex flex-wrap items-end gap-x-3 gap-y-0.5 md:mb-5 md:mt-0 md:gap-x-4">
        <h1 className="text-[20px] font-extrabold leading-tight md:text-[24px] lg:text-[32px]">
          {categoryName}
          <span className="mt-1 block h-1 w-12 bg-brand md:mt-2 md:h-1.5 md:w-16" />
        </h1>
        <p className="pb-0.5 text-sm font-bold text-neutral-500 md:pb-1 md:text-base">
          {formatProductCount(result.total)}
        </p>
      </div>

      {/* Kids-fixes: age/gender chips persist inside a category too
          (kids mode only — street category page is unchanged). */}
      {isKidsLikeTheme(storeTheme) && (
        <div className="hidden md:block">
        <FacetChips
          basePath={`/shop/${encodeURIComponent(decodeURIComponent(params.category))}`}
          searchParams={searchParams}
          resultCount={result.total}
          showGender
          brands={brands}
        />
        </div>
      )}

      {products.length === 0 ? (
        <div className="py-10 text-center sm:py-16">
          <p className="text-base font-bold text-neutral-600 sm:text-lg">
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
          {products.map((product: Product) => (
            <ProductCard key={product.id} data={product} />
          ))}
        </div>
      )}
      {result.pages > 1 && (
        <nav className="mt-6 flex items-center justify-center gap-3 sm:mt-8" aria-label="صفحات المنتجات">
          {result.page > 1 && <Link className="inline-flex min-h-11 items-center rounded-full bg-white px-5 py-2.5 font-extrabold shadow" href={pageHref(result.page - 1)}>السابق</Link>}
          <span className="font-bold text-neutral-500">{result.page} / {result.pages}</span>
          {result.page < result.pages && <Link className="inline-flex min-h-11 items-center rounded-full bg-white px-5 py-2.5 font-extrabold shadow" href={pageHref(result.page + 1)}>التالي</Link>}
        </nav>
      )}
    </>
  );
};

export default SearchPage;
