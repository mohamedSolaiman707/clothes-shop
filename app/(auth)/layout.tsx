import Footer from "@/components/footer";
import NavBar from "@/components/navbar";
import { noIndexMetadata } from "@/lib/seo";

// SEO phase: auth pages are never indexed.
export const metadata = noIndexMetadata("تسجيل الدخول");

const layout = ({ children }: { children: React.ReactNode }) => {
  // ZOMA all-pages scale: auth rendered outside the routes layout, so
  // it fell back to the street black/orange tokens. Wrap it in the
  // ZOMA theme like every storefront page.
  return (
    <div data-theme="zoma" className="min-h-screen w-full bg-paper text-ink">
      <NavBar />
      <main id="main-content">{children}</main>
      <Footer />
    </div>
  );
};

export default layout;
