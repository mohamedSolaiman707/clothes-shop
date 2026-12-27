import {
  getCatalogFacetsServer,
  getCategoriesServer,
  getFilterableBrandsServer,
} from "@/lib/server-data";
import SidebarItems from "./sidebar-items";
import PriceInput from "./price-input";
import SizeFilter from "./size-filter";
import MobileShopControls from "./mobile-shop-controls";
import { compareSizeNames } from "@/lib/sizes";
import { getStoreThemeServer } from "@/lib/store-settings-server";
import {
  isKidsLikeTheme,
  visibleCategoriesForTheme,
} from "@/lib/kids-theme";

// ZOMA scale: sidebar facets (buyable sizes, price bounds per
// category) are aggregated in MongoDB and cached 1h — the sidebar
// never downloads the catalog, however many products it holds.
const SidebarProducts = async () => {
  const [category, facets, storeTheme, brands] = await Promise.all([
    getCategoriesServer(),
    getCatalogFacetsServer().catch(() => ({
      sizes: [] as string[],
      priceBounds: null,
      priceBoundsByCategory: {},
    })),
    getStoreThemeServer(),
    getFilterableBrandsServer().catch(() => []),
  ]);

  const visibleCategories = visibleCategoriesForTheme(category, storeTheme);
  const sizes = [...facets.sizes].sort(compareSizeNames);

  return (
    <>
      {/* Mobile concept 1: products first, filters in a bottom sheet. */}
      <div className="w-full px-4 md:hidden">
        <MobileShopControls
          categories={(visibleCategories ?? []).map((c: any) => ({
            id: c.id,
            category: c.category,
          }))}
          sizes={sizes}
          priceBounds={facets.priceBounds}
          priceBoundsByCategory={facets.priceBoundsByCategory}
          kidsMode={isKidsLikeTheme(storeTheme)}
          brands={brands}
        />
      </div>
      {/* Desktop sidebar: unchanged behavior, softer ZOMA surface. */}
      <div className="hidden w-1/5 shrink-0 flex-col gap-y-2 rounded-[24px] border-2 border-[#f3d9e2] bg-white p-5 shadow-hard md:flex h-fit lg:sticky lg:top-24">
      <p className="font-extrabold text-xl mt-1">
        التصنيفات
        <span className="mt-1.5 block h-1 w-10 bg-brand" />
      </p>
      <SidebarItems category={visibleCategories} />
      <SizeFilter sizes={sizes} kidsMode={isKidsLikeTheme(storeTheme)} />
      <PriceInput priceBounds={facets.priceBounds} priceBoundsByCategory={facets.priceBoundsByCategory} />
      </div>
    </>
  );
};

export default SidebarProducts;
