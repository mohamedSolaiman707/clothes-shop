import Link from "next/link";
import {
  Baby,
  Clock,
  Gift,
  MapPin,
  MessageCircle,
  ShieldCheck,
  Tag,
} from "lucide-react";

import KidsHeroAgeForm from "./kids-hero-age-form";
import { ZomaLetters, ZomaMascot } from "@/components/zoma-brand";
import {
  ZOMA_ADDRESS,
  ZOMA_AGE_CHIPS,
  ZOMA_CATEGORY_ENTRIES,
  ZOMA_HERO_HEADLINE,
  ZOMA_HERO_SUB,
  ZOMA_HOURS,
  ZOMA_PHONE_DISPLAY,
  ZOMA_SLOGAN,
  ZOMA_WHATSAPP_NUMBER,
} from "@/lib/zoma-preset";

// ZOMA live homepage sections. Rendered ONLY when
// store_theme=zoma (the default/only storefront); the generic
// kids fallback homepage is separate. Facts (branch, phone, hours, age range) come from the
// brand's public Facebook page; the demo banner above the header keeps
// the concept honest.

const AGE_CHIP_STYLES = [
  "bg-[#FDE8EF] text-[#8A3B57]",
  "bg-[#E3F2E9] text-[#178A50]",
  "bg-[#E1F0FA] text-[#2C5F7C]",
  "bg-[#FFF3D6] text-[#8A6414]",
  "bg-[#EFE7FA] text-[#5B4A8A]",
];

type CategoryIconName =
  | "newborn"
  | "girls"
  | "boys"
  | "stroller"
  | "bottle"
  | "bag"
  | "gift"
  | "all";

const CATEGORY_PRESENTATION: {
  icon: CategoryIconName;
  card: string;
  badge: string;
  accent: string;
}[] = [
  {
    icon: "newborn",
    card: "from-[#FFF0F5] via-[#FDE3EC] to-[#F9CFDD]",
    badge: "bg-white/85 text-[#C24B72]",
    accent: "bg-[#F4A9C0]/50",
  },
  {
    icon: "girls",
    card: "from-[#FFF3F8] via-[#FCE0EE] to-[#F7C7DC]",
    badge: "bg-white/85 text-[#B94D7B]",
    accent: "bg-[#EF9FBE]/45",
  },
  {
    icon: "boys",
    card: "from-[#EEF7FD] via-[#DCEFFA] to-[#BCDDF3]",
    badge: "bg-white/85 text-[#2C6B91]",
    accent: "bg-[#8FC7E8]/45",
  },
  {
    icon: "stroller",
    card: "from-[#EFF9F2] via-[#DDF1E5] to-[#BEE3CF]",
    badge: "bg-white/85 text-[#178A50]",
    accent: "bg-[#83C9A3]/45",
  },
  {
    icon: "bottle",
    card: "from-[#FFFAEA] via-[#FFF0C9] to-[#F8DFA0]",
    badge: "bg-white/85 text-[#9A6B12]",
    accent: "bg-[#F0C76E]/45",
  },
  {
    icon: "bag",
    card: "from-[#F7F2FF] via-[#EADFFB] to-[#D7C3F5]",
    badge: "bg-white/85 text-[#6D519E]",
    accent: "bg-[#B99AE3]/45",
  },
  {
    icon: "gift",
    card: "from-[#FFF1F1] via-[#FFE0DE] to-[#F8C3C0]",
    badge: "bg-white/85 text-[#B64A45]",
    accent: "bg-[#EE9B96]/45",
  },
  {
    icon: "all",
    card: "from-[#EAF6F1] via-[#D5EEE3] to-[#AEDCC8]",
    badge: "bg-white/90 text-[#147A4A]",
    accent: "bg-[#67B98F]/45",
  },
];

function CategoryIcon({ name }: { name: CategoryIconName }) {
  const common = {
    viewBox: "0 0 48 48",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2.6,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className: "h-7 w-7 sm:h-8 sm:w-8",
    "aria-hidden": true,
    focusable: false,
  };

  switch (name) {
    case "newborn":
      return (
        <svg {...common}>
          <circle cx="24" cy="17" r="8" />
          <path d="M17 14c2-4 6-5 9-3M14 39c1-8 5-12 10-12s9 4 10 12M18 34h12" />
          <path d="M21 18h.01M27 18h.01" strokeWidth="3.4" />
        </svg>
      );
    case "girls":
      return (
        <svg {...common}>
          <path d="M18 8h12l-2 10 7 18H13l7-18-2-10Z" />
          <path d="M18 8c1 3 3 4 6 4s5-1 6-4M19 25h10M17 36c2-2 4-2 7 0s5 2 7 0" />
        </svg>
      );
    case "boys":
      return (
        <svg {...common}>
          <path d="M17 9 8 15l5 8 4-2v17h14V21l4 2 5-8-9-6c-1 3-4 5-7 5s-6-2-7-5Z" />
          <path d="M17 38h14" />
        </svg>
      );
    case "stroller":
      return (
        <svg {...common}>
          <path d="M10 10h5l4 20h17l5-16H19" />
          <path d="M18 30l-3 6M34 30l3 6" />
          <circle cx="17" cy="39" r="3" />
          <circle cx="35" cy="39" r="3" />
          <path d="M24 20c3-5 8-7 13-6" />
        </svg>
      );
    case "bottle":
      return (
        <svg {...common}>
          <path d="M20 7c0-2 8-2 8 0l-1 6H21l-1-6Z" />
          <path d="M18 15h12l2 5v16a5 5 0 0 1-5 5h-6a5 5 0 0 1-5-5V20l2-5Z" />
          <path d="M16 26h16M21 32h6M21 37h4" />
        </svg>
      );
    case "bag":
      return (
        <svg {...common}>
          <path d="M12 17h24l-2 22H14l-2-22Z" />
          <path d="M18 17v-3a6 6 0 0 1 12 0v3M17 27h14M20 33h8" />
        </svg>
      );
    case "gift":
      return (
        <svg {...common}>
          <path d="M9 20h30v19H9zM7 13h34v7H7zM24 13v26" />
          <path d="M24 13c-7 0-9-8-4-9 4-1 5 5 4 9Zm0 0c7 0 9-8 4-9-4-1-5 5-4 9Z" />
        </svg>
      );
    case "all":
      return (
        <svg {...common}>
          <rect x="9" y="9" width="13" height="13" rx="4" />
          <rect x="26" y="9" width="13" height="13" rx="4" />
          <rect x="9" y="26" width="13" height="13" rx="4" />
          <path d="M32.5 27v11M27 32.5h11" />
        </svg>
      );
  }
}

export function ZomaHero() {
  return (
    <section className="mx-auto max-w-7xl px-4 pt-6 lg:pt-10">
      <div className="rounded-[2rem] bg-[#E3F2E9] px-5 py-7 text-center shadow-hard sm:px-8 lg:py-10">
        <div className="flex items-center justify-center gap-3">
          <ZomaMascot className="h-14 w-14 sm:h-16 sm:w-16" />
          <span className="flex flex-col items-start leading-none">
            <ZomaLetters className="text-4xl sm:text-5xl" />
            <span
              dir="ltr"
              className="mt-1 text-xs font-extrabold tracking-wide text-brand-dark sm:text-sm"
            >
              {ZOMA_SLOGAN}
            </span>
          </span>
        </div>
        <h1 className="mx-auto mt-5 max-w-2xl text-2xl font-extrabold leading-snug lg:text-4xl">
          {ZOMA_HERO_HEADLINE}
        </h1>
        <p className="mx-auto mt-3 max-w-xl font-semibold leading-relaxed text-neutral-600">
          {ZOMA_HERO_SUB}
        </p>
        <p className="mx-auto mt-3 flex w-fit items-center gap-2 rounded-full bg-white px-3 py-1 text-sm font-extrabold text-brand-dark">
          <Baby size={16} aria-hidden />
          مش عارفة مقاس طفلك؟ قوليلنا عمره وطوله وإحنا نرشح لك
        </p>
        <KidsHeroAgeForm />
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {ZOMA_AGE_CHIPS.map((chip, i) => (
            <Link
              key={chip.id}
              href={`/shop?age=${chip.id}`}
              className={`flex min-h-11 items-center rounded-full px-4 py-2 font-extrabold shadow-hard transition hover:brightness-95 ${AGE_CHIP_STYLES[i % AGE_CHIP_STYLES.length]}`}
            >
              {chip.label}
            </Link>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          <Link
            href="/shop?gender=girls"
            className="flex min-h-11 items-center rounded-full bg-[#F8C8D8] px-5 py-2 font-extrabold text-[#8A3B57] shadow-hard transition hover:brightness-95"
          >
            بناتي
          </Link>
          <Link
            href="/shop?gender=boys"
            className="flex min-h-11 items-center rounded-full bg-[#BFE0F2] px-5 py-2 font-extrabold text-[#2C5F7C] shadow-hard transition hover:brightness-95"
          >
            ولادي
          </Link>
        </div>
      </div>
    </section>
  );
}

export function ZomaCategoryEntries() {
  const entries = [
    ...ZOMA_CATEGORY_ENTRIES,
    { label: "كل المنتجات", href: "/shop", hint: "شوفي الكولكشن كله" },
  ];

  return (
    <section
      aria-labelledby="zoma-categories-title"
      className="mx-auto max-w-7xl px-4 pt-8 lg:pt-12"
    >
      <div className="flex items-end justify-between gap-4">
        <h2
          id="zoma-categories-title"
          className="text-xl font-extrabold lg:text-2xl"
        >
          تسوّقي حسب احتياجك
          <span className="mt-1.5 block h-1.5 w-12 rounded-full bg-brand lg:mt-2 lg:w-16" />
        </h2>
        <Link
          href="/shop"
          className="hidden min-h-11 shrink-0 items-center rounded-full px-3 font-extrabold text-brand-dark underline-offset-4 transition hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 sm:flex"
        >
          عرض الكل
        </Link>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {entries.map((entry, i) => {
          const presentation =
            CATEGORY_PRESENTATION[i % CATEGORY_PRESENTATION.length];
          return (
            <Link
              key={entry.label}
              href={entry.href}
              aria-label={`${entry.label} — ${entry.hint}`}
              className={`group relative flex min-h-32 overflow-hidden rounded-[1.75rem] bg-gradient-to-br p-4 shadow-hard transition duration-300 hover:-translate-y-1 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 motion-reduce:transform-none motion-reduce:transition-none sm:min-h-36 sm:p-5 ${presentation.card}`}
            >
              <span
                aria-hidden
                className={`absolute -left-8 -top-10 h-28 w-28 rounded-full blur-[1px] transition duration-300 group-hover:scale-110 motion-reduce:transform-none ${presentation.accent}`}
              />
              <span
                aria-hidden
                className="absolute -bottom-12 left-8 h-24 w-24 rounded-full bg-white/35"
              />
              <span className="relative flex w-full flex-col items-start">
                <span
                  className={`flex h-12 w-12 items-center justify-center rounded-2xl shadow-sm ring-1 ring-white/70 transition duration-300 group-hover:-rotate-3 group-hover:scale-105 motion-reduce:transform-none sm:h-14 sm:w-14 ${presentation.badge}`}
                >
                  <CategoryIcon name={presentation.icon} />
                </span>
                <span className="mt-3 text-base font-extrabold leading-snug text-[#23404D] sm:text-lg">
                  {entry.label}
                </span>
                <span className="mt-1 text-xs font-semibold leading-relaxed text-[#526B76] sm:text-sm">
                  {entry.hint}
                </span>
                <span
                  aria-hidden
                  className="mt-auto flex h-8 w-8 translate-y-1 items-center justify-center self-end rounded-full bg-white/80 text-lg font-extrabold text-brand-dark shadow-sm transition duration-300 group-hover:-translate-x-1 group-hover:bg-white motion-reduce:transform-none"
                >
                  ←
                </span>
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

export function ZomaTrustStrip() {
  const items = [
    { icon: Tag, label: "الأسعار واضحة على كل قطعة" },
    { icon: Baby, label: "من حديثي الولادة لحد 3 سنين" },
    { icon: ShieldCheck, label: "الدفع عند الاستلام" },
    { icon: Gift, label: "تغليف هدية وكارت إهداء" },
  ];
  return (
    <section className="mx-auto max-w-7xl px-4 py-6">
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {items.map(({ icon: Icon, label }) => (
          <li
            key={label}
            className="flex items-center gap-2 rounded-3xl bg-white px-4 py-3 font-extrabold shadow-hard"
          >
            <Icon size={20} className="shrink-0 text-brand-dark" aria-hidden />
            <span className="text-sm sm:text-base">{label}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ZomaBranchSection() {
  return (
    <section className="mx-auto max-w-7xl px-4 py-8 lg:py-12">
      <div className="flex flex-col items-center gap-3 rounded-[2rem] bg-white px-5 py-8 text-center shadow-hard sm:px-8">
        <ZomaMascot className="h-14 w-14" />
        <h2 className="text-xl font-extrabold lg:text-2xl">
          زورينا في الفرع
        </h2>
        <p className="flex max-w-xl items-start justify-center gap-2 font-semibold leading-relaxed text-neutral-600">
          <MapPin size={18} className="mt-1 shrink-0 text-brand-dark" aria-hidden />
          {ZOMA_ADDRESS}
        </p>
        <p className="flex items-center gap-2 font-bold text-neutral-600">
          <Clock size={18} className="text-brand-dark" aria-hidden />
          {ZOMA_HOURS}
        </p>
        <a
          href={`https://wa.me/${ZOMA_WHATSAPP_NUMBER}`}
          target="_blank"
          rel="noreferrer"
          className="mt-1 flex min-h-11 items-center gap-2 rounded-full bg-brand px-6 py-2.5 font-extrabold text-white shadow-hard-brand transition hover:brightness-95"
        >
          <MessageCircle size={18} aria-hidden />
          واتساب الفرع
          <span dir="ltr">{ZOMA_PHONE_DISPLAY}</span>
        </a>
      </div>
    </section>
  );
}
