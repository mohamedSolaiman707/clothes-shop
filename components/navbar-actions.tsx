"use client";

import { useRouter } from "next/navigation";

import ShoppingCartIcon from "@mui/icons-material/ShoppingCart";
import { Heart } from "lucide-react";
import useCart from "@/hooks/use-cart";
import useFavorites from "@/hooks/use-favorites";
import { useEffect, useState } from "react";
import Badge from "@mui/material/Badge";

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
        <Badge
          badgeContent={favoritesCount}
          color="info"
          max={9}
          sx={{
            "& .MuiBadge-anchorOriginTopRight": {
              background: "#FF4D00",
            },
          }}
        >
          <Heart style={{ fontSize: "25px" }} strokeWidth={2.2} />
        </Badge>
      </button>
      <button
        onClick={() => router.push("/cart")}
        aria-label="السلة"
        className="flex h-11 w-11 items-center justify-center"
      >
        <Badge
          badgeContent={shopCount}
          color="info"
          max={9}
          sx={{
            "& .MuiBadge-anchorOriginTopRight": {
              background: "#171717",
            },
          }}
        >
          <ShoppingCartIcon style={{ fontSize: "25px" }} />
        </Badge>
      </button>
    </div>
  );
};

export default NavbarActions;
