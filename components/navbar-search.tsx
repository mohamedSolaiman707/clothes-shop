"use client";
import { SearchIcon } from "lucide-react";
import { Input } from "./ui/input";
import { Suspense, useEffect, useRef, useState } from "react";
import Skeleton from "./ui/skeleton";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { searchSuggestions } from "@/lib/smart-search";
import { useThemeCopy } from "@/components/store-theme-context";

// Suspense-fix phase (Next 15): useSearchParams() must sit inside a
// <Suspense> boundary or the production build fails while prerendering
// any page that renders this component (dev mode hides it). The default
// export below is the boundary; the inner component is unchanged.
const NavbarSearchInner = () => {
  const copy = useThemeCopy();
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

  // Review-fixes-2: one submit path. Enter/click/suggestion all push
  // /shop?q=… (no trailing-slash replace that reverted the typed
  // query on the shop page), preserving other active filters.
  const goSearch = (value: string) => {
    setShowSuggestions(false);
    const current = new URLSearchParams(Array.from(searchParams.entries()));
    if (value.trim().length >= 1) current.set("q", value.trim());
    else current.delete("q");
    const query = current.toString();
    router.push(query ? `/shop?${query}` : "/shop");
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    goSearch(search);
  };

  useEffect(() => {
    if (pathname !== "/shop") setSearch("");
  }, [pathname]);

  // Sync from URL only when not actively typing a different query:
  // the old unconditional sync reverted typed text to the stale q.
  const typingRef = useRef(false);
  useEffect(() => {
    if (!typingRef.current) setSearch(searchStr ?? "");
  }, [searchStr]);

  return (
    <form onSubmit={handleSubmit} className="flex mx-auto relative" role="search">
      <Input
        size={35}
        className="pl-12 outline-none rounded-xl max-md:text-white bg-transparent"
        placeholder={copy.searchPlaceholder}
        onChange={(e) => {
          typingRef.current = true;
          setSearch(e.target.value);
          setShowSuggestions(true);
        }}
        onFocus={() => {
          setShowSuggestions(true);
          loadCatalog();
        }}
        onBlur={() => setTimeout(() => { setShowSuggestions(false); typingRef.current = false; }, 150)}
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
      <button
        type="submit"
        aria-label="بحث"
        className="absolute left-0 ml-4 top-1/2 -translate-y-1/2"
      >
        <SearchIcon size={20} />
      </button>
    </form>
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
