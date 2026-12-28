import Link from "next/link";
import { ClerkUserProfile } from "@/components/clerk-islands";

import FitCalibrationPanel from "./_components/fit-calibration-panel";
import AiPanelToggle from "./_components/ai-panel-toggle";
import StoreThemePanel from "./_components/store-theme-panel";
import BostaPanel from "./_components/bosta-panel";

// Hardening Group C: one settings hub — every store setting is
// reachable from here (shipping + exchange days live on the shipping
// screen; fit calibration and the AI panel are anchored below).
const settingLinks = [
  {
    href: "/admin/shipping",
    title: "الشحن والمحافظات",
    hint: "أسعار الشحن لكل محافظة، الشحن المجاني، وأيام استبدال المقاس",
  },
  {
    href: "#store-theme",
    title: "هوية المتجر",
    hint: "ZOMA هي هوية المتجر الافتراضية والوحيدة، وإعدادات تغليف هدية المولود",
  },
  {
    href: "#bosta",
    title: "ربط Bosta للشحن",
    hint: "إنشاء شحنات Bosta من الطلبات المؤكدة وتحديث حالتها تلقائيًا",
  },
  {
    href: "#fit-calibration",
    title: "معايرة المقاسات",
    hint: "«بيلبس لحد كام كيلو» لكل مقاس — أساس توصية المقاس في المتجر",
  },
  {
    href: "#ai-panel",
    title: "لوحة صور الموديل بالذكاء الاصطناعي",
    hint: "مقفولة افتراضيًا لأنها خدمة مدفوعة — شغّلها بس لما تحتاجها",
  },
  {
    href: "/admin/coupons",
    title: "كوبونات الخصم",
    hint: "إنشاء وإيقاف أكواد الخصم وحدود استخدامها",
  },
];

const SettingsPage = () => {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col items-center gap-6 px-4 pb-8 pt-5">
      <nav aria-label="روابط الإعدادات" className="w-full">
        <h1 className="mb-3 text-lg font-bold">الإعدادات</h1>
        <ul className="grid gap-2 sm:grid-cols-2">
          {settingLinks.map((link) => (
            <li key={link.href}>
              <Link
                href={link.href}
                className="block rounded-md border p-3 transition hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="font-semibold">{link.title}</span>
                <span className="mt-1 block text-sm text-neutral-500">
                  {link.hint}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {/* Fit-simple: brand size calibration first — it powers the
          storefront size recommendation for every product. */}
      <section id="store-theme" className="w-full scroll-mt-20">
        <StoreThemePanel />
      </section>
      <section id="bosta" className="w-full scroll-mt-20">
        <BostaPanel />
      </section>
      <section id="fit-calibration" className="w-full scroll-mt-20">
        <FitCalibrationPanel />
      </section>
      <section id="ai-panel" className="w-full scroll-mt-20">
        <AiPanelToggle />
      </section>
      <ClerkUserProfile />
    </div>
  );
};

export default SettingsPage;
