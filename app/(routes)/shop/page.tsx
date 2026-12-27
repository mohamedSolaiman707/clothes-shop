import ProductCard from "@/components/ui/product-card";
import { formatProductCount } from "@/lib/format";
import { buildMetadata, withListingFilterRobots } from "@/lib/seo";
import { getShopFilteredServer } from "@/lib/shop-filter-server";
import { getFilterableBrandsServer } from "@/lib/server-data";
import { removeConceptFromQuery } from "@/lib/smart-search";
import Link from "next/link";
import {
genderLabel,
  isKidsLikeTheme,
  themeCopy,
} from "@/lib/kids-theme";
import { getStoreThemeServer } from "@/lib/store-settings-server";
import FacetChips from "./_components/facet-chips";

// SEO + speed phase: direct Prisma read, always fresh.
export const revalidate = 60;

export async function generateMetadata(props: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const searchParams = await props.searchParams;
  const theme = await getStoreThemeServer();
  if (isKidsLikeTheme(theme)) {
    return withListingFilterRobots(buildMetadata({
      title: "المتجر",
      description:
        theme === "zoma"
          ? "ZOMA — كل احتياجاتك انتي والبيبي في مكان واحد، من حديثي الولادة لحد 3 سنين، والأسعار واضحة على كل قطعة."
          : "تسوّقي ملابس أطفال وبيبي من حضن الأم — اختاري بالعمر والنوع، مقاس طفلك مرشح في كل قطعة، شحن داخل مصر ودفع عند الاستلام.",
      path: "/shop",
    }), searchParams);
  }
  return withListingFilterRobots(buildMetadata({
    title: "المتجر",
    description:
      "ZOMA — كل احتياجاتك انتي والبيبي في مكان واحد، من حديثي الولادة لحد 3 سنين، والأسعار واضحة على كل قطعة.",
    path: "/shop",
  }), searchParams);
}

const ShopPage = async (props: {
  searchParams: Promise<{
    [key: string]: string | string[] | undefined;
  }>;
}) => {
  const searchParams = await props.searchParams;
  const storeTheme = await getStoreThemeServer();
  const [{ params, result }, brands] = await Promise.all([
    getShopFilteredServer(searchParams, storeTheme),
    getFilterableBrandsServer().catch(() => []),
  ]);
  const copy = themeCopy(storeTheme);
  const isKidsTheme = isKidsLikeTheme(storeTheme);
  const products = result.cards;
  const query = params.q ?? "";
  const detectedGender = result.detectedGender ? { gender: result.detectedGender, rest: result.detectedRest } : null;
  const intentChips = result.concepts;
  const smart = { intent: { correction: result.correction }, relaxed: result.relaxed };
  const removeChipHref = (concept: (typeof intentChips)[number]) => {
    const rest = removeConceptFromQuery(query, concept as never);
    const p = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) if (key !== "q" && key !== "page") p.set(key, value);
    if (rest) p.set("q", rest);
    const qs = p.toString(); return qs ? `/shop?${qs}` : "/shop";
  };
  const pageHref = (page: number) => {
    const p = new URLSearchParams(params);
    if (page > 1) p.set("page", String(page)); else p.delete("page");
    const qs = p.toString(); return qs ? `/shop?${qs}` : "/shop";
  };

  return (
    <>
      {/* Quick-fixes phase: page heading + live result count. */}
      <div className="mb-2 mt-2.5 flex flex-wrap items-end gap-x-3 gap-y-0.5 md:mb-5 md:mt-0 md:gap-x-4">
        <h1 className="text-[20px] font-extrabold leading-tight md:text-[24px] lg:text-[32px]">
          المتجر
          <span className="mt-1 block h-1 w-12 bg-brand md:mt-2 md:h-1.5 md:w-16" />
        </h1>
        <p className="pb-0.5 text-sm font-bold text-neutral-500 md:pb-1 md:text-base">
          {searchParams.q
            ? `عرض ${formatProductCount(result.total)} عن "${searchParams.q}"`
            : formatProductCount(result.total)}
        </p>
      </div>

      {/* Kids-fixes: gender + age facet chips persist with search
          and every other filter (shared with category/featured). */}
      {/* Mobile gender/age live in MobileShopControls. */}
      <div className="hidden md:block">
        <FacetChips
          basePath="/shop"
          searchParams={searchParams}
          resultCount={result.total}
          showGender={isKidsTheme}
          brands={brands}
        />
      </div>

      {query && (intentChips.length > 0 || detectedGender?.gender) && (
        <div className="mb-5 flex flex-wrap items-center gap-2">
          <span className="text-sm font-extrabold text-neutral-500">فهمنا:</span>
          {detectedGender?.gender && (
            <Link
              href={(() => {
                const params = new URLSearchParams();
                for (const [key, value] of Object.entries(searchParams)) {
                  if (key !== "q" && typeof value === "string")
                    params.set(key, value);
                }
                if (detectedGender.rest) params.set("q", detectedGender.rest);
                const qs = params.toString();
                return qs ? `/shop?${qs}` : "/shop";
              })()}
              className="inline-flex min-h-11 items-center border-2 border-ink bg-white px-3 py-1 text-sm font-extrabold shadow-hard transition hover:bg-paper"
              title="شيل الشرط ده"
            >
              {genderLabel(detectedGender.gender)} ✕
            </Link>
          )}
          {intentChips.map((concept) => (
            <Link
              key={concept.id}
              href={removeChipHref(concept)}
              className="inline-flex min-h-11 items-center border-2 border-ink bg-white px-3 py-1 text-sm font-extrabold shadow-hard transition hover:bg-paper"
              title="شيل الشرط ده"
            >
              {concept.label} ✕
            </Link>
          ))}
          {smart.intent.correction && result.total > 0 && (
            <span className="text-sm font-bold text-brand-dark">
              قصدك: {smart.intent.correction.to}؟ دي نتايجها
            </span>
          )}
          {smart.intent.correction && result.total === 0 && (
            <span className="text-sm font-bold text-brand-dark">
              قصدك: {smart.intent.correction.to}؟
            </span>
          )}
          {smart.relaxed && result.total > 0 && (
            <span className="text-sm font-bold text-neutral-500">
              مفيش مطابقة كاملة، دي أقرب حاجة لطلبك
            </span>
          )}
        </div>
      )}

      {products.length === 0 ? (
        <div className="py-10 text-center sm:py-16">
          <p className="text-base font-bold text-neutral-600 sm:text-lg">
            {query
              ? `لا توجد منتجات مطابقة لـ "${query}"${isKidsTheme ? " — جرّبي تعديل الفلاتر" : ""}`
              : copy.emptyFilters}
          </p>
          {/* Suggestions are ONLY real categories from the catalog —
              never garments the store may not sell. */}
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {result.suggestions.map((categoryName) => (
              <Link
                key={categoryName}
                href={`/shop/${encodeURIComponent(categoryName)}`}
                className="flex min-h-11 items-center border-2 border-ink bg-white px-3 py-1.5 font-extrabold shadow-hard transition hover:bg-paper"
              >
                {categoryName}
              </Link>
            ))}
            <Link
              href="/shop"
              className="flex min-h-11 items-center border-2 border-ink bg-ink px-3 py-1.5 font-extrabold text-paper shadow-hard"
            >
              {query ? "مسح البحث وكل المنتجات" : "مسح كل الفلاتر"}
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-3 gap-3 sm:gap-6">
          {products.map((product: any) => (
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

export default ShopPage;
