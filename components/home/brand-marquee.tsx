import { STORE_NAME, STORE_NAME_LATIN } from "@/lib/brand";

// Homepage-wow phase: big typography brand band between homepage
// sections. The track holds two IDENTICAL halves and the CSS animation
// translates it exactly -50% (see globals.css), so the loop is seamless
// and can never show an empty gap — the bug the old topbar marquee had.
// dir="ltr" pins the scroll geometry; the Arabic glyphs still render
// correctly via bidi. Decorative, so aria-hidden. Reduced motion stops
// the animation in CSS, leaving a static band.
const PHRASES_PER_HALF = 8;

const MarqueeHalf = () => (
  <div className="flex shrink-0 items-center">
    {Array.from({ length: PHRASES_PER_HALF }).map((_, i) => (
      <span
        key={i}
        className="mx-4 whitespace-nowrap text-2xl font-black leading-none lg:mx-5 lg:text-[44px]"
      >
        <span className={i % 2 === 0 ? "text-paper" : "text-outline-paper"}>
          {STORE_NAME_LATIN}
        </span>
        <span className="mx-4 text-brand lg:mx-5">—</span>
        <span className={i % 2 === 0 ? "text-outline-paper" : "text-paper"}>
          {STORE_NAME}
        </span>
        <span className="mx-4 text-brand lg:mx-5">—</span>
      </span>
    ))}
  </div>
);

const BrandMarquee = () => (
  <section
    dir="ltr"
    aria-hidden="true"
    className="select-none overflow-hidden border-y-2 border-ink bg-ink py-4 lg:py-5"
  >
    <div className="brand-marquee-track flex w-max">
      <MarqueeHalf />
      <MarqueeHalf />
    </div>
  </section>
);

export default BrandMarquee;
