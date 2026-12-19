import ProductCard from "@/components/ui/product-card";
import filteredData from "@/app/utils/filteredData";
import { formatProductCount } from "@/lib/format";
import { buildMetadata } from "@/lib/seo";
import { getAllProductsServer } from "@/lib/server-data";
import { smartSearch, removeConceptFromQuery } from "@/lib/smart-search";
import { realCategorySuggestions } from "@/lib/hardening";
import Link from "next/link";
import { AGE_PRESETS, agePresetById } from "@/lib/kids-theme";

// SEO + speed phase: direct Prisma read, always fresh.
export const dynamic = "force-dynamic";

export const metadata = buildMetadata({
  title: "المتجر",
  description:
    "تسوّق أحدث ملابس الستريت وير من زيّ — هوديز وتيشيرتات وبنطلونات بمقاسات واضحة، شحن داخل مصر ودفع عند الاستلام.",
  path: "/shop",
});

const ShopPage = async (props: {
  searchParams: Promise<{
    [key: string]: string | string[] | undefined;
  }>;
}) => {
  const searchParams = await props.searchParams;
  const data = await getAllProductsServer();

  // Always through filteredData: even with no params it partitions
  // sold-out products last in the default order.
  const products = filteredData(searchParams, data ?? []);

  // Smart package 2: show what the dialect search understood, as
  // removable chips, plus the spelling correction when one applied.
  const query = typeof searchParams.q === "string" ? searchParams.q : "";
  const smart = query ? smartSearch(data, query) : null;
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
      <div className="mb-5 flex flex-wrap items-end gap-x-4 gap-y-1">
        <h1 className="text-[26px] font-extrabold lg:text-[32px]">
          المتجر
          <span className="mt-2 block h-1.5 w-16 bg-brand" />
        </h1>
        <p className="pb-1 font-bold text-neutral-500">
          {searchParams.q
            ? `عرض ${formatProductCount(products.length)} عن "${searchParams.q}"`
            : formatProductCount(products.length)}
        </p>
      </div>

      {/* Kids theme: age-first chips (?age=preset). Active chip
          clears back to all ages; other filters are preserved. */}
      <div className="mb-5 flex flex-wrap items-center gap-2" aria-label="التسوق حسب العمر">
        <span className="text-sm font-extrabold text-neutral-500">حسب العمر:</span>
        {AGE_PRESETS.map((preset) => {
          const active = searchParams.age === preset.id;
          const params = new URLSearchParams();
          for (const [key, value] of Object.entries(searchParams)) {
            if (key !== "age" && typeof value === "string") params.set(key, value);
          }
          if (!active) params.set("age", preset.id);
          const qs = params.toString();
          return (
            <Link
              key={preset.id}
              href={qs ? `/shop?${qs}` : "/shop"}
              aria-pressed={active}
              className={`flex min-h-11 items-center border-2 border-ink px-3 py-1.5 text-sm font-extrabold shadow-hard transition ${
                active ? "bg-brand text-white" : "bg-white hover:bg-paper"
              }`}
            >
              {preset.label}
              {active ? " ✕" : ""}
            </Link>
          );
        })}
        {agePresetById(searchParams.age) && products.length === 0 && (
          <span className="text-sm font-bold text-neutral-500">
            لسه مفيش قطع مسجلة للعمر ده
          </span>
        )}
      </div>

      {query && intentChips.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center gap-2">
          <span className="text-sm font-extrabold text-neutral-500">فهمنا:</span>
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
          {smart?.intent.correction && (
            <span className="text-sm font-bold text-brand-dark">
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
          <p className="text-lg font-bold text-neutral-600">
            {query
              ? `لا توجد منتجات مطابقة لـ "${query}"`
              : "لا توجد منتجات مطابقة — جرّب تعديل الفلاتر"}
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
          {products.map((product: any) => (
            <ProductCard key={product.id} data={product} />
          ))}
        </div>
      )}
    </>
  );
};

export default ShopPage;
