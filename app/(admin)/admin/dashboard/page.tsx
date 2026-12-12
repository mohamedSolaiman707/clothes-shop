import { redirect } from "next/navigation";

// Admin analytics phase: the dashboard IS the admin home (/admin).
// This stub route from the template now redirects there so old
// bookmarks keep working.
export default function DashboardPage() {
  redirect("/admin");
}
