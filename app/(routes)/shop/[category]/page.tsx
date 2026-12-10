import filteredData from "@/app/utils/filteredData";
import ProductCard from "@/components/ui/product-card";
import { siteConfig } from "@/config/site";
import { getCategoryProducts } from "@/lib/apiCalls";
import { formatProductCount } from "@/lib/format";
import { Product } from "@/types";
import { type Metadata } from "next";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ category: string }>;
}): Promise<Metadata> {
  const { category } = await params;
  const data = await getCategoryProducts(category);
  if (!data || data.length <= 0)
    return {
      title: siteConfig.name,
      description: siteConfig.description,
    };

  return {
    title: `${
      data[0]?.category[0]?.toUpperCase() + data[0]?.category.slice(1)
    } | ${siteConfig.name}`,
    description: data[0]?.description,
  };
}

const SearchPage = async (props: {
  params: Promise<{ category: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) => {
  const params = await props.params;
  const searchParams = await props.searchParams;
  const data = await getCategoryProducts(params.category);

  const hasFilters = Boolean(
    searchParams.sort || searchParams.price || searchParams.size || searchParams.q
  );
  const products = hasFilters ? filteredData(searchParams, data) : data ?? [];
  const categoryName = decodeURIComponent(params.category);

  return (
    <>
      {/* Quick-fixes phase: category heading + live result count. */}
      <div className="mb-5 flex flex-wrap items-end gap-x-4 gap-y-1">
        <h1 className="text-3xl font-black lg:text-4xl">
          {categoryName}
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
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-3 gap-3 sm:gap-6">
          {products.map((product: Product) => (
            <ProductCard key={product.id} data={product} />
          ))}
        </div>
      )}
    </>
  );
};

export default SearchPage;
