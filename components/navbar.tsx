import Image from "next/image";
import Link from "next/link";
import Container from "./ui/container";
import Wordmark from "./wordmark";
import { STORE_NAME } from "@/lib/brand";
import NavbarActions from "./navbar-actions";
import NavbarAuth from "./navbar-auth";
import NavbarSearch from "./navbar-search";
import MobileSidebar from "@/app/(admin)/_components/mobile-sidebar";
import MobileDrawer from "./mobile-drawer";
import { MobileSearchButton } from "./bottom-nav";
import NavItem from "./nav-item";
import { getStoreThemeServer } from "@/lib/store-settings-server";
import { themeCopy } from "@/lib/kids-theme";
import { logSafeError, safeServerValue } from "@/lib/resilient";
import { ZomaWordmark } from "./zoma-brand";

const NavBar = async () => {
  const storeTheme = await safeServerValue("NAVBAR_THEME", () => getStoreThemeServer(), "zoma" as const);
  return (
    <div className="border-b-2 border-ink bg-paper sticky top-0 z-40">
      <Container>
        <div className="px-4 sm:px-6 lg:px-8 flex h-[60px] items-center md:h-[76px] justify-between">
          <MobileSidebar contentClassName="bg-[#FFF8EE] text-[#23404D] p-0 pt-0 [&>button]:hidden">
            <MobileDrawer />
          </MobileSidebar>
          {/* Mobile brand: compact Z mark + wordmark (desktop uses the
              Wordmark + nav block below, unchanged). */}
          {storeTheme === "zoma" ? (
            <span className="shrink-0 overflow-visible px-1 md:hidden">
              <ZomaWordmark logoClassName="h-9 w-auto max-w-[40vw]" />
            </span>
          ) : (
          <Link
            href="/"
            aria-label={themeCopy(storeTheme).storeName}
            className="flex shrink-0 items-center gap-2 md:hidden"
          >
            {storeTheme !== "kids" && (
              <Image
                src="/logo.png"
                alt={STORE_NAME}
                width={32}
                height={32}
                sizes="32px"
                className="rounded-sm border-2 border-ink"
              />
            )}
            <span className="flex items-center gap-1.5 text-xl font-black leading-none tracking-tight">
              {themeCopy(storeTheme).storeName}
              <span className="mt-1 inline-block h-2.5 w-2.5 bg-brand" aria-hidden />
            </span>
          </Link>
          )}
          <div className="flex items-center gap-2 xl:gap-4 max-md:hidden">
            <Wordmark theme={storeTheme} />
            <NavItem />
          </div>
          {/* Discovery-nav phase: search narrows at md/lg so the five
              nav links fit without crowding; full width returns at xl. */}
          <div className="max-md:hidden md:w-36 lg:w-44 xl:w-64 shrink">
            <NavbarSearch />
          </div>
          <div className="flex items-center">
            {/* Bottom-nav phase: mobile header slims to logo + search +
                menu; cart/favorites/account live in the bottom bar.
                md+ keeps the full header exactly as before. */}
            <MobileSearchButton />
            <div className="max-md:hidden">
              <NavbarActions />
            </div>
            <NavbarAuth />
          </div>
        </div>
      </Container>
    </div>
  );
};

export default NavBar;
