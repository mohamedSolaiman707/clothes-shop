"use client";

import { useEffect, useState } from "react";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { exchangeDaysLabel } from "@/lib/hardening";

// Design phase (topbar rework): announcement strip above the header showing
// ONE message at a time, centered, rotating with a soft fade. This replaces
// the old infinite-scrolling marquee, whose loop left the strip completely
// blank for part of every cycle. The strip has a fixed height and the
// message slot is always filled, so it never appears empty and the layout
// never shifts. SEO + speed phase: the free-shipping threshold arrives
// as a server-rendered prop (lib/server-data via the routes layout)
// instead of a client fetch to /api/shipping after mount; the static
// messages below are the fallback on their own.
// Rotation pauses while the browser tab is hidden, and users who prefer
// reduced motion simply keep the first message (no rotation, no fading).
// Hardening: exchange/coverage messages are built from server props
// (real setting + priced rates); defaults are honest generics. See
// the Marquee component below.

// How long each message stays fully visible before the next fade.
const MESSAGE_INTERVAL_MS = 4000;
// Duration of the fade-out / fade-in between messages.
const FADE_MS = 300;

const Marquee = ({
  freeShippingThreshold = 0,
  exchangeDays = 14,
  shippingCoverageLabel = "شحن داخل مصر",
}: {
  freeShippingThreshold?: number;
  exchangeDays?: number;
  shippingCoverageLabel?: string;
}) => {
  const staticMessages = [
    "الدفع عند الاستلام",
    `استبدال مقاس خلال ${exchangeDaysLabel(exchangeDays)}`,
    shippingCoverageLabel,
    "قطع جديدة أول بأول",
  ];
  const threshold = freeShippingThreshold;
  const [index, setIndex] = useState(0);
  const [fading, setFading] = useState(false);
  const [tabHidden, setTabHidden] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(media.matches);
    const onChange = (event: MediaQueryListEvent) =>
      setReducedMotion(event.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    const onVisibility = () => {
      setTabHidden(document.hidden);
      // Never come back to a half-faded (invisible) message.
      if (document.hidden) setFading(false);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  const messages =
    threshold > 0
      ? [`شحن مجاني للطلبات من ${formatPrice(threshold)}`, ...staticMessages]
      : staticMessages;

  useEffect(() => {
    if (reducedMotion || tabHidden || messages.length <= 1) return;
    let swap: number | undefined;
    const cycle = window.setTimeout(() => {
      setFading(true);
      swap = window.setTimeout(() => {
        setIndex((current) => (current + 1) % messages.length);
        setFading(false);
      }, FADE_MS);
    }, MESSAGE_INTERVAL_MS);
    return () => {
      window.clearTimeout(cycle);
      if (swap) window.clearTimeout(swap);
    };
  }, [index, messages.length, tabHidden, reducedMotion]);

  // Reduced motion: hold the first message, fully visible, no rotation.
  const current = reducedMotion
    ? messages[0]
    : messages[index % messages.length];

  return (
    <div className="flex h-9 items-center justify-center overflow-hidden bg-ink text-paper border-b-2 border-ink">
      <span
        className={cn(
          "flex items-center gap-3 px-4 text-[13px] font-bold whitespace-nowrap transition-opacity",
          fading && !reducedMotion ? "opacity-0" : "opacity-100"
        )}
        style={{ transitionDuration: `${FADE_MS}ms` }}
      >
        <span className="inline-block h-2 w-2 shrink-0 bg-brand" />
        {current}
      </span>
    </div>
  );
};

export default Marquee;
