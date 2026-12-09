import Navbar from "../_components/Navbar";
import Sidebar from "../_components/Sidebar";
import { redirect } from "next/navigation";
import { getAdminUser } from "@/lib/admin";

export const metadata = {
  title: "لوحة التحكم | Kemal Store",
  description: `لوحة تحكم إدارة المتجر`,
};

const AdminLayout = async ({ children }: { children: React.ReactNode }) => {
  // Phase 4: authorization now checks Clerk publicMetadata (server-set
  // only) via lib/admin — unsafeMetadata is user-writable and unsafe.
  const admin = await getAdminUser();

  if (!admin) {
    redirect("/sign-in");
  }

  return (
    <div className="h-full">
      <Navbar />
      <main className="pt-14 flex h-full gap-x-7">
        <div className="w-64 shrink-0 hidden md:block">
          <Sidebar />
        </div>
        {children}
      </main>
    </div>
  );
};

export default AdminLayout;
