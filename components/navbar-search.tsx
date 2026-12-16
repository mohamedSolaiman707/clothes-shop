"use client";
import { SearchIcon } from "lucide-react";
import { Input } from "./ui/input";
import { Suspense, useEffect, useRef, useState } from "react";
import Skeleton from "./ui/skeleton";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { searchSuggestions } from "@/lib/smart-search";

// Suspense-fix phase (Next 15): useSearchParams() must sit inside a
// <Suspense> boundary or the production build fails while prerendering
// any page that renders this component (dev mode hides it). The default
// export below is the boundary; the inner component is unchanged.
const NavbarSearchInner = () => {
  const [search, setSearch] = useState<string>("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [catalog, setCatalog] = useState<
    { id: string; title: string; category?: string | null }[]
  >([]);
  const catalogRequested = useRef(false);
  const loadCatalog = () => {
    if (catalogRequested.current) return;
    catalogRequested.current = true;
    fetch("/api/product?view=suggest")
      .then((res) => (res.ok ? res.json() : []))
      .then((items) => {
        if (Array.isArray(items)) setCatalog(items);
      })
      .catch(() => {});
  };

  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const searchStr = searchParams.get("q");

  const goSearch = async (value: string) => {
    setShowSuggestions(false);
    const current = new URLSearchParams(Array.from(searchParams.entries()));
    if (value.trim().length >= 1) current.set("q", value.trim());
    else current.delete("q");
    const query = current.toString();
    await router.replace(query ? `/shop/?${query}` : "/shop");
  };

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
        placeholder="ابحث بالعامية… تيشيرت اسود واسع"
        onChange={(e) => {
          setSearch(e.target.value);
          setShowSuggestions(true);
        }}
        onFocus={() => {
          setShowSuggestions(true);
          loadCatalog();
        }}
        onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
        onKeyDown={handleKeyDown}
        value={search}
      />
      {showSuggestions && searchSuggestions(search, catalog).length > 0 && (
        <div className="absolute top-full z-50 mt-1 w-full border-2 border-ink bg-white shadow-hard">
          {searchSuggestions(search, catalog).map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              className="block w-full px-3 py-2 text-start font-bold text-ink transition hover:bg-paper"
              onMouseDown={(e) => {
                e.preventDefault();
                setSearch(suggestion);
                goSearch(suggestion);
              }}
            >
              {suggestion}
            </button>
          ))}
        </div>
      )}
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
