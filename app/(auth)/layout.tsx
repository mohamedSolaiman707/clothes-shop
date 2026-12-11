import Footer from "@/components/footer";
import NavBar from "@/components/navbar";
import { noIndexMetadata } from "@/lib/seo";

// SEO phase: auth pages are never indexed.
export const metadata = noIndexMetadata("تسجيل الدخول");

const layout = ({ children }: { children: React.ReactNode }) => {
  return (
    <>
      <NavBar />
      {children}
      <Footer />
    </>
  );
};

export default layout;
