"use client";
import { Button } from "@/components/ui/button";
import DashboardIcon from "@mui/icons-material/Dashboard";
import ProductionQuantityLimitsIcon from "@mui/icons-material/ProductionQuantityLimits";
import CategoryIcon from "@mui/icons-material/Category";
import GradingIcon from "@mui/icons-material/Grading";
import SettingsIcon from "@mui/icons-material/Settings";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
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
  // Admin analytics phase: needs-attention badge on the dashboard
  // link (pending-old + shipped-old + low-stock + featured-out).
  const [alertCount, setAlertCount] = useState(0);
  // Smart-recovery phase: ready-to-send opportunities badge.
  const [recoveryCount, setRecoveryCount] = useState(0);
  // Smart-admin phase: urgent reorder badge.
  const [urgentCount, setUrgentCount] = useState(0);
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
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  const onClickHandler = (href: string) => {
    router.push(href);
  };

  return (
    <div className="flex flex-col flex-start">
      {routes.map((route) => (
        <Button
          onClick={() => onClickHandler(route.href)}
          key={route.href}
          size="sm"
          variant="ghost"
          className={`w-full text-white font-normal justify-start ${
            (pathname === route.href ||
              pathname.startsWith(`${route.href}/new`)) &&
            "bg-slate-600 text-sky-300"
          }`}
        >
          {route.icon}
          {route.label}
          {route.href === "/admin/recovery" && recoveryCount > 0 && (
            <span className="ms-auto bg-red-600 text-white text-[11px] font-bold rounded-full px-2 py-0.5">
              {recoveryCount}
            </span>
          )}
          {route.href === "/admin/smart-admin" && urgentCount > 0 && (
            <span className="ms-auto bg-red-600 text-white text-[11px] font-bold rounded-full px-2 py-0.5">
              {urgentCount}
            </span>
          )}
          {route.href === "/admin" && alertCount > 0 && (
            <span className="ms-auto bg-red-600 text-white text-[11px] font-bold rounded-full px-2 py-0.5">
              {alertCount}
            </span>
          )}
        </Button>
      ))}
    </div>
  );
};

export default NavItem;
