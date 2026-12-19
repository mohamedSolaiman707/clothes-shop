import {
  getAllProductsServer,
  getCategoriesServer,
} from "@/lib/server-data";
import SidebarItems from "./sidebar-items";
import PriceInput from "./price-input";
import SizeFilter from "./size-filter";
import MobileShopControls from "./mobile-shop-controls";
import { priceFilterBounds } from "@/lib/format";
import { priceDisplay } from "@/lib/variants";
import { Product } from "@/types";
import { compareSizeNames } from "@/lib/sizes";
import { getStoreThemeServer } from "@/lib/store-settings-server";
import { toCardProducts } from "@/lib/card-product";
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

  const visibleCategories = visibleCategoriesForTheme(category, storeTheme);
  const boundsOf = (products: Product[]) =>
    priceFilterBounds(products.map((product) => priceDisplay(product).price));
  const priceBoundsByCategory: Record<
    string,
    { min: number; max: number } | null
  > = {};
  for (const c of visibleCategories ?? []) {
    priceBoundsByCategory[c.category] = boundsOf(
      visibleData.filter((product) => product.category === c.category)
    );
  }

  return (
    <>
      {/* Mobile concept 1: products first, filters in a bottom sheet. */}
      <div className="w-full px-4 md:hidden">
        <MobileShopControls
          categories={(visibleCategories ?? []).map((c: any) => ({
            id: c.id,
            category: c.category,
          }))}
          sizes={availableSizes(visibleData)}
          priceBounds={boundsOf(visibleData)}
          priceBoundsByCategory={priceBoundsByCategory}
          kidsMode={isKidsLikeTheme(storeTheme)}
        />
      </div>
      {/* Desktop sidebar: unchanged behavior, softer ZOMA surface. */}
      <div className="hidden w-1/5 shrink-0 flex-col gap-y-2 rounded-[24px] border-2 border-[#f3d9e2] bg-white p-5 shadow-hard md:flex h-fit lg:sticky lg:top-24">
      <p className="font-extrabold text-xl mt-1">
        التصنيفات
        <span className="mt-1.5 block h-1 w-10 bg-brand" />
      </p>
      <SidebarItems category={visibleCategories} />
      <SizeFilter sizes={availableSizes(visibleData)} kidsMode={isKidsLikeTheme(storeTheme)} />
      <PriceInput data={toCardProducts(visibleData)} />
      </div>
    </>
  );
};

export default SidebarProducts;
