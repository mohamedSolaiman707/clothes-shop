import NavBar from "@/components/navbar";
import { StoreThemeProvider } from "@/components/store-theme-context";
import NavigationProgress from "@/components/navigation-progress";
import BottomNav from "@/components/bottom-nav";
import Marquee from "@/components/marquee";
import FavoritesSync from "@/components/favorites-sync";
import ProfileSync from "@/components/profile-sync";
import { getFreeShippingThresholdServer } from "@/lib/server-data";
import {
  getExchangeDaysServer,
  getShippingCoverageServer,
  getStoreThemeServer,
} from "@/lib/store-settings-server";
import { safeServerValue } from "@/lib/resilient";

// SEO + speed phase: the storefront shell reads the admin's
// free-shipping threshold on the server and hands it to the topbar
// as a prop — no client fetch to /api/shipping after mount, and the
// message is correct in the first paint. force-dynamic keeps the
// threshold (and every catalog page under this layout) fresh after
// admin edits; nothing here is baked at build time.
export const dynamic = "force-dynamic";

const layout = async ({ children }: { children: React.ReactNode }) => {
  const [freeShippingThreshold, exchangeDays, shippingCoverage, storeTheme] =
    await Promise.all([
      safeServerValue("LAYOUT_FREE_SHIPPING", getFreeShippingThresholdServer, 0),
      safeServerValue("LAYOUT_EXCHANGE_DAYS", getExchangeDaysServer, 14),
      safeServerValue("LAYOUT_SHIPPING_COVERAGE", getShippingCoverageServer, {
        covered: 0,
        total: 0,
        label: "شحن داخل مصر",
        unavailable: [],
      }),
      safeServerValue("LAYOUT_THEME", getStoreThemeServer, "zoma" as const),
    ]);
  return (
    <>
      {/* min-h-screen (not h-full): the paper background must grow with
          the content — h-full capped it at viewport height and anything
          below the fold sat on the white body background (visible seam). */}
      {/* Kids theme: data-theme re-skins every design token (see
          globals.css); street is the default and stays unchanged. */}
      <StoreThemeProvider theme={storeTheme}>
      <div
        data-theme={storeTheme}
        className="min-h-screen w-full bg-paper text-ink"
      >
        {/* Hardening Group C a11y: skip link for keyboard/screen-reader
            users — invisible until focused. */}
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-4 focus:z-50 focus:border-2 focus:border-ink focus:bg-paper focus:px-4 focus:py-2 focus:font-bold"
        >
          تخطَّ إلى المحتوى
        </a>
        <Marquee
          freeShippingThreshold={freeShippingThreshold}
          exchangeDays={exchangeDays}
          shippingCoverageLabel={shippingCoverage.label}
        />
        <NavigationProgress />
        <NavBar />
        {/* Wishlist phase: guest→account favorites merge on sign-in. */}
        <FavoritesSync />
        {/* Saved-address phase: guest→account delivery-details
            migration on sign-in. */}
        <ProfileSync />
        <main id="main-content" tabIndex={-1} className="outline-none">
          {children}
        </main>
        {/* Bottom-nav phase: mobile fixed bottom navigation + its
            in-flow spacer (renders nothing on product/checkout). */}
        <BottomNav />
      </div>
      </StoreThemeProvider>
    </>
  );
};

export default layout;
