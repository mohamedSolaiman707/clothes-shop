import {
  getAllProductsServer,
  getCategoriesServer,
} from "@/lib/server-data";
import SidebarItems from "./sidebar-items";
import PriceInput from "./price-input";
import SizeFilter from "./size-filter";
import { Product } from "@/types";
import { compareSizeNames } from "@/lib/sizes";
import { getStoreThemeServer } from "@/lib/store-settings-server";
import {
  isAdultCategoryProduct,
  isKidsLikeTheme,
  visibleCategoriesForTheme,
} from "@/lib/kids-theme";

// Sizes actually buyable somewhere in the catalog, in logical
// wearing order (lib/sizes: letter, then numeric ascending).
const availableSizes = (products: Product[]): string[] => {
  const names = new Set<string>();
  for (const product of products ?? []) {
    if (product.variants && product.variants.length > 0) {
      for (const variant of product.variants) {
        if (variant.stock > 0 && variant.size?.name) {
          names.add(variant.size.name);
        }
      }
    } else {
      for (const ps of product.productSizes ?? []) {
        if (ps.name) names.add(ps.name);
      }
    }
  }
  return Array.from(names).sort(compareSizeNames);
};

const SidebarProducts = async () => {
  const [category, data, storeTheme] = await Promise.all([
    getCategoriesServer(),
    getAllProductsServer(),
    getStoreThemeServer(),
  ]);

  // ZOMA-only: adult products feed neither size nor price filters.
  const visibleData = (data ?? []).filter(
    (product) => !isAdultCategoryProduct(product)
  );

  return (
    <div className="w-1/5 max-sm:w-full p-5 flex flex-col gap-y-2 bg-white border-2 border-ink h-fit lg:sticky lg:top-24">
      <p className="font-extrabold text-xl mt-1">
        التصنيفات
        <span className="mt-1.5 block h-1 w-10 bg-brand" />
      </p>
      <SidebarItems category={visibleCategoriesForTheme(category, storeTheme)} />
      <SizeFilter sizes={availableSizes(visibleData)} kidsMode={isKidsLikeTheme(storeTheme)} />
      <PriceInput data={visibleData} />
    </div>
  );
};

export default SidebarProducts;
