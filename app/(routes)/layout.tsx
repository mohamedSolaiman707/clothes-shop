import NavBar from "@/components/navbar";
import Marquee from "@/components/marquee";
import FavoritesSync from "@/components/favorites-sync";
import ProfileSync from "@/components/profile-sync";

const layout = ({ children }: { children: React.ReactNode }) => {
  return (
    <>
      {/* min-h-screen (not h-full): the paper background must grow with
          the content — h-full capped it at viewport height and anything
          below the fold sat on the white body background (visible seam). */}
      <div className="min-h-screen w-full bg-paper text-ink">
        <Marquee />
        <NavBar />
        {/* Wishlist phase: guest→account favorites merge on sign-in. */}
        <FavoritesSync />
        {/* Saved-address phase: guest→account delivery-details
            migration on sign-in. */}
        <ProfileSync />
        {children}
      </div>
    </>
  );
};

export default layout;
