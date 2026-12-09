"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserButton, useUser } from "@clerk/nextjs";
import { ChevronLeft, X } from "lucide-react";

import { STORE_NAME } from "@/lib/brand";
import { getCategories } from "@/lib/apiCalls";
import { useMobileSidebar } from "@/hooks/use-mobile-sidebar";
import { Category } from "@/types";
import NavbarSearch from "./navbar-search";

// Phase (mobile drawer): rebuilt storefront drawer content. The old drawer
// was a near-empty black panel (search + 3 links); this fills it with the
// brand header, big main links, live shop categories, a Clerk-aware account
// section and a policy/trust footer pinned to the bottom. Rendered inside
// the shared MobileSidebar sheet (see components/navbar.tsx).

const mainRoutes = [
  { label: "الرئيسية", href: "/" },
  { label: "المتجر", href: "/shop" },
  { label: "المميزة", href: "/featured" },
];

const policyLinks = [
  { label: "سياسة الشحن", href: "/shipping" },
  { label: "الاسترجاع والاستبدال", href: "/returns" },
  { label: "تواصل معنا", href: "/contact" },
];

const sectionTitle = (text: string) => (
  <p className="font-black text-lg text-paper">
    {text}
    <span className="mt-1.5 block h-1 w-10 bg-brand" />
  </p>
);

// Category names are stored lowercase; the shop sidebar capitalises the
// first letter for display — mirror that here.
const categoryLabel = (name: string) =>
  name ? name[0].toUpperCase() + name.slice(1) : name;

const MobileDrawer = () => {
  const pathname = usePathname();
  const onClose = useMobileSidebar((state) => state.onClose);
  const { isLoaded, isSignedIn, user } = useUser();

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
      <div className="flex items-center justify-between border-b-2 border-paper/15 px-5 py-4">
        <Link href="/" onClick={onClose} className="flex items-center gap-3">
          <Image
            src="/logo.png"
            alt={STORE_NAME}
            width={42}
            height={42}
            className="rounded-sm border-2 border-paper/25"
          />
          <span className="flex items-center gap-2 text-3xl font-black leading-none tracking-tight">
            {STORE_NAME}
            <span className="mt-1 inline-block h-3 w-3 bg-brand" aria-hidden />
          </span>
        </Link>
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق القائمة"
          className="flex h-10 w-10 items-center justify-center border-2 border-paper/30 text-paper transition hover:border-brand hover:text-brand"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Scrollable middle */}
      <div className="flex flex-1 flex-col gap-7 overflow-y-auto px-5 py-5">
        <NavbarSearch />

        <nav className="flex flex-col">
          {mainRoutes.map((route) => {
            const active = isRouteActive(route.href);
            return (
              <Link
                key={route.href}
                href={route.href}
                onClick={onClose}
                className="border-b border-paper/10 py-3.5"
              >
                <span
                  className={`text-2xl font-black text-paper transition hover:text-brand ${
                    active
                      ? "underline decoration-brand decoration-4 underline-offset-8"
                      : ""
                  }`}
                >
                  {route.label}
                </span>
              </Link>
            );
          })}
          {isAdmin ? (
            <Link
              href="/admin"
              onClick={onClose}
              className="border-b border-paper/10 py-3.5"
            >
              <span
                className={`text-2xl font-black text-paper transition hover:text-brand ${
                  isRouteActive("/admin")
                    ? "underline decoration-brand decoration-4 underline-offset-8"
                    : ""
                }`}
              >
                لوحة التحكم
              </span>
            </Link>
          ) : null}
        </nav>

        {categories.length > 0 ? (
          <section className="flex flex-col">
            {sectionTitle("تسوّق حسب القسم")}
            <div className="mt-2 flex flex-col">
              {categories.map((cat) => (
                <Link
                  key={cat.id}
                  // Same filter pattern as the shop sidebar:
                  // /shop/<category name> (app/(routes)/shop/[category]).
                  href={`/shop/${cat.category}`}
                  onClick={onClose}
                  className="flex items-center justify-between border-b border-paper/10 py-3 text-lg font-bold text-paper/85 transition hover:text-brand"
                >
                  <span>{categoryLabel(cat.category)}</span>
                  <ChevronLeft className="h-4 w-4 text-brand" />
                </Link>
              ))}
            </div>
          </section>
        ) : null}

        <section className="flex flex-col gap-3">
          {sectionTitle("الحساب")}
          {!isLoaded ? null : isSignedIn ? (
            // No customer account/orders pages exist in the app, so — like
            // the desktop header — the signed-in state is the Clerk
            // UserButton (account management + sign-out live in its menu).
            <div className="flex items-center gap-3 pt-1">
              <UserButton
                afterSignOutUrl="/"
                appearance={{
                  elements: {
                    avatarBox: { height: 38, width: 38 },
                  },
                }}
              />
              <span className="text-lg font-black">حسابي</span>
            </div>
          ) : (
            <div className="flex flex-col gap-3 pt-1">
              <Link
                href="/sign-up"
                onClick={onClose}
                className="border-2 border-brand bg-brand py-3 text-center text-lg font-black text-white transition hover:opacity-90"
              >
                إنشاء حساب
              </Link>
              <Link
                href="/sign-in"
                onClick={onClose}
                className="border-2 border-paper/40 py-3 text-center text-lg font-black text-paper transition hover:border-brand hover:text-brand"
              >
                تسجيل الدخول
              </Link>
            </div>
          )}
        </section>
      </div>

      {/* Bottom block, pinned to the bottom of the panel */}
      <div className="mt-auto border-t-2 border-paper/15 px-5 py-4">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-bold text-paper/85">
          <span>دفع كاش أو أونلاين</span>
          <span className="inline-block h-2 w-2 bg-brand" aria-hidden />
          <span>شحن لكل المحافظات</span>
        </p>
        <nav className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
          {policyLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={onClose}
              className="text-sm font-bold text-paper/65 transition hover:text-brand"
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
};

export default MobileDrawer;
