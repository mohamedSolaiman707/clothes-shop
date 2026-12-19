import Link from "next/link";

import { ZOMA_DEMO_BANNER } from "@/lib/zoma-preset";
import { cn } from "@/lib/utils";

// ZOMA brand-demo preset identity, recreated from scratch: multicolor
// styled wordmark (Z green / O orange / M pink / A blue) + an original
// simple green one-eyed monster mascot drawn as SVG. Their actual logo
// asset is never copied or downloaded — this is a concept mockup for
// the pitch, labelled as a demo everywhere it appears.

export function ZomaMascot({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      role="img"
      aria-label="شخصية ZOMA"
      className={cn("h-9 w-9 shrink-0", className)}
    >
      {/* horns */}
      <path d="M14 14c-3-5-2-9 1-12 3 3 4 7 3 11z" fill="#F59E0B" />
      <path d="M50 14c3-5 2-9-1-12-3 3-4 7-3 11z" fill="#F59E0B" />
      {/* body */}
      <path
        d="M32 6c13 0 22 9 22 24 0 16-9 28-22 28S10 46 10 30C10 15 19 6 32 6z"
        fill="#35B26F"
      />
      {/* belly */}
      <ellipse cx="32" cy="45" rx="11" ry="9" fill="#D9F2E3" />
      {/* one big eye */}
      <circle cx="32" cy="26" r="11" fill="#FFFFFF" />
      <circle cx="32" cy="27" r="5.5" fill="#23404D" />
      <circle cx="34" cy="24.5" r="1.8" fill="#FFFFFF" />
      {/* smile + tooth */}
      <path
        d="M24 40c3 3 13 3 16 0"
        fill="none"
        stroke="#23404D"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path d="M28 42l2 4 2-4z" fill="#FFFFFF" />
      {/* cheeks */}
      <circle cx="17" cy="36" r="3" fill="#F8C8D8" opacity="0.9" />
      <circle cx="47" cy="36" r="3" fill="#F8C8D8" opacity="0.9" />
    </svg>
  );
}

const LETTERS: { ch: string; color: string }[] = [
  { ch: "Z", color: "#35B26F" },
  { ch: "O", color: "#F97316" },
  { ch: "M", color: "#EC4899" },
  { ch: "A", color: "#3B82F6" },
];

export function ZomaLetters({ className }: { className?: string }) {
  return (
    <span
      dir="ltr"
      aria-label="ZOMA"
      className={cn(
        "inline-flex items-baseline font-black leading-none tracking-tight",
        className
      )}
    >
      {LETTERS.map(({ ch, color }) => (
        <span key={ch} style={{ color }} aria-hidden>
          {ch}
        </span>
      ))}
    </span>
  );
}

export function ZomaWordmark({
  className,
  mascotClassName,
  lettersClassName,
}: {
  className?: string;
  mascotClassName?: string;
  lettersClassName?: string;
}) {
  return (
    <Link
      href="/"
      aria-label="ZOMA — New Baby..New Life"
      className={cn(
        "inline-flex items-center gap-2 transition hover:opacity-85",
        className
      )}
    >
      <ZomaMascot className={mascotClassName} />
      <span className="flex flex-col items-start leading-none">
        <ZomaLetters className={cn("text-2xl", lettersClassName)} />
        <span
          dir="ltr"
          className="mt-0.5 text-[10px] font-extrabold tracking-wide text-brand-dark"
        >
          New Baby..New Life
        </span>
      </span>
    </Link>
  );
}

/** Always-visible demo strip in ZOMA mode — never mistaken for the
 *  brand's real store. Rendered by the routes layout only. */
export function ZomaDemoBanner() {
  return (
    <div className="flex min-h-8 items-center justify-center bg-[#23404D] px-4 py-1 text-center text-[13px] font-extrabold text-white">
      {ZOMA_DEMO_BANNER}
    </div>
  );
}
