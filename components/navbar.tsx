import Image from "next/image";
import Link from "next/link";
import Container from "./ui/container";
import Wordmark from "./wordmark";
import { STORE_NAME } from "@/lib/brand";
import NavbarActions from "./navbar-actions";
import { UserButton } from "@clerk/nextjs";
import { currentUser } from "@clerk/nextjs/server";
import { Button } from "./ui/button";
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
  const [user, storeTheme] = await Promise.all([
    // Clerk hiccup must degrade to guest header, never crash layout.
    safeServerValue("NAVBAR_CURRENT_USER", () => currentUser(), null),
    safeServerValue("NAVBAR_THEME", () => getStoreThemeServer(), "zoma" as const),
  ]);
  // Display-only (real authorization is server-side in lib/admin):
  // the admin link lives in the account area, never the customer nav.
  const isAdmin =
    (user?.publicMetadata as { isAdmin?: unknown } | undefined)?.isAdmin ===
    true;

  return (
    <div className="border-b-2 border-ink bg-paper sticky top-0 z-40">
      <Container>
        <div className="px-4 sm:px-6 lg:px-8 flex h-16 items-center justify-between">
          <MobileSidebar contentClassName="bg-ink text-paper p-0 pt-0 [&>button]:hidden">
            <MobileDrawer />
          </MobileSidebar>
          {/* Mobile brand: compact Z mark + wordmark (desktop uses the
              Wordmark + nav block below, unchanged). */}
          {storeTheme === "zoma" ? (
            <span className="shrink-0 md:hidden">
              <ZomaWordmark
                mascotClassName="h-8 w-8"
                lettersClassName="text-xl"
              />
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
            {/* CLS: the auth area reserves its space up front so the
                header never shifts when Clerk/user state resolves. */}
            {user ? (
              <div className="ms-2 flex min-h-11 items-center gap-3 md:min-w-[11rem] md:justify-end">
                {isAdmin && (
                  <Link
                    href="/admin"
                    className="hidden text-sm font-bold transition hover:text-brand-dark md:block"
                  >
                    لوحة التحكم
                  </Link>
                )}
                <Link
                  href="/my-orders"
                  className="hidden text-sm font-bold transition hover:text-brand-dark md:block"
                >
                  طلباتي
                </Link>
                {/* Saved-address phase: saved delivery details. */}
                <Link
                  href="/profile"
                  className="hidden text-sm font-bold transition hover:text-brand-dark md:block"
                >
                  بياناتي
                </Link>
                <div className="max-md:hidden">
                  <UserButton
                    appearance={{
                      elements: {
                        avatarBox: {
                          height: 35,
                          width: 35,
                        },
                      },
                    }}
                  />
                </div>
              </div>
            ) : (
              // Quick-fixes phase: Arabic labels — Clerk's default
              // SignInButton/SignUpButton render English text. These
              // link to the same Clerk routes the buttons redirected
              // to, so behavior is unchanged.
              // Bottom-nav phase: the mobile «دخول» button moved to the
              // bottom bar's «حسابي» item; md+ keeps both buttons.
              <div className="ms-2 flex min-h-11 items-center gap-2 md:min-w-[11rem] md:justify-end">
                <Button
                  className="hidden rounded-sm text-sm font-bold md:inline-flex lg:max-xl:px-2.5 lg:max-xl:text-sm whitespace-nowrap"
                  asChild
                >
                  <Link href="/sign-up">إنشاء حساب</Link>
                </Button>
                <Button
                  className="hidden rounded-sm text-sm font-bold md:inline-flex lg:max-xl:px-2.5 lg:max-xl:text-sm whitespace-nowrap"
                  asChild
                >
                  <Link href="/sign-in">تسجيل الدخول</Link>
                </Button>
              </div>
            )}
          </div>
        </div>
      </Container>
    </div>
  );
};

export default NavBar;
