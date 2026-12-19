"use client";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { MapPin, ShieldCheck, Tag } from "lucide-react";
import { resolveImageUrl } from "@/lib/images";
import type { HeroSlide } from "@/lib/hero-carousel";

export const HERO_CAROUSEL_AUTOPLAY_MS = 4000;

export default function ZomaHeroCarousel({ slides, variant = "mobile" }: { slides: HeroSlide[]; variant?: "mobile" | "desktop" }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [visible, setVisible] = useState(true);
  const [reduced, setReduced] = useState(false);
  const touchX = useRef<number | null>(null);
  const count = slides.length;
  const multiple = count > 1;
  const go = (i: number) => setIndex(((i % count) + count) % count);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(mq.matches); sync(); mq.addEventListener?.("change", sync);
    const vis = () => setVisible(!document.hidden); vis(); document.addEventListener("visibilitychange", vis);
    return () => { mq.removeEventListener?.("change", sync); document.removeEventListener("visibilitychange", vis); };
  }, []);
  useEffect(() => {
    if (!multiple || paused || !visible || reduced) return;
    const t = setTimeout(() => setIndex((v) => (v + 1) % count), HERO_CAROUSEL_AUTOPLAY_MS);
    return () => clearTimeout(t);
  }, [multiple, paused, visible, reduced, count, index]);

  if (!count) return null;
  const active = slides[index] ?? slides[0];
  const desktop = variant === "desktop";
  return (
    <section aria-roledescription="carousel" aria-label="عروض ZOMA"
      className={`relative w-full overflow-hidden bg-[#DDEEE5] ${desktop ? "h-[32rem] rounded-[2rem] shadow-hard" : "h-[25rem]"}`}
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}
      onTouchStart={(e) => { setPaused(true); touchX.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => { const x = touchX.current; touchX.current = null; setPaused(false); if (x !== null && multiple) { const d = e.changedTouches[0].clientX - x; if (d <= -40) go(index + 1); else if (d >= 40) go(index - 1); } }}
      onTouchCancel={() => { touchX.current = null; setPaused(false); }}>
      {slides.map((slide, i) => {
        const src = slide.imageURL.startsWith("/") ? slide.imageURL : resolveImageUrl(slide.imageURL);
        return src ? (
          <div key={slide.id} aria-hidden={i !== index} className={`absolute inset-0 transition-opacity duration-700 motion-reduce:transition-none ${i === index ? "z-10 opacity-100" : "z-0 opacity-0"}`}>
            <Image src={src} alt={slide.title} fill priority={i === 0} loading={i === 0 ? undefined : "lazy"} sizes={desktop ? "(max-width:1280px) 100vw, 1280px" : "100vw"} className="h-full w-full object-cover object-center" />
          </div>
        ) : null;
      })}
      <div aria-hidden className="absolute inset-0 z-20 bg-gradient-to-t from-[#173F35]/95 via-[#173F35]/45 to-transparent" />
      <div key={active.id} className={`absolute inset-x-0 bottom-0 z-30 p-4 text-white ${desktop ? "p-10 pb-14" : "pb-12"}`}>
        <p className="w-fit rounded-full bg-white/20 px-3 py-1 text-xs font-extrabold backdrop-blur">من حديثي الولادة لحد 3 سنين</p>
        {desktop ? <h1 className="mt-3 max-w-2xl text-4xl font-extrabold leading-snug">{active.title}</h1> : <h1 className="mt-3 max-w-[19rem] text-[30px] font-extrabold leading-[1.25]">{active.title}</h1>}
        {active.subtitle && <p className={`mt-2 font-semibold leading-relaxed text-white/90 ${desktop ? "max-w-xl text-base" : "max-w-[20rem] text-sm"}`}>{active.subtitle}</p>}
        <Link href={active.ctaHref} className="mt-3 flex min-h-11 w-fit items-center gap-2 rounded-full bg-brand px-6 py-2.5 text-sm font-extrabold text-white shadow-hard-brand transition active:scale-[0.98]">{active.ctaLabel}<span aria-hidden>←</span></Link>
        <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs font-extrabold text-white/95">
          <li className="flex items-center gap-1"><ShieldCheck size={15} aria-hidden /> الدفع عند الاستلام</li>
          <li className="flex items-center gap-1"><Tag size={15} aria-hidden /> أسعار واضحة</li>
          <li className="flex items-center gap-1"><MapPin size={15} aria-hidden /> فرع طنطا</li>
        </ul>
      </div>
      {multiple && <div className="absolute bottom-3 inset-x-0 z-40 flex justify-center gap-1.5" aria-label="شرائح الهيرو">
        {slides.map((slide, i) => <button key={slide.id} type="button" onClick={() => go(i)} aria-label={`الشريحة ${i + 1}`} aria-current={i === index} className={`h-2.5 rounded-full border border-white/80 transition-all motion-reduce:transition-none ${i === index ? "w-7 bg-white" : "w-2.5 bg-white/40"}`} />)}
      </div>}
    </section>
  );
}
