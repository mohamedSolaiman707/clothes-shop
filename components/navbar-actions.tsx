"use client";

import { useRouter } from "next/navigation";

import { Heart, ShoppingCart } from "lucide-react";
import useCart from "@/hooks/use-cart";
import useFavorites from "@/hooks/use-favorites";
import { useEffect, useState } from "react";

// Perf phase 3: MUI Badge + icons pulled @mui/material + emotion
// (~30KB gzip) into every guest page for two header icons. This
// span badge + lucide icons render the same look (same colors,
// hidden at zero, "9+" cap) with no library weight.
const CountBadge = ({
  count,
  background,
  children,
}: {
  count?: number;
  background: string;
  children: React.ReactNode;
}) => (
  <span className="relative inline-flex">
    {children}
    {count ? (
      <span
        className="absolute -top-2 -right-2 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-black leading-none text-white"
        style={{ background }}
      >
        {count > 9 ? "9+" : count}
      </span>
    ) : null}
  </span>
);

const NavbarActions = () => {
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const router = useRouter();
  const cart = useCart();
  const favoritesCount = useFavorites((state) => state.ids.length);

  if (!isMounted) {
    // CLS: reserve the exact icon space before mount — returning
    // null shifted the whole header once cart/favorites hydrated.
    return <div className="flex items-center gap-x-1 sm:gap-x-4" aria-hidden>
      <span className="block h-11 w-11" />
      <span className="block h-11 w-11" />
    </div>;
  }

  const filteredShop = cart?.items?.map((item) => item.quantity);

  const shopCount = filteredShop?.reduce((a, b) => {
    return a + b;
  }, 0);

  return (
    <div className="flex items-center gap-x-1 sm:gap-x-4">
      {/* Wishlist phase: favorites heart + count beside the cart.
          Icon-only so the mobile header stays uncrowded next to the
          logo, cart and the compact «دخول» button. */}
      <button
        onClick={() => router.push("/favorites")}
        aria-label="المفضلة"
        className="flex h-11 w-11 items-center justify-center"
      >
        <CountBadge count={favoritesCount} background="#EC4899"><Heart style={{ fontSize: "25px" }} strokeWidth={2.2} /></CountBadge>
      </button>
      <button
        onClick={() => router.push("/cart")}
        aria-label="السلة"
        className="flex h-11 w-11 items-center justify-center"
      >
        <CountBadge count={shopCount} background="#35B26F"><ShoppingCart style={{ fontSize: "25px" }} className="h-[25px] w-[25px]" strokeWidth={2.2} /></CountBadge>
      </button>
    </div>
  );
};

export default NavbarActions;
