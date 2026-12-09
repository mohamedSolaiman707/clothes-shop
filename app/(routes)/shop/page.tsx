import ProductCard from "@/components/ui/product-card";
import { getAllProducts } from "@/lib/apiCalls";
import filteredData from "@/app/utils/filteredData";
import { Product } from "@/types";
import { siteConfig } from "@/config/site";

export const metadata = {
  title: `المتجر | ${siteConfig.name}`,
  description: `تسوّق أحدث الملابس من متجرنا`,
};

const ShopPage = async ({
  searchParams,
}: {
  searchParams: {
    [key: string]: string | string[] | undefined;
  };
}) => {
  const data = await getAllProducts();
  let searchMsg;

  let filtered: Product[] | undefined;

  if (searchParams.sort || searchParams.price) {
    filtered = filteredData(searchParams, data);
  }

  if (searchParams.q) {
    filtered = filteredData(searchParams, data);
  }

  if (searchParams.q && filtered && filtered.length <= 0) {
    return (
      <p className="font-bold text-lg">
        لا توجد منتجات مطابقة لـ{" "}
        <span className="font-bold">{`"${searchParams.q}"`}</span>
      </p>
    );
  }

  if (searchParams.q && filtered && filtered.length > 0) {
    searchMsg = (
      <p className="font-bold text-lg mb-3">
        عرض {filtered.length} نتيجة عن{" "}
        <span className="font-bold">{`"${searchParams.q}"`}</span>
      </p>
    );
  }

  return (
    <>
      {searchMsg ? searchMsg : ""}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-3 gap-6">
        {(filtered || data)?.map((product: any) => (
          <ProductCard key={product.id} data={product} />
        ))}
      </div>
    </>
  );
};

export default ShopPage;
