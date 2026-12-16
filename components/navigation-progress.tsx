"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

// Fast-nav phase: subtle top progress bar for internal navigations.
// No package (nextjs-toploader sits in dependencies unused — this is
// small and does exactly what we need): a click on a same-origin
// anchor that will actually navigate starts the bar, it trickles
// toward 90% while the next route streams in, and the pathname
// change completes + fades it. Modified clicks (new tab), downloads,
// hash-only links, external links and same-page links never start
// it; a safety timeout clears it if a navigation is cancelled.
// The product card's whole-card tap target is a div onClick +
// router.push (not an anchor), so it announces its navigation with
// the "zayy:navigation-start" window event. Reduced-motion: no
// trickle, the bar simply appears and disappears. Brand color,
// above the sticky header (z-40).
const NavigationProgress = () => {
  const pathname = usePathname();
  const [progress, setProgress] = useState<number | null>(null);
  const timers = useRef<number[]>([]);

  const clearTimers = () => {
    timers.current.forEach((t) => window.clearInterval(t));
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };

  // Pathname changed: the navigation landed — finish and fade out.
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    clearTimers();
    setProgress((current) => (current === null ? null : 100));
    const fade = window.setTimeout(() => setProgress(null), 250);
    timers.current.push(fade);
  }, [pathname]);

  useEffect(() => {
    const start = () => {
      clearTimers();
      const reduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
      setProgress(reduced ? 90 : 12);
      if (!reduced) {
        const trickle = window.setInterval(() => {
          setProgress((current) =>
            current === null || current >= 90
              ? current
              : current + Math.max(1, (90 - current) * 0.12)
          );
        }, 160);
        timers.current.push(trickle);
      }
      // Safety: never leave the bar stuck if navigation is aborted.
      const safety = window.setTimeout(() => {
        clearTimers();
        setProgress(null);
      }, 10000);
      timers.current.push(safety);
    };

    const onClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      const anchor = (event.target as HTMLElement | null)?.closest?.("a");
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#")) return;
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;
      let url: URL;
      try {
        url = new URL(href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      // Same path (hash/query-only change) is not a page navigation.
      if (url.pathname === window.location.pathname) return;
      start();
    };

    document.addEventListener("click", onClick, true);
    window.addEventListener("zayy:navigation-start", start);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("zayy:navigation-start", start);
      clearTimers();
    };
  }, []);

  if (progress === null) return null;
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-[3px]"
    >
      <div
        className="h-full bg-brand transition-[width,opacity] duration-200 ease-out motion-reduce:transition-none"
        style={{
          width: `${progress}%`,
          opacity: progress >= 100 ? 0 : 1,
        }}
      />
    </div>
  );
};

export default NavigationProgress;
