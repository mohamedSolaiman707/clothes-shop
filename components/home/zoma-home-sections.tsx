import Image from "next/image";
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
import ZomaMobileHero from "./zoma-mobile-hero";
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

const CATEGORY_PHOTOS: { src: string; alt: string }[] = [
  { src: "/images/categories/newborn.jpg", alt: "طفل حديث الولادة نايم بهدوء" },
  { src: "/images/categories/girls.jpg", alt: "طفلة بفستان باستيل في سلة ناعمة" },
  { src: "/images/categories/boys.jpg", alt: "طفل صغير بملابس بيضاء" },
  { src: "/images/categories/strollers.jpg", alt: "طفلة في عربية أطفال مع لعبة" },
  { src: "/images/categories/feeding.jpg", alt: "طفلة بتشرب من ببرونة" },
  { src: "/images/categories/bags-blankets.jpg", alt: "بطاطين أطفال ناعمة ولعبة فيل" },
  { src: "/images/categories/gifts.jpg", alt: "علبة هدية فيها ملابس بيبي وردية" },
  { src: "/images/categories/all.jpg", alt: "تشكيلة ملابس أطفال ناعمة" },
];

export function ZomaHero() {
  return (
    <>
      <ZomaMobileHero />
      <section className="mx-auto hidden max-w-7xl px-4 pt-6 md:block lg:pt-10">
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
    </>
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
      className="mx-auto max-w-6xl px-4 pt-8 lg:pt-12"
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

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        {entries.map((entry, i) => {
          const photo = CATEGORY_PHOTOS[i % CATEGORY_PHOTOS.length];
          return (
            <Link
              key={entry.label}
              href={entry.href}
              aria-label={`${entry.label} — ${entry.hint}`}
              className="zoma-category-card group block overflow-hidden rounded-[18px] bg-white shadow-hard transition duration-300 hover:-translate-y-1 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 motion-reduce:transform-none motion-reduce:transition-none"
            >
              <span className="relative block h-28 overflow-hidden bg-[#F7EFE6] sm:h-36 lg:h-40">
                <Image
                  src={photo.src}
                  alt={photo.alt}
                  fill
                  loading="lazy"
                  sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                  className="object-cover transition duration-500 group-hover:scale-105 motion-reduce:transform-none motion-reduce:transition-none"
                />
              </span>
              <span className="flex items-start justify-between gap-2 p-3">
                <span className="min-w-0">
                  <span className="block text-sm font-extrabold leading-snug text-[#23404D] sm:text-base">
                    {entry.label}
                  </span>
                  <span className="mt-0.5 block text-xs font-semibold leading-relaxed text-[#526B76]">
                    {entry.hint}
                  </span>
                </span>
                <span
                  aria-hidden
                  className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#E3F2E9] text-base font-extrabold text-brand-dark transition duration-300 group-hover:-translate-x-1 motion-reduce:transform-none"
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
