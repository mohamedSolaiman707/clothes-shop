import ProductCard from "@/components/ui/product-card";
import filteredData from "@/app/utils/filteredData";
import { formatProductCount } from "@/lib/format";
import { buildMetadata } from "@/lib/seo";
import { getAllProductsServer } from "@/lib/server-data";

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

      {products.length === 0 ? (
        <p className="py-16 text-center text-lg font-bold text-neutral-500">
          لا توجد منتجات مطابقة — جرّب تعديل الفلاتر
        </p>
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
