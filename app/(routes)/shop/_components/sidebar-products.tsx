import {
  getAllProductsServer,
  getCategoriesServer,
} from "@/lib/server-data";
import SidebarItems from "./sidebar-items";
import PriceInput from "./price-input";
import SizeFilter from "./size-filter";
import { Product } from "@/types";

// Quick-fixes phase: sizes actually buyable somewhere in the catalog,
// in wearing order (letter sizes first, then numeric, then the rest).
const SIZE_ORDER = ["XS", "S", "M", "ML", "L", "XL", "XXL", "2XL", "XXXL", "3XL"];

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
  return Array.from(names).sort((a, b) => {
    const ai = SIZE_ORDER.indexOf(a.toUpperCase());
    const bi = SIZE_ORDER.indexOf(b.toUpperCase());
    if (ai !== -1 || bi !== -1) {
      return (ai === -1 ? SIZE_ORDER.length : ai) - (bi === -1 ? SIZE_ORDER.length : bi);
    }
    const an = Number(a);
    const bn = Number(b);
    if (!Number.isNaN(an) && !Number.isNaN(bn)) return an - bn;
    return a.localeCompare(b);
  });
};

const SidebarProducts = async () => {
  const [category, data] = await Promise.all([
    getCategoriesServer(),
    getAllProductsServer(),
  ]);

  return (
    <div className="w-1/5 max-sm:w-full p-5 flex flex-col gap-y-2 bg-white border-2 border-ink h-fit lg:sticky lg:top-24">
      <p className="font-black text-xl mt-1">
        التصنيفات
        <span className="mt-1.5 block h-1 w-10 bg-brand" />
      </p>
      <SidebarItems category={category} />
      <SizeFilter sizes={availableSizes(data)} />
      <PriceInput data={data} />
    </div>
  );
};

export default SidebarProducts;
