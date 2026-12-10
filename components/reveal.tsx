"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

type RevealProps = {
  children: ReactNode;
  /** Stagger offset in ms, applied as transition-delay when revealing. */
  delay?: number;
  className?: string;
};

// Homepage-wow phase: lightweight scroll-reveal wrapper.
//
// Progressive enhancement contract:
// - Server render and no-JS: children are fully visible (no classes).
// - On mount, only elements still below the fold get the hidden state,
//   then an IntersectionObserver transitions them in as they enter.
// - prefers-reduced-motion: nothing is ever hidden or animated.
// - If IntersectionObserver is unavailable, content stays visible.
const Reveal = ({ children, delay = 0, className = "" }: RevealProps) => {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"idle" | "hidden" | "shown">("idle");

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!("IntersectionObserver" in window)) return;

    // Already (mostly) in view on load: leave it visible, no flash.
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.92) return;

    setState("hidden");
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setState("shown");
          observer.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -8% 0px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const classes =
    state === "idle"
      ? className
      : `${className} reveal${state === "shown" ? " reveal-in" : ""}`;

  return (
    <div
      ref={ref}
      className={classes}
      style={state === "idle" ? undefined : { transitionDelay: `${delay}ms` }}
    >
      {children}
    </div>
  );
};

export default Reveal;
