import ProductCard from "@/components/ui/product-card";
import filteredData from "@/app/utils/filteredData";
import { formatProductCount } from "@/lib/format";
import { buildMetadata } from "@/lib/seo";
import { getAllProductsServer } from "@/lib/server-data";
import { smartSearch, normalizeArabic } from "@/lib/smart-search";
import Link from "next/link";

// SEO + speed phase: direct Prisma read, always fresh.
export const dynamic = "force-dynamic";

export const metadata = buildMetadata({
  title: "المتجر",
  description:
    "تسوّق أحدث ملابس الستريت وير من زيّ — هوديز وتيشيرتات وبنطلونات بمقاسات واضحة، شحن لكل المحافظات ودفع عند الاستلام.",
  path: "/shop",
});

const ShopPage = async (props: {
  searchParams: Promise<{
    [key: string]: string | string[] | undefined;
  }>;
}) => {
  const searchParams = await props.searchParams;
  const data = await getAllProductsServer();

  const hasFilters = Boolean(
    searchParams.sort ||
      searchParams.price ||
      searchParams.size ||
      searchParams.q ||
      searchParams.rating
  );
  const products = hasFilters ? filteredData(searchParams, data) : data ?? [];

  // Smart package 2: show what the dialect search understood, as
  // removable chips, plus the spelling correction when one applied.
  const query = typeof searchParams.q === "string" ? searchParams.q : "";
  const smart = query ? smartSearch(data, query) : null;
  const intentChips = smart?.intent.concepts ?? [];
  const removeChipHref = (concept: (typeof intentChips)[number]) => {
    const drop = new Set([normalizeArabic(concept.label), ...concept.queryTerms]);
    const rest = query
      .split(/\s+/)
      .filter((word) => !drop.has(normalizeArabic(word)))
      .join(" ")
      .trim();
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
      <div className="mb-5 flex flex-wrap items-end gap-x-4 gap-y-1">
        <h1 className="text-3xl font-black lg:text-4xl">
          المتجر
          <span className="mt-2 block h-1.5 w-16 bg-brand" />
        </h1>
        <p className="pb-1 font-bold text-neutral-500">
          {searchParams.q
            ? `عرض ${formatProductCount(products.length)} عن "${searchParams.q}"`
            : formatProductCount(products.length)}
        </p>
      </div>

      {query && intentChips.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center gap-2">
          <span className="text-sm font-black text-neutral-500">فهمنا:</span>
          {intentChips.map((concept) => (
            <Link
              key={concept.id}
              href={removeChipHref(concept)}
              className="border-2 border-ink bg-white px-2.5 py-1 text-sm font-black shadow-hard transition hover:bg-paper"
              title="شيل الشرط ده"
            >
              {concept.label} ✕
            </Link>
          ))}
          {smart?.intent.correction && (
            <span className="text-sm font-bold text-brand">
              قصدك: {smart.intent.correction.to}؟ عرضنا نتايجها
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
          <p className="text-lg font-bold text-neutral-500">
            {query
              ? `ملقيناش حاجة لـ "${query}" — جرّبي كلمة تانية أو شوفي دول`
              : "لا توجد منتجات مطابقة — جرّب تعديل الفلاتر"}
          </p>
          {query && (
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {["تيشيرت", "فستان", "بنطلون", "هودي", "عباية"].map((word) => (
                <Link
                  key={word}
                  href={`/shop?q=${encodeURIComponent(word)}`}
                  className="border-2 border-ink bg-white px-3 py-1.5 font-black shadow-hard transition hover:bg-paper"
                >
                  {word}
                </Link>
              ))}
              <Link
                href="/shop"
                className="border-2 border-ink bg-ink px-3 py-1.5 font-black text-paper shadow-hard"
              >
                كل المنتجات
              </Link>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-3 gap-3 sm:gap-6">
          {products.map((product: any) => (
            <ProductCard key={product.id} data={product} />
          ))}
        </div>
      )}
    </>
  );
};

export default ShopPage;
