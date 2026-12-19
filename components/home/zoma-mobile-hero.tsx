"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, MapPin, Ruler, Search, ShieldCheck, Tag } from "lucide-react";

import KidsHeroAgeForm from "./kids-hero-age-form";
import { LiveSearchDropdown, useLiveSearch } from "@/components/live-search-suggestions";
import { ZOMA_AGE_CHIPS, ZOMA_HERO_HEADLINE } from "@/lib/zoma-preset";

const AGE_PHOTOS = [
  { src: "/images/categories/newborn.jpg", alt: "طفل حديث الولادة" },
  { src: "/images/categories/feeding.jpg", alt: "طفلة صغيرة" },
  { src: "/images/categories/girls.jpg", alt: "طفلة بفستان باستيل" },
  { src: "/images/categories/boys.jpg", alt: "طفل صغير بملابس بيضاء" },
  { src: "/images/categories/strollers.jpg", alt: "طفلة في عربية أطفال" },
];

// Concept 2 (photo first), mobile only: the mother/baby photo carries
// the first screen, then search + age circles; the size helper stays
// collapsed behind one button instead of a huge form stack.
export default function ZomaMobileHero() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [sizeOpen, setSizeOpen] = useState(false);
  const [searchFocus, setSearchFocus] = useState(false);
  const live = useLiveSearch(query, searchFocus);

  return (
    <section className="md:hidden" aria-label="متجر ZOMA للأطفال والبيبي">
      <div className="relative h-[25rem] w-full overflow-hidden bg-[#DDEEE5]">
        <Image
          src="/images/hero/mother-baby.jpg"
          alt="أم بتحضن طفلها حديث الولادة"
          fill
          priority
          sizes="100vw"
          className="h-full w-full object-cover object-center"
        />
        <div
          aria-hidden
          className="absolute inset-0 bg-gradient-to-t from-[#173F35]/95 via-[#173F35]/45 to-transparent"
        />
        <div className="absolute inset-x-0 bottom-0 p-4 pb-10 text-white">
          <p className="w-fit rounded-full bg-white/20 px-3 py-1 text-xs font-extrabold backdrop-blur">
            من حديثي الولادة لحد 3 سنين
          </p>
          <h1 className="mt-3 max-w-[19rem] text-[30px] font-extrabold leading-[1.25]">
            {ZOMA_HERO_HEADLINE}
          </h1>
          <p className="mt-2 max-w-[20rem] text-sm font-semibold leading-relaxed text-white/90">
            لبس ومستلزمات وعربيات وهدايا، والأسعار واضحة على كل قطعة.
          </p>
          <Link
            href="/shop"
            className="mt-3 flex min-h-11 w-fit items-center gap-2 rounded-full bg-brand px-6 py-2.5 text-sm font-extrabold text-white shadow-hard-brand transition active:scale-[0.98]"
          >
            تسوقي الآن
            <span aria-hidden>←</span>
          </Link>
          <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs font-extrabold text-white/95">
            <li className="flex items-center gap-1">
              <ShieldCheck size={15} aria-hidden /> الدفع عند الاستلام
            </li>
            <li className="flex items-center gap-1">
              <Tag size={15} aria-hidden /> أسعار واضحة
            </li>
            <li className="flex items-center gap-1">
              <MapPin size={15} aria-hidden /> فرع طنطا
            </li>
          </ul>
        </div>
      </div>

      <div className="px-4">
        <form
          role="search"
          className="relative z-10 -mt-6"
          onSubmit={(e) => {
            e.preventDefault();
            const q = query.trim();
            router.push(q ? `/shop?q=${encodeURIComponent(q)}` : "/shop");
          }}
        >
          <label className="sr-only" htmlFor="zoma-mobile-hero-search">
            ابحثي عن منتج
          </label>
          <input
            id="zoma-mobile-hero-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => setSearchFocus(true)}
            onBlur={() => setTimeout(() => setSearchFocus(false), 150)}
            placeholder="ابحثي عن لبس، عربية، هدية…"
            className="min-h-11 w-full rounded-full border border-[#DCE8E1] bg-white py-2.5 pe-12 ps-4 text-sm font-bold shadow-lg outline-none placeholder:text-neutral-400 focus:border-brand"
          />
          {searchFocus && (
            <LiveSearchDropdown items={live.items} loading={live.loading} query={query} onPick={() => setSearchFocus(false)} />
          )}
          <button
            type="submit"
            aria-label="بحث"
            className="absolute end-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-brand text-white"
          >
            <Search size={19} aria-hidden />
          </button>
        </form>

        <div className="mt-4 flex items-end justify-between">
          <h2 className="text-base font-extrabold">تسوّقي حسب العمر</h2>
          <Link href="/shop" className="text-sm font-extrabold text-brand-dark">
            عرض الكل
          </Link>
        </div>
        <div className="no-scrollbar -mx-4 mt-3 flex snap-x gap-3 overflow-x-auto px-4 pb-1">
          {ZOMA_AGE_CHIPS.map((chip, i) => (
            <Link
              key={chip.id}
              href={`/shop?age=${chip.id}`}
              className="w-16 shrink-0 snap-start text-center"
              aria-label={`تسوّقي عمر ${chip.label}`}
            >
              <span className="relative mx-auto block h-16 w-16 overflow-hidden rounded-full border-2 border-white shadow-hard">
                <Image
                  src={AGE_PHOTOS[i % AGE_PHOTOS.length].src}
                  alt={AGE_PHOTOS[i % AGE_PHOTOS.length].alt}
                  fill
                  loading="lazy"
                  sizes="64px"
                  className="object-cover"
                />
              </span>
              <span className="mt-1.5 block text-xs font-extrabold leading-tight">
                {chip.label}
              </span>
            </Link>
          ))}
        </div>

        <button
          type="button"
          aria-expanded={sizeOpen}
          aria-controls="zoma-mobile-size-helper"
          onClick={() => setSizeOpen((v) => !v)}
          className="mt-3 flex min-h-11 w-full items-center justify-between rounded-2xl bg-[#E3F2E9] px-3.5 py-2.5 text-sm text-start font-extrabold text-brand-dark shadow-hard"
        >
          <span className="flex items-center gap-2">
            <Ruler size={19} aria-hidden />
            مش عارفة مقاس طفلك؟ نرشح لك
          </span>
          <ChevronDown
            size={19}
            aria-hidden
            className={`transition ${sizeOpen ? "rotate-180" : ""}`}
          />
        </button>
        {sizeOpen && (
          <div id="zoma-mobile-size-helper">
            <KidsHeroAgeForm idPrefix="zoma-mobile-hero" compact />
          </div>
        )}
      </div>
    </section>
  );
}
