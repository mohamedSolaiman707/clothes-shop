"use client";

// Account-tab phase: live counts (favorites + device orders) on the
// «حسابي» link rows. Client island so the page shell stays server.
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  Heart,
  Info,
  MapPin,
  MessageCircle,
  Package,
  PackageSearch,
  RotateCcw,
  ShieldCheck,
  Truck,
  type LucideIcon,
} from "lucide-react";

import useFavorites from "@/hooks/use-favorites";
import { loadRecentOrders } from "@/lib/recent-orders";
import {
  ACCOUNT_HELP_LINKS,
  ACCOUNT_MAIN_LINKS,
  type AccountLink,
} from "@/lib/account-hub";

const ICONS: Record<string, LucideIcon> = {
  "/my-orders": Package,
  "/favorites": Heart,
  "/track": PackageSearch,
  "#saved-address": MapPin,
  "/shipping": Truck,
  "/returns": RotateCcw,
  "/privacy": ShieldCheck,
  "/terms": Info,
  "/contact": MessageCircle,
  "/about": Info,
};

function Row({ link, badge }: { link: AccountLink; badge?: number }) {
  const Icon = ICONS[link.href] ?? Info;
  return (
    <Link
      href={link.href}
      className="flex min-h-11 items-center gap-3 rounded-2xl border border-[#F3E3D3] bg-white px-3 py-2 transition hover:border-[#BFE3D2] hover:bg-[#E7F6EE]"
    >
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${link.chip}`}>
        <Icon className="h-[18px] w-[18px]" strokeWidth={2.4} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-extrabold leading-tight text-[#23404D]">
          {link.label}
        </span>
        <span className="block truncate text-xs font-semibold text-neutral-500">
          {link.hint}
        </span>
      </span>
      {badge ? (
        <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-[#EC4899] px-1.5 text-xs font-black text-white">
          {badge > 9 ? "9+" : badge}
        </span>
      ) : null}
      <ChevronLeft className="h-4 w-4 shrink-0 text-[#35B26F]" aria-hidden />
    </Link>
  );
}

export default function AccountLinks() {
  const favoritesCount = useFavorites((state) => state.ids.length);
  const [deviceOrders, setDeviceOrders] = useState(0);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    setDeviceOrders(loadRecentOrders().length);
  }, []);

  const badgeFor = (href: string) =>
    !mounted
      ? 0
      : href === "/favorites"
        ? favoritesCount
        : href === "/track"
          ? deviceOrders
          : 0;

  return (
    <>
      <section aria-label="حسابك" className="mt-4 grid gap-2 sm:grid-cols-2">
        {ACCOUNT_MAIN_LINKS.map((link) => (
          <Row key={link.href} link={link} badge={badgeFor(link.href)} />
        ))}
      </section>
      <h2 className="mt-6 text-[15px] font-extrabold text-[#178A50]">
        المساعدة والسياسات
      </h2>
      <section aria-label="المساعدة والسياسات" className="mt-2 grid gap-2 sm:grid-cols-2">
        {ACCOUNT_HELP_LINKS.map((link) => (
          <Row key={link.href} link={link} />
        ))}
      </section>
    </>
  );
}
