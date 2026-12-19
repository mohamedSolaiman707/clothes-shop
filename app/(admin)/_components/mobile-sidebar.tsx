"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import Skeleton from "@/components/ui/skeleton";

import { useMobileSidebar } from "@/hooks/use-mobile-sidebar";
import { Button } from "@/components/ui/button";
import { Menu } from "lucide-react";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
// Perf phase 3: no static Sidebar import — both callers pass
// their panel as children, so the admin sidebar code no longer
// ships in the storefront shell.

// Suspense-fix phase (Next 15): useSearchParams() must sit inside a
// <Suspense> boundary or the production build fails while prerendering
// any page that renders this component (dev mode hides it). The default
// export below is the boundary; the inner component is unchanged.
const MobileSidebarInner = ({
  children,
  contentClassName,
}: {
  children: React.ReactNode;
  /** Optional overrides for the sheet panel styling (e.g. the storefront
   *  drawer restyles the panel and hides the built-in close button).
   *  Admin usage passes nothing and keeps the defaults below. */
  contentClassName?: string;
}) => {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams.get("q");

  const [isMounted, setIsMounted] = useState(false);

  const onOpen = useMobileSidebar((state) => state.onOpen);
  const onClose = useMobileSidebar((state) => state.onClose);
  const isOpen = useMobileSidebar((state) => state.isOpen);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    onClose();
  }, [pathname, onClose, search]);

  if (!isMounted) {
    return null;
  }

  return (
    <>
      <Button
        onClick={onOpen}
        aria-label="فتح قائمة لوحة التحكم"
        className="block h-11 w-11 md:hidden me-1"
        variant="default"
        size="sm"
      >
        <Menu className="h-5 w-5" />
      </Button>
      <Sheet open={isOpen} onOpenChange={onClose}>
        <SheetContent
          side="right"
          className={cn(
            // Flex column + hidden overflow so the child panel
            // (admin Sidebar / storefront drawer) gets a bounded
            // height and scrolls internally instead of overflowing
            // the sheet bottom.
            "flex flex-col overflow-hidden p-2 pt-10 bg-[#23404D] text-white",
            contentClassName
          )}
        >
          {children}
        </SheetContent>
      </Sheet>
    </>
  );
};

const MobileSidebar = (props: {
  children: React.ReactNode;
  contentClassName?: string;
}) => (
  <Suspense
    fallback={
      <Skeleton
        className="block h-11 w-11 rounded-full me-1 md:hidden"
        aria-label="جاري تحميل القائمة"
      />
    }
  >
    <MobileSidebarInner {...props} />
  </Suspense>
);

export default MobileSidebar;
