import Logo from "@/components/Logo";
import React from "react";
import CreateButton from "./create-button";
import MobileSidebar from "./mobile-sidebar";
import { ClerkUserButton } from "@/components/clerk-islands";
import Sidebar from "./Sidebar";

const Navbar = () => {
  return (
    <nav className="z-50 fixed bg-[#23404D] w-full h-14 flex items-center justify-between px-4 border-b border-b-[#BFE3D2]/30">
      <div className="flex items-center gap-x-2">
        <Logo />
        <MobileSidebar>
          <Sidebar />
        </MobileSidebar>
        <p className="text-white max-sm:hidden">لوحة تحكم ZOMA</p>
      </div>
      <div className="flex items-center gap-x-4">
        <CreateButton />
        <ClerkUserButton avatarSize={30} />
      </div>
    </nav>
  );
};

export default Navbar;
