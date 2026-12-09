"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import { formatPrice } from "@/lib/format";

// Design phase: infinite-scrolling announcement strip above the header.
// The free-shipping message reads its threshold from /api/shipping (the
// Phase 2 endpoint) when available; until/if it loads, static messages are
// shown. Pure CSS animation (animate-marquee), pauses on hover, RTL-safe.
const STATIC_MESSAGES = [
  "دفع كاش أو أونلاين",
  "استبدال مقاس خلال 14 يوم",
  "شحن سريع لكل المحافظات",
  "قطع جديدة كل أسبوع",
];

const Marquee = () => {
  const [threshold, setThreshold] = useState(0);

  useEffect(() => {
    const fetchShipping = async () => {
      try {
        const { data } = await axios.get("/api/shipping");
        setThreshold(Number(data?.freeShippingThreshold) || 0);
      } catch (error) {
        // Static fallback messages are fine on their own.
        console.error("Error getting shipping threshold", error);
      }
    };
    fetchShipping();
  }, []);

  const messages =
    threshold > 0
      ? [`شحن مجاني فوق ${formatPrice(threshold)}`, ...STATIC_MESSAGES]
      : STATIC_MESSAGES;

  // Repeat the set enough times to always overflow the viewport, then
  // duplicate the whole track once for the seamless -50% loop.
  const repeated = [...messages, ...messages, ...messages, ...messages];
  const track = [...repeated, ...repeated];

  return (
    <div
      className="group overflow-hidden bg-ink text-paper py-2 border-b-2 border-ink"
      aria-hidden
    >
      <div className="flex w-max animate-marquee group-hover:[animation-play-state:paused]">
        {track.map((message, index) => (
          <span
            key={index}
            className="flex items-center gap-3 px-6 text-sm font-bold whitespace-nowrap"
          >
            {message}
            <span className="inline-block h-2 w-2 bg-brand" />
          </span>
        ))}
      </div>
    </div>
  );
};

export default Marquee;
