import Container from "@/components/ui/container";
import { getFeaturedProductsServer } from "@/lib/server-data";
import filteredData from "@/app/utils/filteredData";
import { formatProductCount } from "@/lib/format";
import { Product } from "@/types";
import ProductCard from "@/components/ui/product-card";
import { buildMetadata } from "@/lib/seo";

// SEO + speed phase: direct Prisma read, always fresh.
export const dynamic = "force-dynamic";

export const metadata = buildMetadata({
  title: "المميزة",
  description:
    "منتجات مميزة مختارة من زيّ — قطع الستريت وير الأقوى في التشكيلة، شحن لكل المحافظات ودفع عند الاستلام.",
  path: "/featured",
});

const FeaturedPage = async (props: {
  searchParams: Promise<{
    [key: string]: string | string[] | undefined;
  }>;
}) => {
  const searchParams = await props.searchParams;
  const data = await getFeaturedProductsServer();

  const hasFilters = Boolean(
    searchParams.sort ||
      searchParams.price ||
      searchParams.size ||
      searchParams.q ||
      searchParams.rating
  );
  const products = hasFilters ? filteredData(searchParams, data) : data ?? [];

  return (
    <Container>
      <div className="flex flex-col gap-y-8 mt-2">
        {/* Quick-fixes phase: page heading + live result count. */}
        <div className="flex flex-wrap items-end gap-x-4 gap-y-1">
          <h1 className="text-3xl font-black lg:text-4xl">
            المميزة
            <span className="mt-2 block h-1.5 w-16 bg-brand" />
          </h1>
          <p className="pb-1 font-bold text-neutral-500">
            {formatProductCount(products.length)}
          </p>
        </div>

        {products.length === 0 ? (
          <p className="py-16 text-center text-lg font-bold text-neutral-500">
            لا توجد منتجات مطابقة — جرّب تعديل الفلاتر
          </p>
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
