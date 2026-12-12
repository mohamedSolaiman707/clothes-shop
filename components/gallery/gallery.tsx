"use client";

import { useRef, useState } from "react";
import NextImage from "next/image";
import { TabGroup, TabList, TabPanel, TabPanels } from "@headlessui/react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import GalleryTab from "./gallery-tab";
import { SHOW_AI_IMAGE_NOTE } from "@/lib/brand";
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
}

// Gallery thumbs phase: the thumbnails used to sit under the tall main
// image, so switching photos meant scrolling first. Now the TabGroup is
// controlled (selectedIndex state) and laid out as:
//  - Desktop (lg+): a vertical thumbnail rail on the inline-start side
//    (right in this RTL page) beside the main image, the whole gallery
//    capped to the viewport height so rail + image fit without scrolling.
//  - Mobile/tablet (<lg): a horizontal thumbnail strip immediately under
//    the main image, inside the gallery block itself.
// Prev/next arrows sit on the main image and a horizontal swipe works on
// touch — both just drive the same selectedIndex, so the color-filtered
// image set, active-thumb ring and color-change reset (the parent remounts
// this component per color) all behave exactly as before.
const Gallery: React.FC<GalleryProps> = ({
  images = [],
  alt = "صورة المنتج",
  spinFrames = [],
  aiImageUrls = [],
}) => {
  const baseUrl = "https://mo-clothes-shop-images.s3.eu-north-1.amazonaws.com";
  const [selectedIndex, setSelectedIndex] = useState(0);
  const touchStartX = useRef<number | null>(null);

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

  const showAiNote =
    SHOW_AI_IMAGE_NOTE &&
    ((mode === "spin" && hasSpin) ||
      (images.length > 0 && aiImageUrls.includes(images[Math.min(selectedIndex, images.length - 1)])));

  const count = images.length;
  const multiple = count > 1;
  // Clamp in case the image set shrank under a stale index.
  const index = Math.min(selectedIndex, Math.max(count - 1, 0));

  const goTo = (i: number) => setSelectedIndex(((i % count) + count) % count);
  const next = () => goTo(index + 1);
  const prev = () => goTo(index - 1);

  // Touch swipe on the main image (same pattern as the hero slider):
  // in RTL a swipe left moves forward, a swipe right goes back.
  const onTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || !multiple) return;
    const delta = e.changedTouches[0].clientX - touchStartX.current;
    if (delta <= -40) next();
    else if (delta >= 40) prev();
    touchStartX.current = null;
  };

  return (
    <div className="flex flex-col gap-3">
      {hasSpin && (
        <div className="flex gap-2" role="tablist" aria-label="طريقة عرض الصور">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "spin"}
            onClick={() => setMode("spin")}
            className={`border-2 border-ink px-3 py-1.5 text-sm font-black transition ${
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
            className={`border-2 border-ink px-3 py-1.5 text-sm font-black transition ${
              mode === "photos" ? "bg-brand text-white" : "bg-paper text-ink"
            }`}
          >
            الصور
          </button>
        </div>
      )}

      {hasSpin && mode === "spin" && spinFrame ? (
        <div
          className="relative aspect-[4/5] max-h-[56svh] w-full cursor-grab touch-pan-y select-none overflow-hidden border-2 border-ink bg-white active:cursor-grabbing lg:aspect-auto lg:h-[calc(100vh-11rem)] lg:max-h-[780px] lg:min-h-[460px]"
          onPointerDown={onSpinPointerDown}
          onPointerMove={onSpinPointerMove}
          onPointerUp={onSpinPointerUp}
          onPointerCancel={onSpinPointerUp}
          role="img"
          aria-label={`${alt} — اسحب يمينًا أو يسارًا لتدوير الموديل، الزاوية الحالية ${spinFrame.label}`}
        >
          {spinFrames.map((frame, i) => (
            <NextImage
              key={`${frame.angle}-${i}`}
              fill
              src={`${baseUrl}${frame.url}`}
              alt={`${alt} — ${frame.label}`}
              priority={i === 0}
              sizes="(max-width: 1024px) 100vw, 50vw"
              draggable={false}
              className={`object-cover object-center transition-opacity duration-100 motion-reduce:transition-none ${
                i === spinIndex ? "opacity-100" : "pointer-events-none opacity-0"
              }`}
            />
          ))}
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
    <TabGroup
      as="div"
      selectedIndex={index}
      onChange={setSelectedIndex}
      className="flex flex-col gap-3 lg:flex-row lg:gap-4 lg:h-[calc(100vh-11rem)] lg:min-h-[460px] lg:max-h-[780px]"
    >
      {/* Main image — first in DOM so on mobile it sits above the strip;
          on desktop it takes order-2 (inline-end), leaving order-1 (the
          inline-start/right side in RTL) to the thumbnail rail. */}
      <div
        className="relative w-full lg:order-2 lg:h-full lg:min-w-0 lg:flex-1"
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        <TabPanels className="h-full w-full">
          {images.map((image, i) => (
            <TabPanel key={i} className="lg:h-full">
              <div className="group relative aspect-[4/5] max-h-[56svh] w-full overflow-hidden border-2 border-ink bg-white lg:aspect-auto lg:h-full lg:max-h-none">
                <NextImage
                  fill
                  src={`${baseUrl}${image}`}
                  alt={alt}
                  // First gallery image is the product page's LCP
                  // element; the rest stay lazy.
                  priority={i === 0}
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  className="object-cover object-center opacity-0 duration-500 transition-all group-hover:scale-110"
                  onLoad={(
                    event: React.SyntheticEvent<HTMLImageElement, Event>
                  ) => event.currentTarget.classList.remove("opacity-0")}
                />
              </div>
            </TabPanel>
          ))}
        </TabPanels>

        {multiple && (
          <>
            {/* RTL-native arrows: next sits on the left pointing left,
                previous on the right pointing right (same as hero). */}
            <button
              type="button"
              onClick={next}
              aria-label="الصورة التالية"
              className="absolute left-3 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center border-2 border-ink bg-paper text-ink shadow-hard transition hover:bg-brand hover:text-white lg:left-4 lg:h-11 lg:w-11"
            >
              <ChevronLeft size={22} strokeWidth={2.6} />
            </button>
            <button
              type="button"
              onClick={prev}
              aria-label="الصورة السابقة"
              className="absolute right-3 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center border-2 border-ink bg-paper text-ink shadow-hard transition hover:bg-brand hover:text-white lg:right-4 lg:h-11 lg:w-11"
            >
              <ChevronRight size={22} strokeWidth={2.6} />
            </button>
          </>
        )}
      </div>

      {multiple && (
        <TabList className="flex flex-nowrap gap-2.5 overflow-x-auto p-1 lg:order-1 lg:gap-3 lg:h-full lg:flex-col lg:overflow-x-hidden lg:overflow-y-auto">
          {images.map((image, i) => (
            <GalleryTab image={image} alt={alt} key={i} />
          ))}
        </TabList>
      )}
    </TabGroup>
      )}
      {mode === "photos" && showAiNote && (
        <p className="text-xs font-bold text-neutral-500">
          صورة مولّدة بالذكاء الاصطناعي
        </p>
      )}
    </div>
  );
};

export default Gallery;
