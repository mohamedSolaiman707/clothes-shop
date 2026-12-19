"use client";

// Perf phase 3: lazy panel behind components/storefront-drawer.tsx
// — Radix sheet + drawer content load on first hamburger tap.
// Sheet styling matches what the navbar passed through
// MobileSidebar's contentClassName before (cream panel, built-in
// close hidden; the drawer renders its own).

import MobileDrawer from "./mobile-drawer";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

export default function StorefrontDrawerPanel({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Sheet open={open} onOpenChange={onClose}>
      <SheetContent
        side="right"
        className={cn(
          "flex flex-col overflow-hidden p-2 pt-10 bg-neutral-800 text-white",
          "bg-[#FFF8EE] text-[#23404D] p-0 pt-0 [&>button]:hidden"
        )}
      >
        <MobileDrawer />
      </SheetContent>
    </Sheet>
  );
}
