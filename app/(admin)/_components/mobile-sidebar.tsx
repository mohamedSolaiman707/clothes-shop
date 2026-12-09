"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import { useMobileSidebar } from "@/hooks/use-mobile-sidebar";
import { Button } from "@/components/ui/button";
import { Menu } from "lucide-react";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import Sidebar from "./Sidebar";

const MobileSidebar = ({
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
        className="block md:hidden me-2"
        variant="default"
        size="sm"
      >
        <Menu className="h-5 w-5" />
      </Button>
      <Sheet open={isOpen} onOpenChange={onClose}>
        <SheetContent
          side="right"
          className={cn(
            "p-2 pt-10 bg-neutral-800 text-white",
            contentClassName
          )}
        >
          {children}
        </SheetContent>
      </Sheet>
    </>
  );
};

export default MobileSidebar;
