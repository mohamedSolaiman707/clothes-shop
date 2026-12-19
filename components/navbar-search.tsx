"use client";
import { SearchIcon } from "lucide-react";
import { Input } from "./ui/input";
import { Suspense, useEffect, useRef, useState } from "react";
import Skeleton from "./ui/skeleton";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { LiveSearchDropdown, useLiveSearch } from "./live-search-suggestions";
import { LIVE_SEARCH_DEBOUNCE_MS } from "@/lib/live-search";
import { useThemeCopy } from "@/components/store-theme-context";

// Suspense-fix phase (Next 15): useSearchParams() must sit inside a
// <Suspense> boundary or the production build fails while prerendering
// any page that renders this component (dev mode hides it). The default
// export below is the boundary; the inner component is unchanged.
const NavbarSearchInner = () => {
  const copy = useThemeCopy();
  const [search, setSearch] = useState<string>("");
  const [showSuggestions, setShowSuggestions] = useState(false);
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

  const typingRef = useRef(false);
  const { items, loading } = useLiveSearch(search, showSuggestions);

  // On the shop page typing auto-filters (debounced replace, no
  // scroll jump); elsewhere suggestions + Enter do the work.
  useEffect(() => {
    if (pathname !== "/shop" || !typingRef.current) return;
    const timer = setTimeout(() => {
      const current = new URLSearchParams(Array.from(searchParams.entries()));
      const q = search.trim();
      if (q.length >= 2) current.set("q", q);
      else if (q.length === 0) current.delete("q");
      else return;
      const query = current.toString();
      router.replace(query ? `/shop?${query}` : "/shop", { scroll: false });
    }, LIVE_SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, pathname]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    goSearch(search);
  };

  useEffect(() => {
    if (pathname !== "/shop") setSearch("");
  }, [pathname]);

  // Sync from URL only when not actively typing a different query:
  // the old unconditional sync reverted typed text to the stale q.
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
        onFocus={() => setShowSuggestions(true)}
        onBlur={() => setTimeout(() => { setShowSuggestions(false); typingRef.current = false; }, 150)}
        value={search}
      />
      {showSuggestions && (
        <LiveSearchDropdown items={items} loading={loading} query={search} onPick={() => setShowSuggestions(false)} />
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
