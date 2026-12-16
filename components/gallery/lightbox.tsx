"use client";

// Creative product-display phase (Part 2): fullscreen gallery
// lightbox. Swipe / arrows / thumbnails between slides, pinch +
// double-tap zoom with pan on touch, hover lens + click-to-zoom on
// desktop, product video playable with controls. Closes on backdrop
// tap, the close button or Esc; body scroll is locked while open and
// focus returns to the opener. Arabic aria labels throughout;
// transitions are disabled under prefers-reduced-motion.

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import NextImage from "next/image";
import { ChevronLeft, ChevronRight, Play, X } from "lucide-react";

import { resolveImageUrl } from "@/lib/images";
import { zoomTransform, type GallerySlide } from "@/lib/storefront-display";
import { useZoomPan } from "./use-zoom-pan";
import ProductVideo from "./product-video";

interface LightboxProps {
  slides: GallerySlide[];
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
  alt: string;
  /** URLs that are AI-generated (honesty note inside the lightbox). */
  aiImageUrls?: string[];
  showAiNote?: boolean;
}

const Lightbox: React.FC<LightboxProps> = ({
  slides,
  index,
  onIndexChange,
  onClose,
  alt,
  aiImageUrls = [],
  showAiNote = false,
}) => {
  const count = slides.length;
  const current = slides[Math.min(index, Math.max(count - 1, 0))];
  const isImage = current?.kind === "image";
  const closeRef = useRef<HTMLButtonElement>(null);

  const goTo = (i: number) => onIndexChange(((i % count) + count) % count);
  const next = () => goTo(index + 1);
  const prev = () => goTo(index - 1);

  const { stageRef, zoom, zoomed, animating, handlers, reset } =
    useZoomPan({
      enabled: isImage,
      onSwipeNext: count > 1 ? next : undefined,
      onSwipePrev: count > 1 ? prev : undefined,
    });

  // New slide = fresh, unzoomed view.
  useEffect(() => {
    reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  // Scroll lock + focus management, once on open.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      opener?.focus?.();
    };
  }, []);

  // Keyboard: Esc closes; RTL arrows (ArrowLeft = forward, matching
  // the on-screen next arrow). Re-registered per index so next/prev
  // always read the live slide.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft" && count > 1) next();
      else if (e.key === "ArrowRight" && count > 1) prev();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, count, onClose]);

  if (!current) return null;

  const aiNoteVisible =
    showAiNote && isImage && aiImageUrls.includes(current.url);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`صور ${alt} بملء الشاشة`}
      className="fixed inset-0 z-[100] flex flex-col bg-black/95 text-white"
      onClick={onClose}
    >
      {/* Top bar: counter + close (clicks here never close via backdrop) */}
      <div
        className="flex items-center justify-between px-4 py-3"
        onClick={(e) => e.stopPropagation()}
      >
        <span className="text-sm font-extrabold" aria-live="polite">
          {`${index + 1} / ${count}`}
        </span>
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="إغلاق العرض بملء الشاشة"
          className="flex h-11 w-11 items-center justify-center border-2 border-white/70 bg-black/60 transition hover:bg-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          <X size={22} strokeWidth={2.6} />
        </button>
      </div>

      {/* Stage: margins around it are the clickable backdrop. */}
      <div className="relative min-h-0 flex-1 px-3 sm:px-14">
        <div
          ref={stageRef}
          {...handlers}
          // Clicks on the stage never close (backdrop margins do).
          // Desktop zoom is the hover lens; touch zoom is pinch /
          // double-tap via the gesture engine.
          onClick={(e) => e.stopPropagation()}
          style={{ touchAction: zoomed ? "none" : "pan-y" }}
          className={`relative h-full w-full select-none overflow-hidden ${
            isImage ? "cursor-default" : ""
          } ${zoomed ? "cursor-grab active:cursor-grabbing" : ""}`}
          role="region"
          aria-label={
            isImage
              ? `${alt} — الصورة ${index + 1} من ${count}، كبّر بإصبعين أو انقر مرتين`
              : `فيديو ${alt}`
          }
        >
          {slides.map((slide, i) => {
            const activeSlide = i === index;
            return (
              <div
                key={`${slide.kind}-${slide.url}-${i}`}
                aria-hidden={!activeSlide}
                className={`absolute inset-0 ${
                  activeSlide
                    ? "z-10 opacity-100"
                    : "pointer-events-none opacity-0"
                }`}
              >
                {slide.kind === "image" ? (
                  <div
                    className={`absolute inset-0 ${
                      animating
                        ? "transition-transform duration-200 ease-out motion-reduce:transition-none"
                        : ""
                    }`}
                    style={
                      activeSlide
                        ? { transform: zoomTransform(zoom) }
                        : undefined
                    }
                  >
                    <NextImage
                      fill
                      src={resolveImageUrl(slide.url) ?? slide.url}
                      alt={alt}
                      sizes="100vw"
                      draggable={false}
                      className="object-contain"
                    />
                  </div>
                ) : (
                  <ProductVideo
                    src={resolveImageUrl(slide.url) ?? slide.url}
                    poster={resolveImageUrl(slide.poster)}
                    active={activeSlide}
                    label={`فيديو ${alt}`}
                    className="h-full w-full object-contain"
                  />
                )}
              </div>
            );
          })}
          {aiNoteVisible && (
            <span className="absolute top-3 right-3 z-20 bg-black/55 px-2 py-1 text-[11px] font-bold text-white">
              صورة مولّدة بالذكاء الاصطناعي
            </span>
          )}
        </div>

        {count > 1 && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                next();
              }}
              aria-label="الصورة التالية"
              className="absolute left-2 top-1/2 z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center border-2 border-white/70 bg-black/60 transition hover:bg-brand sm:left-3"
            >
              <ChevronLeft size={22} strokeWidth={2.6} />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                prev();
              }}
              aria-label="الصورة السابقة"
              className="absolute right-2 top-1/2 z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center border-2 border-white/70 bg-black/60 transition hover:bg-brand sm:right-3"
            >
              <ChevronRight size={22} strokeWidth={2.6} />
            </button>
          </>
        )}
      </div>

      {/* Thumbnails strip */}
      {count > 1 && (
        <div
          className="flex justify-start gap-2 overflow-x-auto px-4 py-3 sm:justify-center"
          onClick={(e) => e.stopPropagation()}
        >
          {slides.map((slide, i) => {
            const thumbUrl =
              slide.kind === "image" ? slide.url : slide.poster;
            return (
              <button
                key={`thumb-${i}`}
                type="button"
                onClick={() => goTo(i)}
                aria-label={
                  slide.kind === "video"
                    ? "فيديو المنتج"
                    : `الصورة ${i + 1}`
                }
                aria-current={i === index ? "true" : undefined}
                className={`relative h-14 w-14 shrink-0 overflow-hidden border-2 bg-neutral-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                  i === index ? "border-brand" : "border-white/40"
                }`}
              >
                {thumbUrl && (
                  <NextImage
                    fill
                    src={resolveImageUrl(thumbUrl) ?? thumbUrl}
                    alt=""
                    sizes="56px"
                    className="object-cover"
                  />
                )}
                {slide.kind === "video" && (
                  <span className="absolute inset-0 flex items-center justify-center">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-ink/75 text-white">
                      <Play size={12} fill="currentColor" aria-hidden />
                    </span>
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>,
    document.body
  );
};

export default Lightbox;
