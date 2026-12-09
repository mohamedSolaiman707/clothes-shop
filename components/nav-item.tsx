"use client";
import { useUser } from "@clerk/nextjs";
import Link from "next/link";
import { usePathname } from "next/navigation";
import React from "react";

const NavItem = () => {
  const pathname = usePathname();
  const user = useUser();

  const routes = [
    {
      label: "الرئيسية",
      href: "/",
    },
    {
      label: "المتجر",
      href: "/shop",
    },
    {
      label: "المميزة",
      href: "/featured",
    },
    {
      label: "لوحة التحكم",
      href: "/admin",
    },
  ];

  // Phase 4: display-only check (the real authorization is server-side in
  // lib/admin). publicMetadata mirrors the server-side admin flag.
  const isAdmin = user.user && user.user.publicMetadata?.isAdmin === true;

  return (
    <div className="flex items-center gap-2 mx-2 max-md:flex-col max-md:items-start max-md:mt-3">
      {routes.map((route) => {
        if (route.href === "/admin" && !isAdmin) {
          return null;
        }
        const isActive =
          pathname === route.href ||
          pathname.startsWith(`${route.href}/`);
        return (
          <Link key={route.label} href={route.href} className="p-2 max-md:p-0">
            <p
              className={`max-md:text-yellow-50 text-l max-md:text-xl font-bold text-ink transition hover:text-brand ${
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
};

export default NavItem;
