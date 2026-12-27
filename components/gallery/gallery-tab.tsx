"use client";

import { useState } from "react";
import NextImage from "next/image";
import { Play } from "lucide-react";

import { cn } from "@/lib/utils";
import { resolveImageUrl } from "@/lib/images";

interface GalleryTabProps {
  image: string;
  alt?: string;
  selected: boolean;
  onClick: () => void;
  /** Thumb-hover phase: Amazon-style preview — hovering (fine pointer
   *  only, guarded by the parent) switches the main image without a
   *  click; keyboard focus switches unconditionally (accessibility). */
  onHover?: () => void;
  onFocus?: () => void;
  /** Creative-display phase: this thumb is the product-video slide. */
  isVideo?: boolean;
  /** Arabic aria-label, e.g. «الصورة 2» / «فيديو المنتج». */
  label: string;
}

// Design phase: square thumbnail with an ink border; the selected thumb
// gets an accent outline and a hard shadow. shrink-0 keeps thumbs at full
// size inside the scrollable mobile strip / desktop rail (gallery.tsx).
// Creative-display phase: plain button (the gallery no longer uses
// HeadlessUI tabs — slides stay mounted so images preload and the
// video keeps its state) with a play badge on the video thumb.
const GalleryTab: React.FC<GalleryTabProps> = ({
  image,
  alt = "صورة المنتج",
  selected,
  onClick,
  onHover,
  onFocus,
  isVideo = false,
  label,
}) => {
  // Color-crossfade phase: thumbs fade in over a mint tile instead
  // of flashing white while the new color's thumbs load.
  const [loaded, setLoaded] = useState(false);

  return (
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={onHover}
      onFocus={onFocus}
      aria-label={label}
      aria-current={selected ? "true" : undefined}
      className="relative h-16 w-16 shrink-0 lg:h-20 lg:w-20 cursor-pointer overflow-hidden border-2 border-ink bg-[#E3F2E9] focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
    >
      <span className="absolute h-full w-full inset-0 overflow-hidden">
        <NextImage
          fill
          src={resolveImageUrl(image) ?? "/logo.png"}
          alt={alt}
          className={`object-cover object-center transition-opacity duration-300 motion-reduce:transition-none ${
            loaded ? "opacity-100" : "opacity-0"
          }`}
          onLoad={() => setLoaded(true)}
          loading="lazy"
          sizes="(max-width: 1024px) 64px, 80px"
        />
      </span>
      {isVideo && (
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-ink/75 text-white">
            <Play size={14} fill="currentColor" aria-hidden />
          </span>
        </span>
      )}
      <span
        className={cn(
          "absolute inset-0",
          selected
            ? "ring-2 ring-inset ring-brand shadow-hard"
            : "ring-1 ring-inset ring-transparent"
        )}
      />
    </button>
  );
};

export default GalleryTab;
