"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { usePathname } from "next/navigation";
import { ChangeEvent } from "react";

const SidebarItems = ({ category }: any) => {
  const pathName = usePathname();
  const router = useRouter();

  const handleSelectChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const selectedCategory = event.target.value;
    router.push(`${selectedCategory}`);
  };

  return (
    <>
      <select
        onChange={handleSelectChange}
        className="w-full p-2 border-2 border-ink mt-2 text-sm font-bold sm:hidden"
        value={pathName}
      >
        <option value="/shop">الكل</option>
        {category?.map((category: any) => (
          <option key={category.id} value={`/shop/${category.category}`}>
            {category.category[0].toUpperCase() + category.category.slice(1)}
          </option>
        ))}
      </select>
      <div className="hidden sm:flex sm:flex-col sm:gap-1">
        <Link href="/shop">
          <p
            className={`w-full px-2 py-1.5 font-bold border-s-4 transition hover:text-brand ${
              pathName === "/shop"
                ? "border-brand bg-paper font-black"
                : "border-transparent"
            }`}
          >
            الكل
          </p>
        </Link>
        {category?.map((category: any) => (
          <Link key={category.id} href={`/shop/${category.category}`}>
            <p
              className={`w-full px-2 py-1.5 font-bold border-s-4 transition hover:text-brand ${
                pathName === "/shop/" + category.category
                  ? "border-brand bg-paper font-black"
                  : "border-transparent"
              }`}
            >
              {category.category[0].toUpperCase() + category.category.slice(1)}
            </p>
          </Link>
        ))}
      </div>
    </>
  );
};

export default SidebarItems;
