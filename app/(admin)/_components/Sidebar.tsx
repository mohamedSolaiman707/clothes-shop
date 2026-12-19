import NavItem from "./nav-item";

// Admin sidebar scroll fix: the panel used to be `md:fixed h-screen`
// with no overflow, starting below the fixed navbar (h-14) — so it
// overflowed the viewport bottom by the navbar height and the last
// items (إدارة المستخدمين / الإعدادات) were cut off with no way to
// scroll to them. Now the desktop panel is pinned between the navbar
// and the viewport bottom and scrolls independently; on mobile it
// fills the sheet (flex-1 + min-h-0 from the sheet's flex column)
// and scrolls the same way. Main content scroll is untouched.
const Sidebar = () => {
  return (
    <div className="admin-sidebar-scroll relative min-h-0 w-64 flex-1 overflow-y-auto overscroll-contain bg-neutral-800 py-4 font-medium text-xs max-md:w-full md:fixed md:bottom-0 md:top-14 md:block md:flex-none">
      <NavItem />
    </div>
  );
};

export default Sidebar;
