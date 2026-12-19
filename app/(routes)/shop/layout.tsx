import SidebarProducts from "./_components/sidebar-products";
import SortItems from "./_components/sort-items";
import Footer from "@/components/footer";

const Layout = ({ children }: { children: React.ReactNode }) => {
  return (
    <>
      <div className="min-h-full w-full py-5 sm:px-6 lg:px-10 flex flex-col md:flex-row mx-auto max-w-7xl">
        <SidebarProducts />
        <div className="min-w-0 flex-1 p-4 pt-3 md:pt-4">
          {/* Mobile sort lives in MobileShopControls (concept 1). */}
          <div className="hidden md:block">
            <SortItems />
          </div>
          {children}
        </div>
      </div>
      <Footer />
    </>
  );
};

export default Layout;
