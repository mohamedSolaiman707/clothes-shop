"use client";
import { Button } from "@/components/ui/button";
import DashboardIcon from "@mui/icons-material/Dashboard";
import ProductionQuantityLimitsIcon from "@mui/icons-material/ProductionQuantityLimits";
import CategoryIcon from "@mui/icons-material/Category";
import GradingIcon from "@mui/icons-material/Grading";
import SettingsIcon from "@mui/icons-material/Settings";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import ArtTrackIcon from "@mui/icons-material/ArtTrack";
import GroupIcon from "@mui/icons-material/Group";
import FullscreenExitIcon from "@mui/icons-material/FullscreenExit";
import LocalShippingIcon from "@mui/icons-material/LocalShipping";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import LocalOfferIcon from "@mui/icons-material/LocalOffer";
import StarRateIcon from "@mui/icons-material/StarRate";
import QuestionAnswerIcon from "@mui/icons-material/QuestionAnswer";
import RestartAltIcon from "@mui/icons-material/RestartAlt";
import InventoryIcon from "@mui/icons-material/Inventory";
import SellIcon from "@mui/icons-material/Sell";
import { resolveActiveAdminHref } from "@/lib/admin-nav-active";

// Hardening Group C: grouped sections so the admin finds things by
// job (orders / products / marketing / settings), not one long list.
const routeGroups: { title: string; hrefs: string[] }[] = [
  { title: "الرئيسية", hrefs: ["/admin"] },
  { title: "الطلبات", hrefs: ["/admin/orders", "/admin/recovery"] },
  {
    title: "المنتجات",
    hrefs: [
      "/admin/products",
      "/admin/products/import",
      "/admin/categories",
      "/admin/brands",
      "/admin/sizes",
      "/admin/smart-admin",
    ],
  },
  {
    title: "التسويق",
    hrefs: [
      "/admin/billboards",
      "/admin/coupons",
      "/admin/reviews",
      "/admin/questions",
    ],
  },
  {
    title: "الإعدادات",
    hrefs: ["/admin/shipping", "/admin/users", "/admin/settings"],
  },
];

const routes = [
  {
    label: "لوحة التحكم",
    icon: <DashboardIcon className="h-4 w-4 me-2" />,
    href: `/admin`,
  },
  {
    label: "الطلبات",
    icon: <GradingIcon className="h-4 w-4 me-2" />,
    href: `/admin/orders`,
  },
  {
    label: "المنتجات",
    icon: <ProductionQuantityLimitsIcon className="h-4 w-4 me-2" />,
    href: `/admin/products`,
  },
  {
    label: "استيراد منتجات",
    icon: <UploadFileIcon className="h-4 w-4 me-2" />,
    href: `/admin/products/import`,
  },
  {
    label: "اللوحات الإعلانية",
    icon: <ArtTrackIcon className="h-4 w-4 me-2" />,
    href: `/admin/billboards`,
  },
  {
    label: "التصنيفات",
    icon: <CategoryIcon className="h-4 w-4 me-2" />,
    href: `/admin/categories`,
  },
  {
    label: "البراندات",
    icon: <SellIcon className="h-4 w-4 me-2" />,
    href: `/admin/brands`,
  },
  {
    label: "المقاسات",
    icon: <FullscreenExitIcon className="h-4 w-4 me-2" />,
    href: `/admin/sizes`,
  },
  {
    label: "إدارة المستخدمين",
    icon: <GroupIcon className="h-4 w-4 me-2" />,
    href: `/admin/users`,
  },
  {
    label: "كوبونات الخصم",
    icon: <LocalOfferIcon className="h-4 w-4 me-2" />,
    href: `/admin/coupons`,
  },
  {
    label: "التقييمات",
    icon: <StarRateIcon className="h-4 w-4 me-2" />,
    href: `/admin/reviews`,
  },
  {
    label: "الأسئلة",
    icon: <QuestionAnswerIcon className="h-4 w-4 me-2" />,
    href: `/admin/questions`,
  },
  {
    label: "الاسترجاع والتنبيهات",
    icon: <RestartAltIcon className="h-4 w-4 me-2" />,
    href: `/admin/recovery`,
  },
  {
    label: "المخزون الذكي",
    icon: <InventoryIcon className="h-4 w-4 me-2" />,
    href: `/admin/smart-admin`,
  },
  {
    label: "الشحن",
    icon: <LocalShippingIcon className="h-4 w-4 me-2" />,
    href: `/admin/shipping`,
  },
  {
    label: "الإعدادات",
    icon: <SettingsIcon className="h-4 w-4 me-2" />,
    href: `/admin/settings`,
  },
];

const NavItem = () => {
  const router = useRouter();
  const pathname = usePathname();
  const navRef = useRef<HTMLElement>(null);
  // Sidebar scroll fix: keep the active item visible inside the
  // independently scrolling panel (e.g. landing directly on
  // /admin/settings, whose link sits at the very bottom).
  useEffect(() => {
    navRef.current
      ?.querySelector('[aria-current="page"]')
      ?.scrollIntoView({ block: "nearest" });
  }, [pathname]);
  // Admin analytics phase: needs-attention badge on the dashboard
  // link (pending-old + shipped-old + low-stock + featured-out).
  const [alertCount, setAlertCount] = useState(0);
  // Smart-recovery phase: ready-to-send opportunities badge.
  const [recoveryCount, setRecoveryCount] = useState(0);
  // Smart-admin phase: urgent reorder badge.
  const [urgentCount, setUrgentCount] = useState(0);
  // Hardening Group C: pending counters (new orders / reviews / questions).
  const [counters, setCounters] = useState({
    newOrders: 0,
    pendingReviews: 0,
    unansweredQuestions: 0,
  });
  useEffect(() => {
    let cancelled = false;
    fetch("/api/admin/recovery?summary=1")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data && typeof data.counts?.total === "number") {
          setRecoveryCount(data.counts.total);
        }
      })
      .catch(() => {});
    fetch("/api/admin/smart-admin?summary=1")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data && typeof data.urgentCount === "number") {
          setUrgentCount(data.urgentCount);
        }
      })
      .catch(() => {});
    fetch("/api/admin/alerts")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data && typeof data.count === "number") {
          setAlertCount(data.count);
        }
        if (!cancelled && data?.counters) {
          setCounters({
            newOrders: Number(data.counters.newOrders) || 0,
            pendingReviews: Number(data.counters.pendingReviews) || 0,
            unansweredQuestions:
              Number(data.counters.unansweredQuestions) || 0,
          });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // Admin-speed: counters fetch once per admin session, not on
    // every navigation (server caches them 30s + tag invalidation).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onClickHandler = (href: string) => {
    router.push(href);
  };

  const badgeFor = (href: string): { count: number; label: string } => {
    switch (href) {
      case "/admin":
        return { count: alertCount, label: "تنبيهات محتاجة انتباه" };
      case "/admin/orders":
        return { count: counters.newOrders, label: "طلبات جديدة بانتظار التأكيد" };
      case "/admin/reviews":
        return { count: counters.pendingReviews, label: "تقييمات بانتظار المراجعة" };
      case "/admin/questions":
        return {
          count: counters.unansweredQuestions,
          label: "أسئلة بانتظار الرد",
        };
      case "/admin/recovery":
        return { count: recoveryCount, label: "فرص استرجاع جاهزة للإرسال" };
      case "/admin/smart-admin":
        return { count: urgentCount, label: "منتجات محتاجة إعادة طلب" };
      default:
        return { count: 0, label: "" };
    }
  };

  // Exactly one active item: longest matching href wins, so
  // /admin/products/import lights استيراد منتجات only, never
  // المنتجات too (Mo screenshot 2026-12-28 — merged green block).
  const activeHref = resolveActiveAdminHref(
    pathname,
    routes.map((r) => r.href)
  );

  return (
    <nav
      ref={navRef}
      aria-label="أقسام لوحة التحكم"
      className="flex flex-col flex-start px-2"
    >
      {routeGroups.map((group) => (
        <div key={group.title} className="mb-2 flex flex-col gap-1">
          <p className="px-3 pb-1 pt-2 text-[11px] font-bold text-[#BFE3D2]/80">
            {group.title}
          </p>
          {group.hrefs.map((href) => {
            const route = routes.find((r) => r.href === href);
            if (!route) return null;
            const badge = badgeFor(href);
            const active = route.href === activeHref;
            return (
              <Button
                onClick={() => onClickHandler(route.href)}
                onMouseEnter={() => router.prefetch(route.href)}
                onFocus={() => router.prefetch(route.href)}
                key={route.href}
                size="sm"
                variant="ghost"
                aria-current={active ? "page" : undefined}
                aria-label={
                  badge.count > 0
                    ? `${route.label} — ${badge.count} ${badge.label}`
                    : route.label
                }
                className={`min-h-11 w-full text-sm rounded-lg text-white font-normal justify-start ${
                  active &&
                  "bg-[#35B26F] text-white hover:bg-[#35B26F] hover:text-white"
                }`}
              >
                {route.icon}
                {route.label}
                {badge.count > 0 && (
                  <span
                    aria-hidden
                    className="ms-auto bg-red-600 text-white text-[11px] font-bold rounded-full px-2 py-0.5"
                  >
                    {badge.count}
                  </span>
                )}
              </Button>
            );
          })}
        </div>
      ))}
    </nav>
  );
};

export default NavItem;
