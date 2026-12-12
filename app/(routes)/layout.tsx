import NavBar from "@/components/navbar";
import BottomNav from "@/components/bottom-nav";
import Marquee from "@/components/marquee";
import FavoritesSync from "@/components/favorites-sync";
import ProfileSync from "@/components/profile-sync";
import { getFreeShippingThresholdServer } from "@/lib/server-data";

// SEO + speed phase: the storefront shell reads the admin's
// free-shipping threshold on the server and hands it to the topbar
// as a prop — no client fetch to /api/shipping after mount, and the
// message is correct in the first paint. force-dynamic keeps the
// threshold (and every catalog page under this layout) fresh after
// admin edits; nothing here is baked at build time.
export const dynamic = "force-dynamic";

const layout = async ({ children }: { children: React.ReactNode }) => {
  const freeShippingThreshold = await getFreeShippingThresholdServer();
  return (
    <>
      {/* min-h-screen (not h-full): the paper background must grow with
          the content — h-full capped it at viewport height and anything
          below the fold sat on the white body background (visible seam). */}
      <div className="min-h-screen w-full bg-paper text-ink">
        <Marquee freeShippingThreshold={freeShippingThreshold} />
        <NavBar />
        {/* Wishlist phase: guest→account favorites merge on sign-in. */}
        <FavoritesSync />
        {/* Saved-address phase: guest→account delivery-details
            migration on sign-in. */}
        <ProfileSync />
        {children}
        {/* Bottom-nav phase: mobile fixed bottom navigation + its
            in-flow spacer (renders nothing on product/checkout). */}
        <BottomNav />
      </div>
    </>
  );
};

export default layout;
