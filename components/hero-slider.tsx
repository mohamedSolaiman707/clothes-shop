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
// viewport width (full-bleed, object-cover). Desktop (lg+) keeps the
// tall 84vh hero; below lg the hero is aspect-driven (4:3) so wide
// billboard photos are shown almost uncropped instead of being
// zoomed into their centre, and object-position favours faces.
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
  // Pause sources are tracked separately so no single stuck flag can
  // suspend autoplay forever (see the audit notes below).
  const [hovering, setHovering] = useState(false);
  const [touching, setTouching] = useState(false);
  const [pageVisible, setPageVisible] = useState(true);
  const touchStartX = useRef<number | null>(null);
  // Timestamp of the last touch release — used to ignore the synthetic
  // mouse events browsers fire right after a tap/swipe.
  const lastTouchAt = useRef(0);
  const count = slides.length;
  const multiple = count > 1;
  const paused = hovering || touching || !pageVisible;

  const goTo = (i: number) => setIndex(((i % count) + count) % count);
  const next = () => goTo(index + 1);
  const prev = () => goTo(index - 1);

  // Pause while the tab is hidden; always resume when it comes back.
  useEffect(() => {
    const onVisibility = () => setPageVisible(!document.hidden);
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  // Auto-advance. A timeout keyed on `index` (not a bare interval) so
  // every slide change — automatic or manual via arrows/dots/swipe —
  // restarts a full HERO_AUTOPLAY_MS countdown instead of letting the
  // next automatic advance fire a split second after a manual one.
  // The old single `paused` boolean could get stuck on: a touch that
  // turned into a page scroll ends with `touchcancel`, never
  // `touchend`, so the flag was never cleared and rotation died until
  // remount; likewise the synthetic `mouseenter` fired after a tap set
  // the hover pause with no `mouseleave` ever coming on touch devices.
  useEffect(() => {
    if (!multiple || paused) return;
    const timer = setTimeout(() => {
      setIndex((current) => (current + 1) % count);
    }, HERO_AUTOPLAY_MS);
    return () => clearTimeout(timer);
  }, [multiple, paused, count, index]);

  // Hover pause — but ignore the synthetic mouseenter that follows a
  // touch within the same gesture window, or touch users would leave
  // the slider paused forever (no mouseleave exists on touch screens).
  const onMouseEnter = () => {
    if (Date.now() - lastTouchAt.current < 800) return;
    setHovering(true);
  };

  // Touch: pause while holding, and treat a horizontal swipe as navigation.
  const onTouchStart = (e: React.TouchEvent) => {
    setTouching(true);
    touchStartX.current = e.touches[0].clientX;
  };
  const releaseTouch = () => {
    touchStartX.current = null;
    lastTouchAt.current = Date.now();
    setTouching(false);
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current !== null && multiple) {
      const delta = e.changedTouches[0].clientX - touchStartX.current;
      // In RTL a swipe left moves forward, a swipe right goes back.
      if (delta <= -40) next();
      else if (delta >= 40) prev();
    }
    releaseTouch();
  };
  // A touch that becomes a page scroll is cancelled by the browser —
  // it must release the pause exactly like a normal touch end.
  const onTouchCancel = () => releaseTouch();

  const active = slides[index];
  const headline = active?.label?.trim() ? active.label : STORE_NAME;

  return (
    <section
      aria-roledescription="carousel"
      aria-label="عروض المتجر"
      className="relative w-full overflow-hidden border-b-2 border-ink bg-ink aspect-[4/3] lg:aspect-auto lg:h-[84vh] lg:max-h-[720px]"
      onMouseEnter={onMouseEnter}
      onMouseLeave={() => setHovering(false)}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      onTouchCancel={onTouchCancel}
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
            quality={70}
            className="object-cover object-[center_25%] lg:object-center"
          />
        </div>
      ))}

      {/* Readability scrim over any image, kept in the streetwear palette.
          Header-categories phase: the bottom of the frame is now much
          darker because the text block lives there (see below), so copy
          reads cleanly over any banner — person or flat-lay — while the
          top of the frame stays almost clear for the subject's face. */}
      <div className="absolute inset-0 z-20 pointer-events-none bg-gradient-to-t from-ink/95 via-ink/55 via-45% to-ink/5" />

      {/* Per-slide overlay: billboard label (or the store name), the brand
          tagline and the shop CTA. Keyed by index so it re-animates on
          every slide change. Anchored to the BOTTOM of the frame (above
          the dots) instead of the centre: banner subjects occupy the
          upper/side area, so centred copy landed on the model's face.
          Bottom-anchored copy + the stronger bottom scrim keeps the
          headline off the subject and readable on every banner type. */}
      <div
        key={index}
        className="absolute inset-0 z-30 flex flex-col justify-end items-center text-center gap-y-2.5 sm:gap-y-5 px-4 pb-14 sm:pb-16 lg:pb-20 animate-hero-text"
      >
        <span className="bg-brand text-white text-xs sm:text-sm font-black px-3 py-1 border-2 border-ink -rotate-2">
          تشكيلة جديدة
        </span>
        <h1 className="font-black text-paper text-3xl sm:text-5xl lg:text-6xl leading-tight drop-shadow-[4px_4px_0_rgba(10,10,10,0.9)]">
          {headline}
        </h1>
        <p className="text-paper font-bold text-sm sm:text-lg drop-shadow-[2px_2px_0_rgba(10,10,10,0.9)]">
          {STORE_TAGLINE}
        </p>
        <Link
          href="/shop"
          className="bg-brand text-white font-extrabold text-sm sm:text-base px-6 py-2.5 sm:px-8 sm:py-3 border-2 border-ink shadow-hard hover:bg-ink hover:text-paper transition"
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

          <div className="absolute bottom-4 sm:bottom-5 inset-x-0 z-40 flex justify-center gap-2">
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
