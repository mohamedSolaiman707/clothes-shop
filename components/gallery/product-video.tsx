"use client";

// Creative product-display phase (Part 2): the product-video gallery
// slide. Poster = first product photo, native controls, playsinline.
// Autoplay is muted-only, only while the slide is the active one AND
// on screen, and never under prefers-reduced-motion; it pauses when
// the slide or the viewport leaves it. A shopper who unmutes or
// pauses manually is respected for as long as they stay on the slide.

import { useEffect, useRef, useState } from "react";

interface ProductVideoProps {
  src: string;
  poster?: string | null;
  /** This slide is the gallery's current slide. */
  active: boolean;
  label?: string;
  className?: string;
}

const ProductVideo: React.FC<ProductVideoProps> = ({
  src,
  poster,
  active,
  label = "فيديو المنتج",
  className = "h-full w-full object-cover",
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [inView, setInView] = useState(false);
  // Shopper intent we must not override while they stay on the slide.
  const userUnmuted = useRef(false);
  const userPaused = useRef(false);
  const programmaticPause = useRef(false);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { threshold: 0.35 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Leaving the slide resets manual-pause memory: coming back to the
  // video is a fresh visit, so muted autoplay may resume.
  useEffect(() => {
    if (!active) userPaused.current = false;
  }, [active]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (active && inView && !reducedMotion && !userPaused.current) {
      if (!userUnmuted.current) el.muted = true;
      // play() can still reject (e.g. unmuted autoplay policy) —
      // that just leaves the poster + controls, never an error UI.
      el.play().catch(() => undefined);
    } else if (!el.paused) {
      programmaticPause.current = true;
      el.pause();
    }
  }, [active, inView]);

  return (
    <video
      ref={videoRef}
      src={src}
      poster={poster ?? undefined}
      controls
      muted
      loop
      playsInline
      preload="metadata"
      aria-label={label}
      className={className}
      onVolumeChange={(e) => {
        if (!e.currentTarget.muted) userUnmuted.current = true;
      }}
      onPause={() => {
        if (programmaticPause.current) {
          programmaticPause.current = false;
        } else {
          userPaused.current = true;
        }
      }}
      onPlay={() => {
        userPaused.current = false;
      }}
    />
  );
};

export default ProductVideo;
