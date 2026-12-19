"use client";

// Bottom-nav phase (Mo approved): mobile-only fixed bottom navigation
// (الرئيسية | المتجر | المفضلة | السلة | حسابي) so the header slims
// down to logo + search + menu. Desktop (md+) is untouched — the
// header keeps its icons there.
//
// Hidden where it would fight the page's own job:
// - /product/*  → the sticky add-to-cart bar owns the bottom edge
// - /checkout*  → no distractions at payment
// - /admin*, /sign-in, /sign-up → outside this layout anyway, listed
//   here so the rule is explicit if the component ever moves.
//
// The component renders an in-flow spacer after the page content so
// the footer/last section is never covered by the fixed bar; the
// spacer only exists where the bar is visible.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useUser } from "@clerk/nextjs";
import { Heart, Home, Search, Shirt, ShoppingCart, User } from "lucide-react";
import useCart from "@/hooks/use-cart";
import useFavorites from "@/hooks/use-favorites";
import { useMobileSidebar } from "@/hooks/use-mobile-sidebar";
import { cn } from "@/lib/utils";

const HIDDEN_PREFIXES = ["/product/", "/checkout", "/admin", "/sign-in", "/sign-up"];

export function isBottomNavHidden(pathname: string): boolean {
  return HIDDEN_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix)
  );
}

type NavItem = {
  href: string;
  label: string;
  icon: typeof Home;
  badge?: number;
  active: boolean;
};

const BottomNav = () => {
  const pathname = usePathname() ?? "/";
  const { isSignedIn } = useUser();
  const cart = useCart();
  const favoritesCount = useFavorites((state) => state.ids.length);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  if (isBottomNavHidden(pathname)) {
    return null;
  }

  const cartCount = cart.items.reduce((sum, item) => sum + item.quantity, 0);

  const items: NavItem[] = [
    {
      href: "/",
      label: "الرئيسية",
      icon: Home,
      active: pathname === "/",
    },
    {
      href: "/shop",
      label: "المتجر",
      icon: Shirt,
      active: pathname.startsWith("/shop") || pathname.startsWith("/featured"),
    },
    {
      href: "/favorites",
      label: "المفضلة",
      icon: Heart,
      badge: isMounted ? favoritesCount : 0,
      active: pathname.startsWith("/favorites"),
    },
    {
      href: "/cart",
      label: "السلة",
      icon: ShoppingCart,
      badge: isMounted ? cartCount : 0,
      active: pathname.startsWith("/cart"),
    },
    {
      href: isSignedIn ? "/profile" : "/sign-in",
      label: "حسابي",
      icon: User,
      active:
        pathname.startsWith("/profile") ||
        pathname.startsWith("/my-orders") ||
        pathname.startsWith("/sign-in") ||
        pathname.startsWith("/sign-up"),
    },
  ];

  return (
    <>
      {/* In-flow spacer: exactly the bar height + safe area, so page
          content (footer included) is never covered. */}
      <div
        aria-hidden
        className="h-[calc(3.5rem+env(safe-area-inset-bottom))] md:hidden"
      />
      <nav
        aria-label="التنقل الرئيسي"
        className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-ink bg-paper pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_0_0_rgba(10,10,10,0.08)] md:hidden"
      >
        <ul className="grid grid-cols-5">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.label}>
                <Link
                  href={item.href}
                  aria-label={item.label}
                  aria-current={item.active ? "page" : undefined}
                  className={cn(
                    "relative flex min-h-14 flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-black transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand",
                    item.active ? "text-brand" : "text-ink/70"
                  )}
                >
                  <span className="relative">
                    <Icon
                      className="h-5 w-5"
                      strokeWidth={item.active ? 2.6 : 2.2}
                      aria-hidden
                    />
                    {item.badge ? (
                      <span className="absolute -top-2 -end-3 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1 text-[11px] font-black leading-none text-white">
                        {item.badge > 9 ? "9+" : item.badge}
                      </span>
                    ) : null}
                  </span>
                  {item.label}
                  {item.active ? (
                    <span
                      aria-hidden
                      className="absolute inset-x-6 top-0 h-1 bg-brand"
                    />
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
};

export default BottomNav;

/**
 * Mobile header search button: opens the drawer, where the search
 * field already lives (MobileDrawer renders NavbarSearch). Keeps the
 * slimmed mobile header at logo + search + menu without duplicating
 * the search input/state.
 */
export const MobileSearchButton = () => {
  const onOpen = useMobileSidebar((state) => state.onOpen);
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label="ابحث عن منتجات"
      className="flex h-11 w-11 items-center justify-center rounded-sm transition hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand md:hidden"
    >
      <Search className="h-5 w-5" strokeWidth={2.2} aria-hidden />
    </button>
  );
};
