import { getAllProducts, getCategories } from "@/lib/apiCalls";
import SidebarItems from "./sidebar-items";
import PriceInput from "./price-input";

const SidebarProducts = async () => {
  const category = await getCategories();
  const data = await getAllProducts();

  return (
    <div className="w-1/5 max-sm:w-full p-5 flex flex-col gap-y-2 bg-white border-2 border-ink h-fit lg:sticky lg:top-24">
      <p className="font-black text-xl mt-1">
        التصنيفات
        <span className="mt-1.5 block h-1 w-10 bg-brand" />
      </p>
      <SidebarItems category={category} />
      <PriceInput data={data} />
    </div>
  );
};

export default SidebarProducts;
