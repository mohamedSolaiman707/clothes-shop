"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

const SortItems = () => {
  const pathName = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();

  const [selectedSort, setSelectedSort] = useState<string>("Relevance");

  const handleSortChange = useCallback(
    async (value: string) => {
      const current = new URLSearchParams(Array.from(searchParams.entries()));

      if (!value || value === "Relevance") {
        current.delete("sort");
      } else {
        current.set("sort", value);
      }
      const search = current.toString();
      const query = search ? `?${search}` : "";

      await router.replace(`${pathName}${query}`);

      setSelectedSort(value);
    },
    [searchParams, pathName, router]
  );

  useEffect(() => {
    handleSortChange(selectedSort);
  }, [selectedSort, handleSortChange]);

  return (
    <div className="flex items-center mb-6">
      <div className="flex-grow h-[3px] bg-ink ms-1 me-5"></div>
      <div className="flex items-center">
        <p className="font-black text-sm">ترتيب حسب</p>
        <select
          className="ms-2 border-2 border-ink bg-white p-1.5 text-sm font-bold"
          name="sorting"
          id=""
          value={selectedSort}
          onChange={(e) => handleSortChange(e.target.value)}
        >
          <option value="">الأكثر صلة</option>
          <option value="latest-arrivals">الأحدث</option>
          <option value="price-low-to-high">السعر: من الأقل للأعلى</option>
          <option value="price-high-to-low">السعر: من الأعلى للأقل</option>
        </select>
      </div>
    </div>
  );
};

export default SortItems;
