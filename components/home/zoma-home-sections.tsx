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

// ZOMA brand-demo homepage sections. Rendered ONLY when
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

const CATEGORY_STYLES = [
  "bg-[#FDE8EF]",
  "bg-[#FCE7F1]",
  "bg-[#E1F0FA]",
  "bg-[#E3F2E9]",
  "bg-[#FFF3D6]",
  "bg-[#EFE7FA]",
  "bg-[#FDE8EF]",
];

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
  return (
    <section className="mx-auto max-w-7xl px-4 pt-8 lg:pt-12">
      <h2 className="text-xl font-extrabold lg:text-2xl">
        تسوّقي حسب احتياجك
        <span className="mt-1.5 block h-1.5 w-12 bg-brand lg:mt-2 lg:w-16" />
      </h2>
      <div className="mt-5 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {ZOMA_CATEGORY_ENTRIES.map((entry, i) => (
          <Link
            key={entry.label}
            href={entry.href}
            className={`flex min-h-24 flex-col justify-center gap-1 rounded-3xl px-4 py-4 shadow-hard transition hover:brightness-95 ${CATEGORY_STYLES[i % CATEGORY_STYLES.length]}`}
          >
            <span className="flex items-center gap-2 font-extrabold">
              {entry.label === "هدايا" ? (
                <Gift size={18} className="text-brand-dark" aria-hidden />
              ) : null}
              {entry.label}
            </span>
            <span className="text-sm font-semibold text-neutral-600">
              {entry.hint}
            </span>
          </Link>
        ))}
        <a
          href={`https://wa.me/${ZOMA_WHATSAPP_NUMBER}`}
          target="_blank"
          rel="noreferrer"
          className="flex min-h-24 flex-col justify-center gap-1 rounded-3xl bg-[#23404D] px-4 py-4 text-white shadow-hard transition hover:brightness-110"
        >
          <span className="flex items-center gap-2 font-extrabold">
            <MessageCircle size={18} aria-hidden />
            اسألي الفرع واتساب
          </span>
          <span dir="ltr" className="text-start text-sm font-bold text-white/80">
            {ZOMA_PHONE_DISPLAY}
          </span>
        </a>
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
