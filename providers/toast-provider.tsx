"use client";

// Perf phase 3 (JS diet): the <Toaster /> (and react-hot-toast
// with it) no longer ships in every guest's initial JS. It mounts
// on the first toast a shopper actually triggers (lib/toast.ts
// announces it), or immediately on /admin routes where components
// call react-hot-toast directly. Until then this renders nothing
// and costs ~nothing.

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { TOAST_NEEDED_EVENT } from "@/lib/toast";

const Toaster = dynamic(
  () => import("react-hot-toast").then((mod) => mod.Toaster),
  { ssr: false }
);

export const ToastProvider = () => {
  const pathname = usePathname() ?? "/";
  const [needed, setNeeded] = useState(false);

  useEffect(() => {
    if (pathname.startsWith("/admin")) {
      setNeeded(true);
      return;
    }
    if (needed) return;
    const onToastNeeded = () => setNeeded(true);
    window.addEventListener(TOAST_NEEDED_EVENT, onToastNeeded);
    return () => window.removeEventListener(TOAST_NEEDED_EVENT, onToastNeeded);
  }, [pathname, needed]);

  if (!needed) return null;
  return <Toaster />;
};
