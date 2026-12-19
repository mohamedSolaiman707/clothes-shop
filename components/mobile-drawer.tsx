"use client";

import { Suspense, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { UserButton, useUser } from "@clerk/nextjs";
import { ChevronLeft, Flame, Heart, PackageSearch, Star, X } from "lucide-react";

import { STORE_NAME } from "@/lib/brand";
import { getCategories } from "@/lib/apiCalls";
import { useMobileSidebar } from "@/hooks/use-mobile-sidebar";
import { Category } from "@/types";
import NavbarSearch from "./navbar-search";
import { useStoreTheme } from "./store-theme-context";
import { themeCopy, visibleCategoriesForTheme } from "@/lib/kids-theme";
import { ZomaWordmark } from "./zoma-brand";
import useFavorites from "@/hooks/use-favorites";
import {
  DISCOVERY_ROUTES,
  isDiscoveryRouteActive,
  isShopRouteActive,
} from "@/lib/discovery-nav";

// Phase (mobile drawer): rebuilt storefront drawer content. The old drawer
// was a near-empty black panel (search + 3 links); this fills it with the
// brand header, big main links, live shop categories, a Clerk-aware account
// section and a policy/trust footer pinned to the bottom. Rendered inside
// the shared MobileSidebar sheet (see components/navbar.tsx).

// Discovery-nav phase: «الأكثر مبيعًا» 🔥 and «الأعلى تقييمًا» ⭐ sit
// after «المميزة» and before «المفضلة» (Mo's approved order) — the
// two strongest buying paths before the categories. Icons mirror the
// favorites heart styling; active state follows the ?sort= param.
const discoveryIcons: Record<string, typeof Flame> = {
  "best-selling": Flame,
  "top-rated": Star,
};

const mainRoutes = [
  { label: "الرئيسية", href: "/", sort: undefined as string | undefined },
  { label: "المتجر", href: "/shop", sort: undefined as string | undefined },
  { label: "المميزة", href: "/featured", sort: undefined as string | undefined },
  ...DISCOVERY_ROUTES.map((route) => ({
    label: route.label,
    href: route.href,
    sort: route.sort as string | undefined,
  })),
];

const policyLinks = [
  { label: "سياسة الشحن", href: "/shipping" },
  { label: "الاسترجاع والاستبدال", href: "/returns" },
  { label: "سياسة الخصوصية", href: "/privacy" },
  { label: "الشروط والأحكام", href: "/terms" },
  { label: "تواصل معنا", href: "/contact" },
];

// Drawer-compact phase: section headings are quiet labels, not links —
// smaller, lighter and muted so main links keep the visual hierarchy.
const sectionTitle = (text: string) => (
  <p className="flex items-center gap-2 text-[13px] font-bold leading-none text-paper/55">
    <span className="inline-block h-3.5 w-[3px] bg-brand" aria-hidden />
    {text}
  </p>
);

// Category names are stored lowercase; the shop sidebar capitalises the
// first letter for display — mirror that here.
const categoryLabel = (name: string) =>
  name ? name[0].toUpperCase() + name.slice(1) : name;

const MobileDrawerInner = () => {
  const pathname = usePathname();
  const sortParam = useSearchParams().get("sort");
  const onClose = useMobileSidebar((state) => state.onClose);
  const { isLoaded, isSignedIn, user } = useUser();
  const favoritesCount = useFavorites((state) => state.ids.length);
  const storeTheme = useStoreTheme();

  const [categories, setCategories] = useState<Category[]>([]);

  // Same data path as the storefront (lib/apiCalls → GET /api/categories).
  // Any failure hides the section silently — the drawer never shows a
  // broken/empty categories block.
  useEffect(() => {
    let cancelled = false;
    getCategories()
      .then((data) => {
        if (!cancelled && Array.isArray(data)) setCategories(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Display-only check, same as NavItem (real authorization is server-side).
  const isAdmin = user && user.publicMetadata?.isAdmin === true;

  const isRouteActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="flex h-full flex-col bg-ink text-paper">
      {/* Brand header: logo mark + wordmark, own close button (the sheet's
          built-in close is hidden for the storefront via contentClassName). */}
      <div className="flex items-center justify-between border-b border-paper/15 px-4 py-2">
        {storeTheme === "zoma" ? (
          <span onClick={onClose}>
            <ZomaWordmark mascotClassName="h-9 w-9" lettersClassName="text-2xl" />
          </span>
        ) : (
        <Link href="/" onClick={onClose} className="flex items-center gap-2.5">
          {storeTheme !== "kids" && (
            <Image
              src="/logo.png"
              alt={STORE_NAME}
              width={30}
              height={30}
              sizes="30px"
              className="rounded-sm border-2 border-paper/25"
            />
          )}
          <span className="flex items-center gap-1.5 text-[22px] font-black leading-none tracking-tight">
            {themeCopy(storeTheme).storeName}
            <span className="mt-1 inline-block h-2.5 w-2.5 bg-brand" aria-hidden />
          </span>
        </Link>
        )}
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق القائمة"
          className="flex h-11 w-11 items-center justify-center border-2 border-paper/30 text-paper transition hover:border-brand hover:text-brand"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Scrollable middle */}
      <div className="flex flex-1 flex-col gap-2.5 overflow-y-auto px-4 py-2.5">
        <div className="[&_input]:h-9 [&_input]:text-sm">
          <NavbarSearch />
        </div>

        <nav className="flex flex-col">
          {mainRoutes.map((route) => {
            const active = route.sort
              ? isDiscoveryRouteActive(pathname, sortParam, {
                  label: route.label,
                  href: route.href,
                  sort: route.sort,
                })
              : route.href === "/shop"
                ? isShopRouteActive(pathname, sortParam)
                : isRouteActive(route.href);
            const Icon = route.sort ? discoveryIcons[route.sort] : null;
            return (
              <Link
                key={route.href}
                href={route.href}
                onClick={onClose}
                aria-current={active ? "page" : undefined}
                className="flex min-h-11 items-center border-b border-paper/10"
              >
                <span
                  className={`flex items-center gap-2 text-base font-bold leading-none text-paper transition hover:text-brand ${
                    active
                      ? "underline decoration-brand decoration-[3px] underline-offset-4"
                      : ""
                  }`}
                >
                  {Icon ? (
                    <Icon className="h-[18px] w-[18px] text-brand" strokeWidth={2.4} />
                  ) : null}
                  {route.label}
                </span>
              </Link>
            );
          })}
          {/* Wishlist phase: favorites with live count. */}
          <Link
            href="/favorites"
            onClick={onClose}
            className="flex min-h-11 items-center justify-between border-b border-paper/10"
          >
            <span
              className={`flex items-center gap-2 text-base font-bold leading-none text-paper transition hover:text-brand ${
                isRouteActive("/favorites")
                  ? "underline decoration-brand decoration-[3px] underline-offset-4"
                  : ""
              }`}
            >
              <Heart className="h-[18px] w-[18px] text-brand" strokeWidth={2.4} />
              المفضلة
            </span>
            {favoritesCount > 0 ? (
              <span className="flex h-6 min-w-6 items-center justify-center bg-brand px-1.5 text-xs font-black text-white">
                {favoritesCount}
              </span>
            ) : null}
          </Link>
          {/* Order-tracking phase: visible to guests and signed-in alike. */}
          <Link
            href="/track"
            onClick={onClose}
            className="flex min-h-11 items-center justify-between border-b border-paper/10"
          >
            <span
              className={`flex items-center gap-2 text-base font-bold leading-none text-paper transition hover:text-brand ${
                isRouteActive("/track")
                  ? "underline decoration-brand decoration-[3px] underline-offset-4"
                  : ""
              }`}
            >
              <PackageSearch className="h-[18px] w-[18px] text-brand" strokeWidth={2.4} />
              تتبع طلبك
            </span>
          </Link>
        </nav>

        {visibleCategoriesForTheme(categories, storeTheme).length > 0 ? (
          <section className="flex flex-col">
            {sectionTitle("تسوّق حسب القسم")}
            <div className="mt-1.5 grid grid-cols-2 gap-x-4">
              {visibleCategoriesForTheme(categories, storeTheme).map((cat) => (
                <Link
                  key={cat.id}
                  // Same filter pattern as the shop sidebar:
                  // /shop/<category name> (app/(routes)/shop/[category]).
                  href={`/shop/${cat.category}`}
                  onClick={onClose}
                  className="flex min-h-11 items-center justify-between gap-1 border-b border-paper/10 text-[15px] font-medium leading-none text-paper/85 transition hover:text-brand"
                >
                  <span>{categoryLabel(cat.category)}</span>
                  <ChevronLeft className="h-4 w-4 text-brand" />
                </Link>
              ))}
            </div>
          </section>
        ) : null}

        <section className="flex flex-col gap-1.5">
          {sectionTitle("الحساب")}
          {!isLoaded ? null : isSignedIn ? (
            // Checkout COD phase: «طلباتي» now exists, so the signed-in
            // state links to it next to the Clerk UserButton (account
            // management + sign-out live in its menu).
            <div className="flex flex-wrap items-center gap-x-4">
              <div className="flex min-h-11 items-center gap-2">
                <UserButton
                  appearance={{
                    elements: {
                      avatarBox: { height: 30, width: 30 },
                    },
                  }}
                />
                <span className="text-[15px] font-bold">حسابي</span>
              </div>
              <Link
                href="/my-orders"
                onClick={onClose}
                className="flex min-h-11 items-center gap-0.5 text-[15px] font-medium leading-none text-paper/85 transition hover:text-brand"
              >
                <span>طلباتي</span>
                <ChevronLeft className="h-4 w-4 text-brand" />
              </Link>
              {/* Saved-address phase: saved delivery details. */}
              <Link
                href="/profile"
                onClick={onClose}
                className="flex min-h-11 items-center gap-0.5 text-[15px] font-medium leading-none text-paper/85 transition hover:text-brand"
              >
                <span>بياناتي</span>
                <ChevronLeft className="h-4 w-4 text-brand" />
              </Link>
              {isAdmin ? (
                <Link
                  href="/admin"
                  onClick={onClose}
                  className="flex min-h-11 items-center gap-0.5 text-[15px] font-medium leading-none text-paper/85 transition hover:text-brand"
                >
                  <span>لوحة التحكم</span>
                  <ChevronLeft className="h-4 w-4 text-brand" />
                </Link>
              ) : null}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2 pt-0.5">
              <Link
                href="/sign-up"
                onClick={onClose}
                className="border-2 border-brand bg-brand flex min-h-11 items-center justify-center text-center text-sm font-extrabold text-white transition hover:opacity-90"
              >
                إنشاء حساب
              </Link>
              <Link
                href="/sign-in"
                onClick={onClose}
                className="border-2 border-paper/40 flex min-h-11 items-center justify-center text-center text-sm font-extrabold text-paper transition hover:border-brand hover:text-brand"
              >
                تسجيل الدخول
              </Link>
            </div>
          )}
        </section>
      </div>

      {/* Bottom block, pinned to the bottom of the panel */}
      <div className="mt-auto border-t border-paper/15 px-4 py-2">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-bold text-paper/85">
          <span>الدفع عند الاستلام</span>
          <span className="inline-block h-2 w-2 bg-brand" aria-hidden />
          <span>شحن داخل مصر</span>
        </p>
        <nav className="mt-1.5 flex flex-wrap gap-x-5 gap-y-0.5">
          {policyLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={onClose}
              className="flex min-h-7 items-center text-[13px] font-medium leading-none text-paper/65 transition hover:text-brand"
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
};

// useSearchParams needs a Suspense boundary (Next 15 prerender rule,
// same pattern as NavbarSearch/SortItems). The drawer only renders
// inside the mobile sheet, so the fallback is just its dark panel.
const MobileDrawer = () => (
  <Suspense fallback={<div className="h-full bg-ink" aria-hidden />}>
    <MobileDrawerInner />
  </Suspense>
);

export default MobileDrawer;
