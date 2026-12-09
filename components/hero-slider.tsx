"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { STORE_NAME, STORE_TAGLINE } from "@/lib/brand";
import { Billboard } from "@/types";

// Hero slider phase: the homepage hero is driven by the billboards the
// admin manages in لوحة التحكم ← البانرات (/admin/billboards) — every
// billboard becomes one slide, in creation order. Slides span the full
// viewport width on desktop and mobile (full-bleed, object-cover).
//
// Auto-advance interval in milliseconds — change this single number to
// make the rotation faster or slower.
export const HERO_AUTOPLAY_MS = 5000;

// Same S3 base the rest of the storefront uses for billboard images.
const S3_BASE_URL =
  "https://mo-clothes-shop-images.s3.eu-north-1.amazonaws.com";

const slideSrc = (imageURL: string) =>
  imageURL.startsWith("http") ? imageURL : `${S3_BASE_URL}/${imageURL}`;

const HeroSlider = ({ slides }: { slides: Billboard[] }) => {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const count = slides.length;
  const multiple = count > 1;

  const goTo = (i: number) => setIndex(((i % count) + count) % count);
  const next = () => goTo(index + 1);
  const prev = () => goTo(index - 1);

  // Auto-advance; frozen while the visitor hovers or holds a touch.
  useEffect(() => {
    if (!multiple || paused) return;
    const timer = setInterval(() => {
      setIndex((current) => (current + 1) % count);
    }, HERO_AUTOPLAY_MS);
    return () => clearInterval(timer);
  }, [multiple, paused, count]);

  // Touch: pause while holding, and treat a horizontal swipe as navigation.
  const onTouchStart = (e: React.TouchEvent) => {
    setPaused(true);
    touchStartX.current = e.touches[0].clientX;
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current !== null && multiple) {
      const delta = e.changedTouches[0].clientX - touchStartX.current;
      // In RTL a swipe left moves forward, a swipe right goes back.
      if (delta <= -40) next();
      else if (delta >= 40) prev();
    }
    touchStartX.current = null;
    setPaused(false);
  };

  const active = slides[index];
  const headline = active?.label?.trim() ? active.label : STORE_NAME;

  return (
    <section
      aria-roledescription="carousel"
      aria-label="عروض المتجر"
      className="relative w-full overflow-hidden border-b-2 border-ink bg-ink h-[74svh] min-h-[440px] max-h-[620px] md:h-[84vh] md:max-h-[720px]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      {slides.map((slide, i) => (
        <div
          key={slide.id}
          aria-hidden={i !== index}
          className={`absolute inset-0 transition-opacity duration-700 ease-out ${
            i === index ? "opacity-100 z-10" : "opacity-0 z-0"
          }`}
        >
          <Image
            src={slideSrc(slide.imageURL)}
            alt={slide.label || STORE_NAME}
            fill
            priority={i === 0}
            sizes="100vw"
            className="object-cover"
          />
        </div>
      ))}

      {/* Readability scrim over any image, kept in the streetwear palette. */}
      <div className="absolute inset-0 z-20 pointer-events-none bg-gradient-to-t from-ink/85 via-ink/30 to-ink/20" />

      {/* Per-slide overlay: billboard label (or the store name), the brand
          tagline and the shop CTA. Keyed by index so it re-animates on
          every slide change. */}
      <div
        key={index}
        className="absolute inset-0 z-30 flex flex-col justify-center items-center text-center gap-y-5 sm:gap-y-6 px-4 animate-hero-text"
      >
        <span className="bg-brand text-white text-xs sm:text-sm font-black px-3 py-1 border-2 border-ink -rotate-2">
          تشكيلة جديدة
        </span>
        <h1 className="font-black text-paper text-4xl sm:text-6xl lg:text-7xl leading-tight drop-shadow-[4px_4px_0_rgba(10,10,10,0.9)]">
          {headline}
        </h1>
        <p className="text-paper font-bold text-base sm:text-xl">
          {STORE_TAGLINE}
        </p>
        <Link
          href="/shop"
          className="bg-brand text-white font-black text-base sm:text-lg px-8 py-3 border-2 border-ink shadow-hard hover:bg-ink hover:text-paper transition"
        >
          تسوّق الآن
        </Link>
      </div>

      {multiple && (
        <>
          {/* RTL-native arrows: next sits on the left pointing left,
              previous on the right pointing right. */}
          <button
            type="button"
            onClick={next}
            aria-label="الشريحة التالية"
            className="hidden sm:flex absolute left-4 lg:left-6 top-1/2 -translate-y-1/2 z-40 h-11 w-11 items-center justify-center bg-paper text-ink border-2 border-ink shadow-hard hover:bg-brand hover:text-white transition"
          >
            <ChevronLeft size={22} strokeWidth={2.6} />
          </button>
          <button
            type="button"
            onClick={prev}
            aria-label="الشريحة السابقة"
            className="hidden sm:flex absolute right-4 lg:right-6 top-1/2 -translate-y-1/2 z-40 h-11 w-11 items-center justify-center bg-paper text-ink border-2 border-ink shadow-hard hover:bg-brand hover:text-white transition"
          >
            <ChevronRight size={22} strokeWidth={2.6} />
          </button>

          <div className="absolute bottom-5 inset-x-0 z-40 flex justify-center gap-2">
            {slides.map((slide, i) => (
              <button
                key={slide.id}
                type="button"
                onClick={() => goTo(i)}
                aria-label={`الانتقال إلى الشريحة ${i + 1}`}
                aria-current={i === index}
                className={`h-3 border-2 border-ink transition-all duration-300 ${
                  i === index ? "w-9 bg-brand" : "w-3 bg-paper/90 hover:bg-paper"
                }`}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
};

export default HeroSlider;
