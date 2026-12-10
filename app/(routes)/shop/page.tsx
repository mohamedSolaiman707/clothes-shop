import ProductCard from "@/components/ui/product-card";
import { getAllProducts } from "@/lib/apiCalls";
import filteredData from "@/app/utils/filteredData";
import { formatProductCount } from "@/lib/format";
import { siteConfig } from "@/config/site";

export const metadata = {
  title: `المتجر | ${siteConfig.name}`,
  description: `تسوّق أحدث الملابس من متجرنا`,
};

const ShopPage = async (props: {
  searchParams: Promise<{
    [key: string]: string | string[] | undefined;
  }>;
}) => {
  const searchParams = await props.searchParams;
  const data = await getAllProducts();

  const hasFilters = Boolean(
    searchParams.sort || searchParams.price || searchParams.size || searchParams.q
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
