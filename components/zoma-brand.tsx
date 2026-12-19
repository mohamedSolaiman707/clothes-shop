import Link from "next/link";

import { cn } from "@/lib/utils";

// ZOMA logo concept 3 «playful stack» (Mo approved 2026-12-19),
// recreated from scratch as a clean SVG: rounded multicolor letters
// (Z green / O orange / M pink / A blue), the green one-eyed monster
// peeking over the O, a small rainbow arc with stars/hearts, and the
// tagline below in the full version. The compact header version drops
// the tagline so ZOMA + monster stay readable at header size.

export function ZomaMascot({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      role="img"
      aria-label="شخصية ZOMA"
      className={cn("h-9 w-9 shrink-0", className)}
    >
      <path d="M14 14c-3-5-2-9 1-12 3 3 4 7 3 11z" fill="#F59E0B" />
      <path d="M50 14c3-5 2-9-1-12-3 3-4 7-3 11z" fill="#F59E0B" />
      <path
        d="M32 6c13 0 22 9 22 24 0 16-9 28-22 28S10 46 10 30C10 15 19 6 32 6z"
        fill="#35B26F"
      />
      <ellipse cx="32" cy="45" rx="11" ry="9" fill="#D9F2E3" />
      <circle cx="32" cy="26" r="11" fill="#FFFFFF" />
      <circle cx="32" cy="27" r="5.5" fill="#23404D" />
      <circle cx="34" cy="24.5" r="1.8" fill="#FFFFFF" />
      <path
        d="M24 40c3 3 13 3 16 0"
        fill="none"
        stroke="#23404D"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path d="M28 42l2 4 2-4z" fill="#FFFFFF" />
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

const LOGO_FONT =
  "ui-rounded, 'Arial Rounded MT Bold', 'Helvetica Rounded', Arial, sans-serif";

function Star({ x, y, s = 1, fill }: { x: number; y: number; s?: number; fill: string }) {
  return (
    <path
      transform={`translate(${x} ${y}) scale(${s})`}
      d="M0-9l2.6 5.6L8.6-2.6 4.2 1.4 5.6 7.4 0 4.4-5.6 7.4-4.2 1.4-8.6-2.6-2.6-3.4z"
      fill={fill}
    />
  );
}

function Heart({ x, y, s = 1, fill }: { x: number; y: number; s?: number; fill: string }) {
  return (
    <path
      transform={`translate(${x} ${y}) scale(${s})`}
      d="M0 6C-8-1-10-5-6.5-8.5-3.8-11.2 0-9.6 0-6.6 0-9.6 3.8-11.2 6.5-8.5 10-5 8-1 0 6z"
      fill={fill}
    />
  );
}

/**
 * Concept-3 logo as one SVG. `full` includes the tagline (hero/footer);
 * `compact` is header-sized: monster + ZOMA only, no tagline.
 */
export function ZomaLogo({
  variant = "compact",
  dark = false,
  className,
}: {
  variant?: "full" | "compact";
  /** Tagline in paper/white for dark backgrounds (footer). */
  dark?: boolean;
  className?: string;
}) {
  const full = variant === "full";
  return (
    <svg
      viewBox={full ? "-28 -22 436 236" : "-28 -22 436 188"}
      role="img"
      aria-label="ZOMA — New Baby..New Life"
      className={cn("h-12 w-auto max-w-full shrink-0 overflow-visible", className)}
    >
      {/* rainbow arc behind the monster */}
      <g fill="none" strokeLinecap="round">
        <path d="M40 136a95 95 0 0 1 190 0" stroke="#F8C8D8" strokeWidth="12" />
        <path d="M55 136a80 80 0 0 1 160 0" stroke="#FDBA74" strokeWidth="12" />
        <path d="M70 136a65 65 0 0 1 130 0" stroke="#A7E8C5" strokeWidth="12" />
      </g>
      <Star x={30} y={66} fill="#3B82F6" />
      <Star x={348} y={52} s={1.15} fill="#F59E0B" />
      <Heart x={336} y={96} fill="#EC4899" />
      <Heart x={36} y={108} s={0.8} fill="#F97316" />
      <circle cx="360" cy="118" r="5" fill="#3B82F6" />
      <circle cx="20" cy="90" r="4.5" fill="#EC4899" />

      {/* monster peeking over the O (lower body hidden by letters) */}
      <g transform="translate(0 -24)">
        <path d="M106 48c-5-8-3-15 2-19 4 5 6 11 4 17z" fill="#F59E0B" />
        <path d="M164 48c5-8 3-15-2-19-4 5-6 11-4 17z" fill="#F59E0B" />
        <path
          d="M135 32c21 0 35 14 35 37 0 25-14 44-35 44s-35-19-35-44c0-23 14-37 35-37z"
          fill="#35B26F"
          stroke="#FFFFFF"
          strokeWidth="5"
        />
        <path
          d="M166 72c10-3 15-9 17-18"
          fill="none"
          stroke="#35B26F"
          strokeWidth="11"
          strokeLinecap="round"
        />
        <circle cx="184" cy="50" r="7" fill="#35B26F" />
        <circle cx="135" cy="66" r="17" fill="#FFFFFF" />
        <circle cx="135" cy="68" r="8.5" fill="#23404D" />
        <circle cx="138.5" cy="63.5" r="3" fill="#FFFFFF" />
        <path
          d="M122 90c5 5 21 5 26 0"
          fill="none"
          stroke="#23404D"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path d="M129 93l3.5 7 3.5-7z" fill="#FFFFFF" />
        <circle cx="111" cy="84" r="5" fill="#F8C8D8" />
        <circle cx="159" cy="84" r="5" fill="#F8C8D8" />
      </g>

      {/* rounded multicolor letters with white sticker outline */}
      <g
        fontFamily={LOGO_FONT}
        fontWeight={900}
        fontSize="86"
        stroke="#FFFFFF"
        strokeWidth="11"
        paintOrder="stroke"
        strokeLinejoin="round"
      >
        <text x="18" y="138" fill="#35B26F">Z</text>
        <text x="94" y="138" fill="#F97316">O</text>
        <text x="176" y="138" fill="#EC4899">M</text>
        <text x="272" y="138" fill="#3B82F6">A</text>
      </g>
      <path
        d="M300 116c5 6 17 6 22 0"
        fill="none"
        stroke="#23404D"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <ellipse cx="112" cy="84" rx="11" ry="8" fill="#35B26F" stroke="#FFFFFF" strokeWidth="3.5" />
      <path d="M106 80v7M112 78v8M118 80v7" stroke="#1E7A4C" strokeWidth="2.4" strokeLinecap="round" />

      {full && (
        <text
          x="190"
          y="178"
          textAnchor="middle"
          fontFamily={LOGO_FONT}
          fontWeight={800}
          fontSize="27"
          fill={dark ? "#FFF8EE" : "#23404D"}
        >
          New Baby
          <tspan fill="#EC4899">..</tspan>
          New Life
        </text>
      )}
    </svg>
  );
}

export function ZomaWordmark({
  className,
  variant = "compact",
  dark = false,
  logoClassName,
}: {
  className?: string;
  variant?: "full" | "compact";
  dark?: boolean;
  logoClassName?: string;
  /** @deprecated concept-3 logo is one SVG; kept for old call sites. */
  mascotClassName?: string;
  /** @deprecated concept-3 logo is one SVG; kept for old call sites. */
  lettersClassName?: string;
}) {
  return (
    <Link
      href="/"
      aria-label="ZOMA — New Baby..New Life"
      className={cn(
        "zoma-logo-link inline-flex max-w-full items-center overflow-visible px-1 transition hover:opacity-85",
        className
      )}
    >
      <ZomaLogo variant={variant} dark={dark} className={logoClassName} />
    </Link>
  );
}
