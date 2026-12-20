// Account-tab phase (Mo 2026-12-20): «حسابي» is the one home for
// everything user-related on mobile — profile, orders, favorites,
// saved address, tracking, help and sign-out — so the drawer stays
// pure shopping navigation with no account section.
export type AccountLink = {
  href: string;
  label: string;
  hint: string;
  chip: string;
};

export const ACCOUNT_MAIN_LINKS: AccountLink[] = [
  { href: "/my-orders", label: "طلباتي", hint: "حالة طلباتك وتفاصيلها", chip: "bg-[#DCEEFF] text-[#2563EB]" },
  { href: "/favorites", label: "المفضلة", hint: "القطع اللي عجبتك", chip: "bg-[#FFE3EC] text-[#D6336C]" },
  { href: "/track", label: "تتبع طلبك", hint: "طلباتك على الجهاز ده", chip: "bg-[#D9F2E3] text-[#178A50]" },
  { href: "#saved-address", label: "بياناتي", hint: "عنوان التوصيل المحفوظ", chip: "bg-[#FFF1D6] text-[#B7791F]" },
];

export const ACCOUNT_HELP_LINKS: AccountLink[] = [
  { href: "/shipping", label: "سياسة الشحن", hint: "المحافظات والمدة والتكلفة", chip: "bg-[#DCEEFF] text-[#2563EB]" },
  { href: "/returns", label: "الاسترجاع والاستبدال", hint: "تبديل المقاس والمرتجعات", chip: "bg-[#FFE3EC] text-[#D6336C]" },
  { href: "/privacy", label: "سياسة الخصوصية", hint: "بياناتك بتتستخدم إزاي", chip: "bg-[#D9F2E3] text-[#178A50]" },
  { href: "/terms", label: "الشروط والأحكام", hint: "قواعد الشراء من المتجر", chip: "bg-[#FFF1D6] text-[#B7791F]" },
  { href: "/contact", label: "تواصل معنا", hint: "الفرع ومواعيد العمل", chip: "bg-[#E7E3FF] text-[#6D28D9]" },
  { href: "/about", label: "من نحن", hint: "حكاية ZOMA وفرع طنطا", chip: "bg-[#FFE8D6] text-[#C05621]" },
];
