"use client";
import { SearchIcon } from "lucide-react";
import { Input } from "./ui/input";
import { Suspense, useEffect, useState } from "react";
import Skeleton from "./ui/skeleton";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

// Suspense-fix phase (Next 15): useSearchParams() must sit inside a
// <Suspense> boundary or the production build fails while prerendering
// any page that renders this component (dev mode hides it). The default
// export below is the boundary; the inner component is unchanged.
const NavbarSearchInner = () => {
  const [search, setSearch] = useState<string>("");

  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const searchStr = searchParams.get("q");

  const handleSearchChange = async () => {
    const current = new URLSearchParams(Array.from(searchParams.entries()));

    if (search.length >= 1) {
      current.set("q", search);
    } else {
      current.delete("q");
      await router.replace("/shop");
    }

    const searchq = current.toString();
    const query = searchq ? `?${searchq}` : "";

    await router.replace(`/shop/${query}`);
  };

  const handleKeyDown = (e: any) => {
    if (e.key === "Enter") {
      handleSearchChange();
    }
  };

  useEffect(() => {
    if (pathname !== "/shop") setSearch("");
  }, [pathname]);

  useEffect(() => {
    if (searchStr) setSearch(searchStr);
  }, [searchStr, setSearch]);

  return (
    <div className="flex mx-auto relative">
      <Input
        size={35}
        className="pl-12 outline-none rounded-xl max-md:text-white bg-transparent"
        placeholder="ابحث عن منتجات..."
        onChange={(e) => setSearch(e.target.value)}
        onKeyDown={handleKeyDown}
        value={search}
      />
      <SearchIcon
        size={20}
        className="absolute left-0 ml-4 top-1/2 transform -translate-y-1/2"
        onClick={handleSearchChange}
      />
    </div>
  );
};

const NavbarSearch = () => (
  <Suspense
    fallback={
      <div className="flex mx-auto relative" aria-label="جاري تحميل البحث">
        <Skeleton className="h-10 w-full min-w-56 rounded-xl" />
      </div>
    }
  >
    <NavbarSearchInner />
  </Suspense>
);

export default NavbarSearch;
