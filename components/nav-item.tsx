"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import React, { Suspense } from "react";
import {
  DISCOVERY_ROUTES,
  isDiscoveryRouteActive,
  isShopRouteActive,
} from "@/lib/discovery-nav";

// Discovery-nav phase: desktop header gains «الأكثر مبيعًا» and
// «الأعلى تقييمًا» beside الرئيسية/المتجر/المميزة. Breakpoint
// behaviour (documented in PHASE_DISCOVERY_NAV_REPORT.md): the two
// discovery links render only at lg+ — at md the header already
// carries logo + 3 links + search + actions + account, so it keeps
// the original three links uncrowded (discovery there lives in the
// homepage sections and the shop sort dropdown). At lg the links
// tighten (smaller text/padding) and relax again at xl.
//
// useSearchParams sits inside a <Suspense> boundary (same Next 15
// pattern as NavbarSearch/SortItems) so prerendering never bails out;
// the fallback renders the same links without the active highlight.

type Route = {
  label: string;
  href: string;
  /** Discovery links: hidden below lg, active via ?sort=. */
  sort?: string;
};

const routes: Route[] = [
  { label: "الرئيسية", href: "/" },
  { label: "المتجر", href: "/shop" },
  { label: "المميزة", href: "/featured" },
  ...DISCOVERY_ROUTES.map((route) => ({
    label: route.label,
    href: route.href,
    sort: route.sort,
  })),
  // Hardening (Group B): NO admin link in the customer nav — it
  // lives in the account area only (navbar / mobile drawer account
  // section), and only for admins.
];

const NavLinks = ({
  pathname,
  sortParam,
}: {
  pathname: string;
  sortParam: string | null;
}) => (
  <div className="flex items-center gap-0.5 mx-1 xl:gap-2 xl:mx-2 max-md:flex-col max-md:items-start max-md:mt-3">
    {routes.map((route) => {
      const isActive = route.sort
        ? isDiscoveryRouteActive(pathname, sortParam, {
            label: route.label,
            href: route.href,
            sort: route.sort,
          })
        : route.href === "/shop"
          ? isShopRouteActive(pathname, sortParam)
          : pathname === route.href ||
            pathname.startsWith(`${route.href}/`);
      return (
        <Link
          key={route.label}
          href={route.href}
          aria-current={isActive ? "page" : undefined}
          className={`px-1.5 py-2 xl:p-2 max-md:p-0 ${
            route.sort ? "max-lg:hidden" : ""
          }`}
        >
          <p
            className={`max-md:text-yellow-50 text-[15px] xl:text-base max-md:text-xl font-bold text-ink transition hover:text-brand whitespace-nowrap ${
              isActive
                ? "underline decoration-brand decoration-4 underline-offset-4"
                : ""
            }`}
          >
            {route.label}
          </p>
        </Link>
      );
    })}
  </div>
);

const NavItemInner = () => {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  return (
    <NavLinks pathname={pathname} sortParam={searchParams.get("sort")} />
  );
};

const NavItem = () => (
  <Suspense
    fallback={<NavLinks pathname="" sortParam={null} />}
  >
    <NavItemInner />
  </Suspense>
);

export default NavItem;
