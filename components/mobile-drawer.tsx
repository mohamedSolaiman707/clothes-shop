"use client";

import { Suspense, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { UserButton, useUser } from "@clerk/nextjs";
import { ChevronLeft, Flame, Heart, Home, PackageSearch, Sparkles, Star, Store, X } from "lucide-react";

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

// ZOMA drawer theme: every main row gets a pastel icon chip (the old
// drawer was black streetwear with orange icons — Mo flagged it
// 2026-12-19). No black/orange anywhere in the drawer.
const routeIcons: Record<string, { Icon: typeof Flame; chip: string }> = {
  "/": { Icon: Home, chip: "bg-[#D9F2E3] text-[#178A50]" },
  "/shop": { Icon: Store, chip: "bg-[#FFE3EC] text-[#D6336C]" },
  "/featured": { Icon: Sparkles, chip: "bg-[#FFF1D6] text-[#B7791F]" },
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
  <p className="flex items-center gap-2 text-[13px] font-extrabold leading-none text-[#178A50]">
    <span className="inline-block h-3.5 w-[3px] rounded-full bg-[#35B26F]" aria-hidden />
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
    <div data-theme={storeTheme} className="zoma-drawer flex h-full flex-col bg-[linear-gradient(180deg,#FFF8EE_0%,#FFFDF5_45%,#E7F6EE_100%)] text-[#23404D]">
      {/* Brand header: logo mark + wordmark, own close button (the sheet's
          built-in close is hidden for the storefront via contentClassName). */}
      <div className="flex items-center justify-between gap-2 overflow-visible border-b border-[#F3D9E2] bg-white/70 px-3 py-2">
        {storeTheme === "zoma" ? (
          <span onClick={onClose}>
            <ZomaWordmark variant="full" logoClassName="h-[72px] w-auto max-w-[205px]" />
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
              className="rounded-sm border-2 border-[#BFE3D2]"
            />
          )}
          <span className="flex items-center gap-1.5 text-[22px] font-black leading-none tracking-tight">
            {themeCopy(storeTheme).storeName}
            <span className="mt-1 inline-block h-2.5 w-2.5 rounded-full bg-[#35B26F]" aria-hidden />
          </span>
        </Link>
        )}
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق القائمة"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-[#BFE3D2] bg-white text-[#178A50] shadow-[0_4px_14px_rgba(53,178,111,0.18)] transition hover:bg-[#D9F2E3]"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Scrollable middle */}
      <div className="flex flex-1 flex-col gap-2.5 overflow-y-auto px-4 py-2.5">
        <div className="[&_input]:h-11 [&_input]:rounded-full [&_input]:border-[#BFE3D2] [&_input]:bg-white [&_input]:text-sm [&_input]:shadow-[0_4px_14px_rgba(35,64,77,0.06)]">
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
            const Icon = route.sort ? discoveryIcons[route.sort] : routeIcons[route.href]?.Icon;
            const chip = route.sort
              ? route.sort === "best-selling"
                ? "bg-[#FFE8D6] text-[#C05621]"
                : "bg-[#FFF1D6] text-[#B7791F]"
              : routeIcons[route.href]?.chip;
            return (
              <Link
                key={route.href}
                href={route.href}
                onClick={onClose}
                aria-current={active ? "page" : undefined}
                className={`my-1 flex min-h-12 items-center rounded-2xl border px-3 transition ${
                  active
                    ? "border-[#35B26F] bg-[#35B26F] text-white shadow-[0_8px_20px_rgba(53,178,111,0.30)]"
                    : "border-[#F3E3D3] bg-white/80 text-[#23404D] hover:border-[#BFE3D2] hover:bg-[#E7F6EE]"
                }`}
              >
                <span className="flex items-center gap-2.5 text-base font-extrabold leading-none">
                  {Icon ? (
                    <span className={`flex h-8 w-8 items-center justify-center rounded-full ${active ? "bg-white/25 text-white" : chip}`}>
                      <Icon className="h-[18px] w-[18px]" strokeWidth={2.4} />
                    </span>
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
            className={`my-1 flex min-h-12 items-center justify-between rounded-2xl border px-3 transition ${isRouteActive("/favorites") ? "border-[#35B26F] bg-[#35B26F] text-white" : "border-[#F3E3D3] bg-white/80 text-[#23404D] hover:border-[#BFE3D2] hover:bg-[#E7F6EE]"}`}
          >
            <span className="flex items-center gap-2.5 text-base font-extrabold leading-none">
              <span className={`flex h-8 w-8 items-center justify-center rounded-full ${isRouteActive("/favorites") ? "bg-white/25 text-white" : "bg-[#FFE3EC] text-[#D6336C]"}`}>
                <Heart className="h-[18px] w-[18px]" strokeWidth={2.4} />
              </span>
              المفضلة
            </span>
            {favoritesCount > 0 ? (
              <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-[#EC4899] px-1.5 text-xs font-black text-white">
                {favoritesCount}
              </span>
            ) : null}
          </Link>
          {/* Order-tracking phase: visible to guests and signed-in alike. */}
          <Link
            href="/track"
            onClick={onClose}
            className={`my-1 flex min-h-12 items-center justify-between rounded-2xl border px-3 transition ${isRouteActive("/track") ? "border-[#35B26F] bg-[#35B26F] text-white" : "border-[#F3E3D3] bg-white/80 text-[#23404D] hover:border-[#BFE3D2] hover:bg-[#E7F6EE]"}`}
          >
            <span className="flex items-center gap-2.5 text-base font-extrabold leading-none">
              <span className={`flex h-8 w-8 items-center justify-center rounded-full ${isRouteActive("/track") ? "bg-white/25 text-white" : "bg-[#DCEEFF] text-[#2563EB]"}`}>
                <PackageSearch className="h-[18px] w-[18px]" strokeWidth={2.4} />
              </span>
              تتبع طلبك
            </span>
          </Link>
        </nav>

        {visibleCategoriesForTheme(categories, storeTheme).length > 0 ? (
          <section className="flex flex-col">
            {sectionTitle("تسوّق حسب القسم")}
            <div className="mt-2 grid grid-cols-2 gap-2">
              {visibleCategoriesForTheme(categories, storeTheme).map((cat) => (
                <Link
                  key={cat.id}
                  // Same filter pattern as the shop sidebar:
                  // /shop/<category name> (app/(routes)/shop/[category]).
                  href={`/shop/${cat.category}`}
                  onClick={onClose}
                  className="flex min-h-11 items-center justify-between gap-1 rounded-2xl border border-[#F3D9E2] bg-white/85 px-3 text-[15px] font-bold leading-none text-[#23404D] transition hover:border-[#BFE3D2] hover:bg-[#E7F6EE]"
                >
                  <span>{categoryLabel(cat.category)}</span>
                  <ChevronLeft className="h-4 w-4 shrink-0 text-[#35B26F]" />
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
            <div className="flex flex-wrap items-center gap-2 rounded-3xl border border-[#BFE3D2] bg-white/85 p-3 shadow-[0_6px_18px_rgba(35,64,77,0.06)]">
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
                className="flex min-h-10 items-center gap-0.5 rounded-full bg-[#E7F6EE] px-3 text-[15px] font-bold leading-none text-[#178A50] transition hover:bg-[#D9F2E3]"
              >
                <span>طلباتي</span>
                <ChevronLeft className="h-4 w-4 shrink-0 text-[#35B26F]" />
              </Link>
              {/* Saved-address phase: saved delivery details. */}
              <Link
                href="/profile"
                onClick={onClose}
                className="flex min-h-10 items-center gap-0.5 rounded-full bg-[#E7F6EE] px-3 text-[15px] font-bold leading-none text-[#178A50] transition hover:bg-[#D9F2E3]"
              >
                <span>بياناتي</span>
                <ChevronLeft className="h-4 w-4 shrink-0 text-[#35B26F]" />
              </Link>
              {isAdmin ? (
                <Link
                  href="/admin"
                  onClick={onClose}
                  className="flex min-h-10 items-center gap-0.5 rounded-full bg-[#E7F6EE] px-3 text-[15px] font-bold leading-none text-[#178A50] transition hover:bg-[#D9F2E3]"
                >
                  <span>لوحة التحكم</span>
                  <ChevronLeft className="h-4 w-4 shrink-0 text-[#35B26F]" />
                </Link>
              ) : null}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2 pt-0.5">
              <Link
                href="/sign-up"
                onClick={onClose}
                className="flex min-h-11 items-center justify-center rounded-full bg-[#35B26F] text-center text-sm font-extrabold text-white shadow-[0_8px_20px_rgba(53,178,111,0.30)] transition hover:bg-[#178A50]"
              >
                إنشاء حساب
              </Link>
              <Link
                href="/sign-in"
                onClick={onClose}
                className="flex min-h-11 items-center justify-center rounded-full border-2 border-[#BFE3D2] bg-white text-center text-sm font-extrabold text-[#178A50] transition hover:bg-[#E7F6EE]"
              >
                تسجيل الدخول
              </Link>
            </div>
          )}
        </section>
      </div>

      {/* Bottom block, pinned to the bottom of the panel */}
      <div className="mt-auto border-t border-[#F3D9E2] bg-white/70 px-4 py-3">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-extrabold text-[#178A50]">
          <span>الدفع عند الاستلام</span>
          <span className="inline-block h-2 w-2 rounded-full bg-[#EC4899]" aria-hidden />
          <span>شحن داخل مصر</span>
        </p>
        <nav className="mt-1.5 flex flex-wrap gap-x-5 gap-y-0.5">
          {policyLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={onClose}
              className="flex min-h-8 items-center rounded-full bg-[#FFF1F5] px-2.5 text-[13px] font-bold leading-none text-[#23404D]/75 transition hover:bg-[#FFE3EC] hover:text-[#D6336C]"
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
  <Suspense fallback={<div className="h-full bg-[#FFF8EE]" aria-hidden />}>
    <MobileDrawerInner />
  </Suspense>
);

export default MobileDrawer;
