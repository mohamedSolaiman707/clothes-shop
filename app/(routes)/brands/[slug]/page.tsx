import { notFound } from "next/navigation";
import Link from "next/link";
import ProductCard from "@/components/ui/product-card";
import SafeImage from "@/components/safe-image";
import { formatProductCount } from "@/lib/format";
import { resolveImageUrl } from "@/lib/images";
import {
  brandCanonicalPath,
  buildMetadata,
  withListingFilterRobots,
} from "@/lib/seo";
import { getBrandBySlugServer } from "@/lib/server-data";
import { getShopFilteredServer } from "@/lib/shop-filter-server";
import { getStoreThemeServer } from "@/lib/store-settings-server";
import FacetChips from "../../shop/_components/facet-chips";
import { getBrandsServer } from "@/lib/server-data";
import { filterableBrands } from "@/lib/brands";

// Brands phase: one page per brand (/brands/[slug]) listing only
// that brand's pieces, DB-paginated exactly like the shop (same
// getShopFilteredServer pipeline, brandId scope). The clean brand
// URL is indexable with its own canonical; filtered combinations
// (?age, ?gender, ?page=2…) follow the listing noindex rule.
export const revalidate = 60;

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export async function generateMetadata(props: PageProps) {
  const { slug } = await props.params;
  const searchParams = await props.searchParams;
  const brand = await getBrandBySlugServer(slug).catch(() => null);
  if (!brand) {
    return buildMetadata({
      title: "البراند غير موجود",
      description: "البراند ده مش موجود في ZOMA.",
      path: brandCanonicalPath(slug),
    });
  }
  return withListingFilterRobots(
    buildMetadata({
      title: `منتجات ${brand.name}`,
      description:
        brand.description?.trim() ||
        `تسوّقي منتجات ${brand.name} في ZOMA — الأسعار واضحة على كل قطعة، شحن داخل مصر ودفع عند الاستلام.`,
      path: brandCanonicalPath(brand.slug),
      image: brand.logoUrl ?? undefined,
    }),
    searchParams
  );
}

const BrandPage = async (props: PageProps) => {
  const { slug } = await props.params;
  const searchParams = await props.searchParams;
  const [brand, storeTheme, allBrands] = await Promise.all([
    getBrandBySlugServer(slug).catch(() => null),
    getStoreThemeServer(),
    getBrandsServer().catch(() => []),
  ]);
  if (!brand) notFound();

  const { params, result } = await getShopFilteredServer(
    searchParams,
    storeTheme,
    { brandId: brand.id }
  );
  const products = result.cards;
  const logo = resolveImageUrl(brand.logoUrl);
  const pageHref = (page: number) => {
    const p = new URLSearchParams(params);
    if (page > 1) p.set("page", String(page));
    else p.delete("page");
    const qs = p.toString();
    const base = brandCanonicalPath(brand.slug);
    return qs ? `${base}?${qs}` : base;
  };

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-5 sm:px-6 lg:px-10">
      {/* Brand header: logo (or name tile) + honest count. */}
      <div className="mb-4 flex items-center gap-3 md:mb-6">
        <div className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-[20px] border-2 border-[#f3d9e2] bg-[#FDF6EC] p-1.5 sm:h-20 sm:w-20">
          {logo ? (
            <SafeImage
              src={logo}
              alt={`لوجو ${brand.name}`}
              fill
              sizes="80px"
              className="object-contain p-1.5"
            />
          ) : (
            <span className="px-1 text-center text-sm font-black leading-tight text-brand-dark">
              {brand.name}
            </span>
          )}
        </div>
        <div className="min-w-0">
          <h1 className="text-[24px] font-extrabold leading-tight lg:text-[32px]">
            {brand.name}
            <span className="mt-2 block h-1.5 w-16 bg-brand" />
          </h1>
          <p className="mt-1 font-bold text-neutral-500">
            {formatProductCount(result.total)}
          </p>
        </div>
      </div>
      {brand.description?.trim() && (
        <p className="mb-4 max-w-2xl font-semibold leading-relaxed text-neutral-600">
          {brand.description.trim()}
        </p>
      )}

      {/* Age/gender/brand facets persist here like the shop; the
          brand row lets a mother hop between brands without going
          back. Hidden on mobile (shop controls own that surface) —
          brand hopping on mobile lives in the shop brand chips. */}
      <div className="hidden md:block">
        <FacetChips
          basePath={brandCanonicalPath(brand.slug)}
          searchParams={searchParams}
          resultCount={result.total}
          showGender
          brands={filterableBrands(
            allBrands.map((b) => ({ ...b, productCount: b.productCount ?? 0 }))
          )}
          activeBrandSlug={brand.slug}
          brandBasePath="/shop"
        />
      </div>

      {products.length === 0 ? (
        <div className="py-10 text-center sm:py-16">
          <p className="text-base font-bold text-neutral-600 sm:text-lg">
            لسه مفيش قطع من {brand.name} بالفلاتر دي — جرّبي تعديل الفلاتر
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link
              href={brandCanonicalPath(brand.slug)}
              className="flex min-h-11 items-center border-2 border-ink bg-ink px-3 py-1.5 font-extrabold text-paper shadow-hard"
            >
              كل منتجات {brand.name}
            </Link>
            <Link
              href="/shop"
              className="flex min-h-11 items-center border-2 border-ink bg-white px-3 py-1.5 font-extrabold shadow-hard transition hover:bg-paper"
            >
              كل المنتجات
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:gap-6 md:grid-cols-3 lg:grid-cols-4">
          {products.map((product: any) => (
            <ProductCard key={product.id} data={product} />
          ))}
        </div>
      )}
      {result.pages > 1 && (
        <nav
          className="mt-6 flex items-center justify-center gap-3 sm:mt-8"
          aria-label="صفحات منتجات البراند"
        >
          {result.page > 1 && (
            <Link
              className="inline-flex min-h-11 items-center rounded-full bg-white px-5 py-2.5 font-extrabold shadow"
              href={pageHref(result.page - 1)}
            >
              السابق
            </Link>
          )}
          <span className="font-bold text-neutral-500">
            {result.page} / {result.pages}
          </span>
          {result.page < result.pages && (
            <Link
              className="inline-flex min-h-11 items-center rounded-full bg-white px-5 py-2.5 font-extrabold shadow"
              href={pageHref(result.page + 1)}
            >
              التالي
            </Link>
          )}
        </nav>
      )}
    </div>
  );
};

export default BrandPage;
