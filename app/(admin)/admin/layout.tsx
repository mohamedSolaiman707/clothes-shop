import Navbar from "../_components/Navbar";
import Sidebar from "../_components/Sidebar";
import { redirect } from "next/navigation";
import { getAdminUser } from "@/lib/admin";
import { ReactQueryProvider } from "@/providers/ReactQueryProvider";

// SEO phase: the admin is never indexed (also disallowed in
// robots.ts). Title uses the root template.
export const metadata = {
  title: "لوحة تحكم ZOMA",
  description: "لوحة تحكم إدارة متجر ZOMA",
  robots: { index: false, follow: false },
};

const AdminLayout = async ({ children }: { children: React.ReactNode }) => {
  // Phase 4: authorization now checks Clerk publicMetadata (server-set
  // only) via lib/admin — unsafeMetadata is user-writable and unsafe.
  const admin = await getAdminUser();

  if (!admin) {
    redirect("/sign-in");
  }

  return (
    <ReactQueryProvider>
    <div className="h-full">
      <Navbar />
      <main id="main-content" tabIndex={-1} className="pt-14 flex h-full gap-x-7 outline-none">
        <div className="w-64 shrink-0 hidden md:block">
          <Sidebar />
        </div>
        {children}
      </main>
    </div>
    </ReactQueryProvider>
  );
};

export default AdminLayout;
