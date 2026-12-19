"use client";

// Perf phase 3 (JS diet): the mobile drawer (Radix sheet +
// drawer content + category fetch) used to ship in every guest's
// initial JS although it only matters after a hamburger tap.
// The button renders immediately with the same look; the panel
// chunk loads on first open and stays mounted afterwards, so
// later opens are instant. Open state still lives in the
// useMobileSidebar store, so drawer links keep closing it via
// onClose exactly as before.

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMobileSidebar } from "@/hooks/use-mobile-sidebar";

const DrawerPanel = dynamic(() => import("./storefront-drawer-panel"), {
  ssr: false,
});

export default function StorefrontDrawer() {
  const pathname = usePathname();
  const onOpen = useMobileSidebar((state) => state.onOpen);
  const onClose = useMobileSidebar((state) => state.onClose);
  const isOpen = useMobileSidebar((state) => state.isOpen);
  const [hasOpened, setHasOpened] = useState(false);

  // Same close-on-navigation behavior the shared MobileSidebar had.
  useEffect(() => {
    onClose();
  }, [pathname, onClose]);

  return (
    <>
      <Button
        onClick={() => {
          setHasOpened(true);
          onOpen();
        }}
        aria-label="فتح القائمة"
        className="block h-11 w-11 md:hidden me-1"
        variant="default"
        size="sm"
      >
        <Menu className="h-5 w-5" />
      </Button>
      {hasOpened ? <DrawerPanel open={isOpen} onClose={onClose} /> : null}
    </>
  );
}
