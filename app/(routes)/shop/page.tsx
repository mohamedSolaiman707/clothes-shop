import ProductCard from "@/components/ui/product-card";
import filteredData from "@/app/utils/filteredData";
import { formatProductCount } from "@/lib/format";
import { buildMetadata } from "@/lib/seo";
import { getAllProductsServer } from "@/lib/server-data";
import { smartSearch, removeConceptFromQuery } from "@/lib/smart-search";
import { realCategorySuggestions } from "@/lib/hardening";
import Link from "next/link";
import {
  detectGenderSearchTerm,
  genderLabel,
  isKidsLikeTheme,
  themeCopy,
} from "@/lib/kids-theme";
import { getStoreThemeServer } from "@/lib/store-settings-server";
import FacetChips from "./_components/facet-chips";
import { toCardProducts, SHOP_PAGE_LIMIT } from "@/lib/card-product";

// SEO + speed phase: direct Prisma read, always fresh.
export const revalidate = 60;

export async function generateMetadata() {
  const theme = await getStoreThemeServer();
  if (isKidsLikeTheme(theme)) {
    return buildMetadata({
      title: "المتجر",
      description:
        theme === "zoma"
          ? "ZOMA — كل احتياجاتك انتي والبيبي في مكان واحد، من حديثي الولادة لحد 3 سنين، والأسعار واضحة على كل قطعة."
          : "تسوّقي ملابس أطفال وبيبي من حضن الأم — اختاري بالعمر والنوع، مقاس طفلك مرشح في كل قطعة، شحن داخل مصر ودفع عند الاستلام.",
      path: "/shop",
    });
  }
  return buildMetadata({
    title: "المتجر",
    description:
      "ZOMA — كل احتياجاتك انتي والبيبي في مكان واحد، من حديثي الولادة لحد 3 سنين، والأسعار واضحة على كل قطعة.",
    path: "/shop",
  });
}

const ShopPage = async (props: {
  searchParams: Promise<{
    [key: string]: string | string[] | undefined;
  }>;
}) => {
  const searchParams = await props.searchParams;
  const [data, storeTheme] = await Promise.all([
    getAllProductsServer(),
    getStoreThemeServer(),
  ]);
  const copy = themeCopy(storeTheme);
  const isKidsTheme = isKidsLikeTheme(storeTheme);

  // Always through filteredData: even with no params it partitions
  // sold-out products last in the default order.
  const products = filteredData(searchParams, data ?? [], {
    theme: storeTheme,
  });

  // Smart package 2: show what the dialect search understood, as
  // removable chips, plus the spelling correction when one applied.
  const query = typeof searchParams.q === "string" ? searchParams.q : "";
  const detectedGender =
    isKidsTheme && query ? detectGenderSearchTerm(query) : null;
  const smartQuery = detectedGender?.gender ? detectedGender.rest : query;
  const smart = smartQuery ? smartSearch(data, smartQuery) : null;
  const intentChips = smart?.intent.concepts ?? [];
  const removeChipHref = (concept: (typeof intentChips)[number]) => {
    const rest = removeConceptFromQuery(query, concept);
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(searchParams)) {
      if (key !== "q" && typeof value === "string") params.set(key, value);
    }
    if (rest) params.set("q", rest);
    const qs = params.toString();
    return qs ? `/shop?${qs}` : "/shop";
  };

  return (
    <>
      {/* Quick-fixes phase: page heading + live result count. */}
      <div className="mb-3 mt-4 flex flex-wrap items-end gap-x-4 gap-y-1 md:mb-5 md:mt-0">
        <h1 className="text-[24px] font-extrabold lg:text-[32px]">
          المتجر
          <span className="mt-2 block h-1.5 w-16 bg-brand" />
        </h1>
        <p className="pb-1 font-bold text-neutral-500">
          {searchParams.q
            ? `عرض ${formatProductCount(products.length)} عن "${searchParams.q}"`
            : formatProductCount(products.length)}
        </p>
      </div>

      {/* Kids-fixes: gender + age facet chips persist with search
          and every other filter (shared with category/featured). */}
      {/* Mobile gender/age live in MobileShopControls. */}
      <div className="hidden md:block">
        <FacetChips
          basePath="/shop"
          searchParams={searchParams}
          resultCount={products.length}
          showGender={isKidsTheme}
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
              className="border-2 border-ink bg-white px-2.5 py-1 text-sm font-extrabold shadow-hard transition hover:bg-paper"
              title="شيل الشرط ده"
            >
              {genderLabel(detectedGender.gender)} ✕
            </Link>
          )}
          {intentChips.map((concept) => (
            <Link
              key={concept.id}
              href={removeChipHref(concept)}
              className="border-2 border-ink bg-white px-2.5 py-1 text-sm font-extrabold shadow-hard transition hover:bg-paper"
              title="شيل الشرط ده"
            >
              {concept.label} ✕
            </Link>
          ))}
          {smart?.intent.correction && products.length > 0 && (
            <span className="text-sm font-bold text-brand-dark">
              قصدك: {smart.intent.correction.to}؟ دي نتايجها
            </span>
          )}
          {smart?.intent.correction && products.length === 0 && (
            <span className="text-sm font-bold text-brand-dark">
              قصدك: {smart.intent.correction.to}؟
            </span>
          )}
          {smart?.relaxed && products.length > 0 && (
            <span className="text-sm font-bold text-neutral-500">
              مفيش مطابقة كاملة، دي أقرب حاجة لطلبك
            </span>
          )}
        </div>
      )}

      {products.length === 0 ? (
        <div className="py-16 text-center">
          <p className="text-lg font-bold text-neutral-600">
            {query
              ? `لا توجد منتجات مطابقة لـ "${query}"${isKidsTheme ? " — جرّبي تعديل الفلاتر" : ""}`
              : copy.emptyFilters}
          </p>
          {/* Suggestions are ONLY real categories from the catalog —
              never garments the store may not sell. */}
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {realCategorySuggestions(data ?? []).map((categoryName) => (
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
          {toCardProducts(products, SHOP_PAGE_LIMIT).map((product: any) => (
            <ProductCard key={product.id} data={product} />
          ))}
        </div>
      )}
    </>
  );
};

export default ShopPage;
