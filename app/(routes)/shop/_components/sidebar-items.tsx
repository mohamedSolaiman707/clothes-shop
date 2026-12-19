"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChangeEvent, Suspense } from "react";

// Hardening (Group B): switching category preserves the shopper's
// sort/price/size/rating filters (URL state) instead of silently
// resetting them; the search query is dropped because it was scoped
// to the previous listing. Category names are compared decoded, so
// Arabic/spaced names highlight correctly and the mobile select
// always shows the current category.
const PRESERVED_PARAMS = ["sort", "price", "size", "rating", "age", "gender"];

const SidebarItemsInner = ({ category }: any) => {
  const pathName = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();

  const preserved = new URLSearchParams();
  for (const key of PRESERVED_PARAMS) {
    const value = searchParams.get(key);
    if (value) preserved.set(key, value);
  }
  const qs = preserved.toString();
  const hrefFor = (base: string) => (qs ? `${base}?${qs}` : base);

  const currentCategory =
    pathName.startsWith("/shop/") && pathName !== "/shop"
      ? decodeURIComponent(pathName.substring("/shop/".length))
      : null;

  const handleSelectChange = (event: ChangeEvent<HTMLSelectElement>) => {
    router.push(hrefFor(event.target.value));
  };

  const label = (name: string) =>
    name ? name[0].toUpperCase() + name.slice(1) : name;

  return (
    <>
      <select
        onChange={handleSelectChange}
        aria-label="اختر التصنيف"
        className="mt-2 min-h-11 w-full border-2 border-ink p-2 text-sm font-bold sm:hidden"
        value={currentCategory ? `/shop/${currentCategory}` : "/shop"}
      >
        <option value="/shop">الكل</option>
        {category?.map((category: any) => (
          <option key={category.id} value={`/shop/${category.category}`}>
            {label(category.category)}
          </option>
        ))}
      </select>
      <div className="hidden sm:flex sm:flex-col sm:gap-1">
        <Link href={hrefFor("/shop")} aria-current={!currentCategory ? "page" : undefined}>
          <p
            className={`w-full px-2 py-1.5 font-bold border-s-4 transition hover:text-brand-dark ${
              !currentCategory
                ? "border-brand bg-paper font-extrabold"
                : "border-transparent"
            }`}
          >
            الكل
          </p>
        </Link>
        {category?.map((category: any) => (
          <Link
            key={category.id}
            href={hrefFor(`/shop/${encodeURIComponent(category.category)}`)}
            aria-current={
              currentCategory === category.category ? "page" : undefined
            }
          >
            <p
              className={`w-full px-2 py-1.5 font-bold border-s-4 transition hover:text-brand-dark ${
                currentCategory === category.category
                  ? "border-brand bg-paper font-extrabold"
                  : "border-transparent"
              }`}
            >
              {label(category.category)}
            </p>
          </Link>
        ))}
      </div>
    </>
  );
};

const SidebarItems = ({ category }: any) => (
  <Suspense fallback={null}>
    <SidebarItemsInner category={category} />
  </Suspense>
);

export default SidebarItems;
