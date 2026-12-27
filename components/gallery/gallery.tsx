"use client";

import { useEffect, useRef, useState } from "react";
import NextImage from "next/image";
import { ChevronLeft, ChevronRight, Maximize2, ZoomIn } from "lucide-react";

import GalleryTab from "./gallery-tab";
import Lightbox from "./lightbox";
import ProductVideo from "./product-video";
import { useZoomPan } from "./use-zoom-pan";
import { SHOW_AI_IMAGE_NOTE } from "@/lib/brand";
import { resolveImageUrl } from "@/lib/images";
import {
  buildGallerySlides,
  zoomTransform,
} from "@/lib/storefront-display";
import {
  spinIndexFromDrag,
  type SpinFrame,
} from "@/lib/ai-model-shared";

interface GalleryProps {
  images: string[];
  /** Product name for meaningful Arabic alt text (SEO phase). */
  alt?: string;
  /** AI model-photo phase: approved spin frames (≥3 enables drag-to-rotate). */
  spinFrames?: SpinFrame[];
  /** URLs in `images` that are AI-generated (for the honesty note). */
  aiImageUrls?: string[];
  /** Creative-display phase: stored S3 path of the product video. */
  videoUrl?: string | null;
  /** Color-crossfade phase: when this key changes (color switch) the
   *  gallery resets to the first slide WITHOUT remounting — the
   *  previous image stays as an underlay until the new color's first
   *  image has loaded, then crossfades. Never a blank white stage. */
  resetKey?: string;
  /** Raw URLs of other colors' main images, warmed in the background
   *  after first paint (idle) so a color switch is usually instant. */
  preloadImages?: string[];
}

// Gallery thumbs phase: the thumbnails used to sit under the tall main
// image, so switching photos meant scrolling first. Layout:
//  - Desktop (lg+): a vertical thumbnail rail on the inline-start side
//    (right in this RTL page) beside the main image, the whole gallery
//    capped to the viewport height so rail + image fit without scrolling.
//  - Mobile/tablet (<lg): a horizontal thumbnail strip immediately under
//    the main image, inside the gallery block itself.
// Prev/next arrows sit on the main image and a horizontal swipe works on
// touch — both drive the same selectedIndex, so the color-filtered image
// set and the color-change reset (the parent remounts this component per
// color) behave exactly as before.
//
// Creative-display phase (Part 2): slides = photos + optional product
// video (after the first photo). All slides stay mounted stacked, so
// photos preload and switching never shifts layout. Image slides get a
// desktop hover magnifier (~2x, follows the cursor), mobile pinch /
// double-tap zoom with pan, and a fullscreen lightbox (expand button,
// tap on mobile, click on desktop). Spin mode is untouched: drag still
// rotates, zoom lives in photos mode + lightbox only.
const Gallery: React.FC<GalleryProps> = ({
  images = [],
  alt = "صورة المنتج",
  spinFrames = [],
  aiImageUrls = [],
  videoUrl = null,
  resetKey,
  preloadImages = [],
}) => {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [failedUrls, setFailedUrls] = useState<ReadonlySet<string>>(
    () => new Set()
  );
  // Color-crossfade phase: URLs that finished loading (main slides,
  // spin frames and background preloads all report here), the frozen
  // previous image shown during a color switch, and whether the new
  // set has been revealed over it.
  const [loadedUrls, setLoadedUrls] = useState<ReadonlySet<string>>(
    () => new Set()
  );
  const [underlayUrl, setUnderlayUrl] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(true);
  const [showShimmer, setShowShimmer] = useState(false);
  const [preloadReady, setPreloadReady] = useState(false);
  const markLoaded = (url: string) =>
    setLoadedUrls((prev) => {
      if (prev.has(url)) return prev;
      const next = new Set(prev);
      next.add(url);
      return next;
    });

  const slides = buildGallerySlides(images, videoUrl);
  const count = slides.length;
  const multiple = count > 1;
  // Clamp in case the slide set shrank under a stale index.
  const index = Math.min(selectedIndex, Math.max(count - 1, 0));
  const currentSlide = slides[index];
  const currentIsImage = currentSlide?.kind === "image";

  const goTo = (i: number) =>
    setSelectedIndex(count > 0 ? ((i % count) + count) % count : 0);

  // Selected-image sync: when the slide set changes (color switch,
  // repaired images), keep the selection inside the new set instead
  // of pointing past its end at a blank stage.
  const slidesKey = slides
    .map((slide) => `${slide.kind}:${slide.url}`)
    .join("|");
  useEffect(() => {
    setSelectedIndex((current) =>
      count === 0 ? 0 : Math.min(current, count - 1)
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slidesKey]);

  // Thumb-hover phase (Amazon behavior): hovering a thumbnail switches
  // the main image immediately — no click needed. Guarded to devices
  // with a real hover-capable fine pointer so touch taps keep their
  // plain click behavior and never double-trigger or stick. Keyboard
  // focus uses the same path (focus only fires from tabbing/clicking,
  // both intentional). Photos mode only: spin mode has no thumbnails
  // and its drag rotation is untouched.
  const hoverTo = (i: number) => {
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(hover: hover) and (pointer: fine)").matches
    ) {
      goTo(i);
    }
  };
  const next = () => goTo(index + 1);
  const prev = () => goTo(index - 1);

  // AI spin viewer: frame-sequence rotation (not 3D). Dragging cycles
  // the approved angle frames; all frames render stacked so they
  // preload together and switching never shifts layout.
  const hasSpin = spinFrames.length >= 3;
  const [mode, setMode] = useState<"spin" | "photos">(
    hasSpin ? "spin" : "photos"
  );
  const [spinIndex, setSpinIndex] = useState(0);
  const spinDrag = useRef<{ startX: number; startIndex: number } | null>(
    null
  );
  const spinFrame = hasSpin
    ? spinFrames[Math.min(spinIndex, spinFrames.length - 1)]
    : null;

  const onSpinPointerDown = (e: React.PointerEvent) => {
    spinDrag.current = { startX: e.clientX, startIndex: spinIndex };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onSpinPointerMove = (e: React.PointerEvent) => {
    if (!spinDrag.current || !hasSpin) return;
    setSpinIndex(
      spinIndexFromDrag(
        spinDrag.current.startIndex,
        e.clientX - spinDrag.current.startX,
        spinFrames.length
      )
    );
  };
  const onSpinPointerUp = () => {
    spinDrag.current = null;
  };

  // Zoom / swipe / tap for the photos stage (image slides only — the
  // video slide keeps its native controls and gestures).
  const { stageRef, zoom, zoomed, animating, handlers, reset } = useZoomPan({
    enabled: mode === "photos" && currentIsImage,
    onSwipeNext: multiple ? next : undefined,
    onSwipePrev: multiple ? prev : undefined,
    onTap: () => setLightboxOpen(true),
  });

  // A new slide starts unzoomed.
  useEffect(() => {
    reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, mode]);

  // Color-crossfade phase. The parent used to remount this gallery
  // per color (key={color}), so the new color's image started from
  // an empty white stage until it loaded — the white flash Mo
  // reported. Now the gallery stays mounted: on a resetKey change we
  // freeze the currently visible image as an underlay, reset to the
  // first slide, and only fade the new set in once its first image
  // has actually loaded (onLoad / background preload / error).
  const visibleImageUrl =
    mode === "spin" && spinFrame
      ? spinFrame.url
      : currentIsImage
        ? currentSlide.url
        : (slides.find((slide) => slide.kind === "image")?.url ?? null);
  const prevVisibleRef = useRef<string | null>(null);
  const prevResetKeyRef = useRef(resetKey);
  useEffect(() => {
    if (prevResetKeyRef.current === resetKey) return;
    prevResetKeyRef.current = resetKey;
    setUnderlayUrl(prevVisibleRef.current);
    setRevealed(false);
    setShowShimmer(false);
    setSelectedIndex(0);
    setSpinIndex(0);
    setMode(hasSpin ? "spin" : "photos");
    setLightboxOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);
  // Declared after the reset effect so, in the render where the color
  // changed, the ref still holds the PREVIOUS visible image.
  useEffect(() => {
    prevVisibleRef.current = visibleImageUrl;
  });

  const revealTargetUrl =
    mode === "spin" && hasSpin
      ? (spinFrames[0]?.url ?? null)
      : slides[0]?.kind === "image"
        ? slides[0].url
        : null;
  const revealReady =
    underlayUrl !== null &&
    (revealTargetUrl === null ||
      loadedUrls.has(revealTargetUrl) ||
      failedUrls.has(revealTargetUrl));
  useEffect(() => {
    if (!revealReady || revealed) return;
    const raf = requestAnimationFrame(() => setRevealed(true));
    const clear = setTimeout(() => setUnderlayUrl(null), 420);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(clear);
    };
  }, [revealReady, revealed]);
  // Slow network: a soft shimmer over the OLD image after ~300ms —
  // a loading hint, never a blank page. Safety: force-reveal after
  // 5s so a hung image can never trap the shopper on the old color.
  useEffect(() => {
    if (!underlayUrl || revealed) {
      setShowShimmer(false);
      return;
    }
    const shimmer = setTimeout(() => setShowShimmer(true), 300);
    const safety = setTimeout(() => {
      setRevealed(true);
      setUnderlayUrl(null);
    }, 5000);
    return () => {
      clearTimeout(shimmer);
      clearTimeout(safety);
    };
  }, [underlayUrl, revealed]);

  // Warm other colors' main images after first paint, at idle, so
  // they never compete with the LCP image (priority stays on slide 0
  // only; these render tiny/hidden with low fetch priority).
  useEffect(() => {
    if (preloadImages.length === 0) return;
    const w = window as Window & {
      requestIdleCallback?: (
        cb: () => void,
        opts?: { timeout: number }
      ) => number;
      cancelIdleCallback?: (handle: number) => void;
    };
    const handle = w.requestIdleCallback
      ? w.requestIdleCallback(() => setPreloadReady(true), { timeout: 1500 })
      : window.setTimeout(() => setPreloadReady(true), 800);
    return () => {
      if (w.cancelIdleCallback) w.cancelIdleCallback(handle);
      else window.clearTimeout(handle);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preloadImages.join("|")]);

  const crossfading = underlayUrl !== null && !revealed;
  const underlay = underlayUrl ? (
    <>
      <NextImage
        fill
        src={resolveImageUrl(underlayUrl) ?? "/logo.png"}
        alt=""
        aria-hidden
        sizes="(max-width: 1024px) 100vw, 50vw"
        draggable={false}
        className="pointer-events-none absolute inset-0 z-0 object-cover object-center"
      />
      {showShimmer && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 z-10 animate-pulse bg-[#E3F2E9]/35 motion-reduce:animate-none"
        />
      )}
    </>
  ) : null;

  const showAiNote =
    SHOW_AI_IMAGE_NOTE &&
    ((mode === "spin" && hasSpin) ||
      (currentIsImage && aiImageUrls.includes(currentSlide.url)));

  const slideLabel = (i: number) =>
    slides[i]?.kind === "video" ? "فيديو المنتج" : `الصورة ${i + 1}`;

  return (
    <div className="flex flex-col gap-3">
      {hasSpin && (
        <div className="flex gap-2" role="tablist" aria-label="طريقة عرض الصور">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "spin"}
            onClick={() => setMode("spin")}
            className={`border-2 border-ink px-3 py-1.5 text-sm font-extrabold transition ${
              mode === "spin" ? "bg-brand text-white" : "bg-paper text-ink"
            }`}
          >
            اسحب للتدوير
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "photos"}
            onClick={() => setMode("photos")}
            className={`border-2 border-ink px-3 py-1.5 text-sm font-extrabold transition ${
              mode === "photos" ? "bg-brand text-white" : "bg-paper text-ink"
            }`}
          >
            الصور
          </button>
        </div>
      )}

      {hasSpin && mode === "spin" && spinFrame ? (
        <div
          className="relative aspect-[4/5] max-h-[56svh] w-full cursor-grab touch-pan-y select-none overflow-hidden border-2 border-ink bg-[#E3F2E9] active:cursor-grabbing lg:aspect-auto lg:h-[calc(100vh-11rem)] lg:max-h-[780px] lg:min-h-[460px]"
          onPointerDown={onSpinPointerDown}
          onPointerMove={onSpinPointerMove}
          onPointerUp={onSpinPointerUp}
          onPointerCancel={onSpinPointerUp}
          role="img"
          aria-label={`${alt} — اسحب يمينًا أو يسارًا لتدوير الموديل، الزاوية الحالية ${spinFrame.label}`}
        >
          {underlay}
          <div
            className={`absolute inset-0 transition-opacity duration-300 ease-out motion-reduce:transition-none ${
              crossfading ? "opacity-0" : "opacity-100"
            }`}
          >
          {spinFrames.map((frame, i) => (
            <NextImage
              key={`${frame.angle}-${i}`}
              fill
              src={resolveImageUrl(frame.url) ?? "/logo.png"}
              alt={`${alt} — ${frame.label}`}
              priority={i === 0}
              sizes="(max-width: 1024px) 100vw, 50vw"
              draggable={false}
              onLoad={() => markLoaded(frame.url)}
              className={`object-cover object-center transition-opacity duration-100 motion-reduce:transition-none ${
                i === spinIndex ? "opacity-100" : "pointer-events-none opacity-0"
              }`}
            />
          ))}
          </div>
          <span className="absolute bottom-3 right-3 z-10 border-2 border-ink bg-paper px-2 py-1 text-xs font-black">
            {spinFrame.label}
          </span>
          <span className="absolute bottom-3 left-3 z-10 border-2 border-ink bg-ink px-2 py-1 text-xs font-black text-white">
            ↔ اسحب للتدوير
          </span>
          {showAiNote && (
            <span className="absolute top-3 right-3 z-10 bg-black/55 px-2 py-1 text-[11px] font-bold text-white">
              صورة مولّدة بالذكاء الاصطناعي
            </span>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3 lg:flex-row lg:gap-4 lg:h-[calc(100vh-11rem)] lg:min-h-[460px] lg:max-h-[780px]">
          {/* Main stage — first in DOM so on mobile it sits above the
              strip; on desktop it takes order-2 (inline-end), leaving
              order-1 (the inline-start/right side in RTL) to the
              thumbnail rail. */}
          <div className="relative w-full lg:order-2 lg:h-full lg:min-w-0 lg:flex-1">
            <div
              ref={stageRef}
              {...handlers}
              onClick={() => {
                // Desktop click opens the lightbox; touch taps are
                // reported by the gesture engine (single vs double).
                if (
                  currentIsImage &&
                  window.matchMedia("(hover: hover) and (pointer: fine)")
                    .matches
                ) {
                  setLightboxOpen(true);
                }
              }}
              onKeyDown={(e) => {
                if (!multiple) return;
                if (e.key === "ArrowLeft") next();
                else if (e.key === "ArrowRight") prev();
              }}
              tabIndex={0}
              role="region"
              aria-label={`معرض صور ${alt} — ${slideLabel(index)} من ${count}`}
              style={{ touchAction: zoomed ? "none" : "pan-y" }}
              className={`relative aspect-[4/5] max-h-[56svh] w-full select-none overflow-hidden border-2 border-ink bg-[#E3F2E9] focus:outline-none focus-visible:ring-2 focus-visible:ring-brand lg:aspect-auto lg:h-full lg:max-h-none ${
                currentIsImage ? "cursor-zoom-in" : ""
              } ${zoomed ? "cursor-grab active:cursor-grabbing" : ""}`}
            >
              {underlay}
              <div
                className={`absolute inset-0 transition-opacity duration-300 ease-out motion-reduce:transition-none ${
                  crossfading ? "opacity-0" : "opacity-100"
                }`}
              >
              {slides.map((slide, i) => {
                const activeSlide = i === index;
                return (
                  <div
                    key={`${slide.kind}-${slide.url}-${i}`}
                    aria-hidden={!activeSlide}
                    // Thumb-hover phase: short crossfade between the
                    // stacked preloaded slides (same box, so hover
                    // switching is instant with no flicker or layout
                    // shift); reduced-motion gets an instant swap.
                    className={`absolute inset-0 transition-opacity duration-200 motion-reduce:transition-none ${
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
                          src={resolveImageUrl(slide.url) ?? "/logo.png"}
                          alt={alt}
                          // First gallery image is the product page's
                          // LCP element; the rest preload stacked
                          // behind it (same box, no layout shift).
                          priority={i === 0}
                          sizes="(max-width: 1024px) 100vw, 50vw"
                          draggable={false}
                          className="object-cover object-center"
                          onLoad={() => markLoaded(slide.url)}
                          onError={() =>
                            setFailedUrls((prev) => {
                              const next = new Set(prev);
                              next.add(slide.url);
                              return next;
                            })
                          }
                        />
                        {failedUrls.has(slide.url) ? (
                          <div
                            aria-hidden
                            className="absolute inset-0 flex items-center justify-center bg-[#E3F2E9] px-3 text-center text-sm font-extrabold text-neutral-400"
                          >
                            صورة المنتج قريبًا
                          </div>
                        ) : null}
                      </div>
                    ) : (
                      <ProductVideo
                        src={resolveImageUrl(slide.url) ?? slide.url}
                        poster={resolveImageUrl(slide.poster)}
                        active={activeSlide && !lightboxOpen}
                        label={`فيديو ${alt}`}
                      />
                    )}
                  </div>
                );
              })}
              </div>

              {count === 0 ? (
                <div
                  aria-hidden
                  className="absolute inset-0 flex items-center justify-center bg-[#E3F2E9] px-3 text-center text-sm font-extrabold text-neutral-400"
                >
                  صورة المنتج قريبًا
                </div>
              ) : null}

              {/* Expand to fullscreen */}
              <button
                type="button"
                hidden={count === 0}
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxOpen(true);
                }}
                aria-label="عرض الصور بملء الشاشة"
                className="absolute end-3 top-3 z-20 flex h-10 w-10 items-center justify-center border-2 border-ink bg-paper text-ink shadow-hard transition hover:bg-brand hover:text-white"
              >
                <Maximize2 size={18} strokeWidth={2.6} />
              </button>

              {/* Slide counter */}
              {multiple && (
                <span dir="ltr" className="absolute bottom-3 start-3 z-30 border-2 border-ink bg-ink px-2.5 py-1 text-xs font-black text-white shadow-hard">
                  {`${index + 1} / ${count}`}
                </span>
              )}

              {/* Zoom hint (image slides, before zooming) */}
              {currentIsImage && !zoomed && (
                <span className="pointer-events-none absolute bottom-3 end-3 z-20 flex items-center gap-1 border-2 border-ink bg-ink px-2 py-1 text-[11px] font-black text-white">
                  <ZoomIn size={13} strokeWidth={2.6} aria-hidden />
                  <span className="lg:hidden">انقر مرتين للتكبير</span>
                  <span className="hidden lg:inline">مرّر فوق الصورة للتكبير</span>
                </span>
              )}
            </div>

            {multiple && (
              <>
                {/* RTL-native arrows: next sits on the left pointing
                    left, previous on the right pointing right (same
                    as hero). */}
                <button
                  type="button"
                  onClick={next}
                  aria-label="الصورة التالية"
                  className="absolute left-3 top-1/2 z-20 flex h-10 w-10 -translate-y-1/2 items-center justify-center border-2 border-ink bg-paper text-ink shadow-hard transition hover:bg-brand hover:text-white lg:left-4 lg:h-11 lg:w-11"
                >
                  <ChevronLeft size={22} strokeWidth={2.6} />
                </button>
                <button
                  type="button"
                  onClick={prev}
                  aria-label="الصورة السابقة"
                  className="absolute right-3 top-1/2 z-20 flex h-10 w-10 -translate-y-1/2 items-center justify-center border-2 border-ink bg-paper text-ink shadow-hard transition hover:bg-brand hover:text-white lg:right-4 lg:h-11 lg:w-11"
                >
                  <ChevronRight size={22} strokeWidth={2.6} />
                </button>
              </>
            )}
          </div>

          {multiple && (
            <div
              className="flex flex-nowrap gap-2.5 overflow-x-auto p-1 lg:order-1 lg:gap-3 lg:h-full lg:flex-col lg:overflow-x-hidden lg:overflow-y-auto"
              role="group"
              aria-label="صور المنتج المصغّرة"
            >
              {slides.map((slide, i) => (
                <GalleryTab
                  key={`${slide.kind}-${slide.url}-${i}`}
                  image={
                    slide.kind === "image"
                      ? slide.url
                      : slide.poster ??
                        slides.find((s) => s.kind === "image")?.url ??
                        ""
                  }
                  alt={alt}
                  selected={i === index}
                  onClick={() => goTo(i)}
                  onHover={() => hoverTo(i)}
                  onFocus={() => goTo(i)}
                  isVideo={slide.kind === "video"}
                  label={slideLabel(i)}
                />
              ))}
            </div>
          )}
        </div>
      )}
      {mode === "photos" && showAiNote && (
        <p className="text-xs font-bold text-neutral-500">
          صورة مولّدة بالذكاء الاصطناعي
        </p>
      )}

      {/* Color-crossfade phase: other colors' main images, warmed
          at idle in a 1px hidden box with the same sizes as the main
          stage so the optimized variant is cached before the tap. */}
      {preloadReady &&
        preloadImages
          .filter((url) => url && !images.includes(url))
          .map((url) => (
            <span
              key={url}
              aria-hidden
              className="pointer-events-none absolute h-px w-px overflow-hidden opacity-0"
            >
              <NextImage
                fill
                src={resolveImageUrl(url) ?? "/logo.png"}
                alt=""
                sizes="(max-width: 1024px) 100vw, 50vw"
                fetchPriority="low"
                onLoad={() => markLoaded(url)}
              />
            </span>
          ))}

      {lightboxOpen && count > 0 && (
        <Lightbox
          slides={slides}
          index={index}
          onIndexChange={goTo}
          onClose={() => setLightboxOpen(false)}
          alt={alt}
          aiImageUrls={aiImageUrls}
          showAiNote={SHOW_AI_IMAGE_NOTE}
        />
      )}
    </div>
  );
};

export default Gallery;
