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

const NavBar = async () => {
  const user = await currentUser();

  return (
    <div className="border-b-2 border-ink bg-paper sticky top-0 z-40">
      <Container>
        <div className="px-4 sm:px-6 lg:px-8 flex h-16 items-center justify-between">
          <MobileSidebar contentClassName="bg-ink text-paper p-0 pt-0 [&>button]:hidden">
            <MobileDrawer />
          </MobileSidebar>
          {/* Mobile brand: compact Z mark + wordmark (desktop uses the
              Wordmark + nav block below, unchanged). */}
          <Link
            href="/"
            aria-label={STORE_NAME}
            className="flex shrink-0 items-center gap-2 md:hidden"
          >
            <Image
              src="/logo.png"
              alt={STORE_NAME}
              width={32}
              height={32}
              className="rounded-sm border-2 border-ink"
            />
            <span className="flex items-center gap-1.5 text-xl font-black leading-none tracking-tight">
              {STORE_NAME}
              <span className="mt-1 inline-block h-2.5 w-2.5 bg-brand" aria-hidden />
            </span>
          </Link>
          <div className="flex items-center gap-2 xl:gap-4 max-md:hidden">
            <Wordmark />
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
            {user ? (
              <div className="ms-2 flex items-center gap-3">
                <Link
                  href="/my-orders"
                  className="hidden font-black transition hover:text-brand md:block"
                >
                  طلباتي
                </Link>
                {/* Saved-address phase: saved delivery details. */}
                <Link
                  href="/profile"
                  className="hidden font-black transition hover:text-brand md:block"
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
              <div className="flex items-center gap-2 ms-2">
                <Button
                  className="hidden rounded-sm font-black md:inline-flex lg:max-xl:px-2.5 lg:max-xl:text-sm whitespace-nowrap"
                  asChild
                >
                  <Link href="/sign-up">إنشاء حساب</Link>
                </Button>
                <Button
                  className="hidden rounded-sm font-black md:inline-flex lg:max-xl:px-2.5 lg:max-xl:text-sm whitespace-nowrap"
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
