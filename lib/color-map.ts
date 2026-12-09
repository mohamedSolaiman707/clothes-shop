// Design phase: map free-text color names (as typed by the admin, Arabic or
// English) to a hex value so the storefront can render real color dots and
// swatches. Unknown names fall back to a neutral gray.

// Exact matches (keys are normalized: trimmed, lower-cased).
const EXACT: Record<string, string> = {
  // Arabic
  "أسود": "#111111",
  "اسود": "#111111",
  "أبيض": "#FFFFFF",
  "ابيض": "#FFFFFF",
  "أحمر": "#D92323",
  "احمر": "#D92323",
  "أزرق": "#2563EB",
  "ازرق": "#2563EB",
  "كحلي": "#1E2A5A",
  "سماوي": "#7FB3E8",
  "بيبي بلو": "#A8C5E0",
  "أخضر": "#1F9D55",
  "اخضر": "#1F9D55",
  "زيتي": "#556B2F",
  "أصفر": "#F5C518",
  "اصفر": "#F5C518",
  "برتقالي": "#FF7A1A",
  "بني": "#7B4B2A",
  "رمادي": "#8A8D93",
  "رصاصي": "#6B7280",
  "بيج": "#D6C3A3",
  "كريمي": "#F3E9D2",
  "وردي": "#F49AC1",
  "بينك": "#F49AC1",
  "بنفسجي": "#7C3AED",
  "موف": "#9B7EDE",
  "لافندر": "#C3B2E8",
  "ذهبي": "#C9A227",
  "فضي": "#C0C0C0",
  "نبيتي": "#6E1423",
  "عنابي": "#6E1423",
  "تركوازي": "#1ABCBC",
  "مرجاني": "#FF6F61",
  "نعناعي": "#9FE8C1",
  "منت": "#9FE8C1",
  "خردلي": "#D9A404",
  "كافيه": "#967259",
  "جملي": "#C19A6B",
  // English
  black: "#111111",
  white: "#FFFFFF",
  red: "#D92323",
  blue: "#2563EB",
  navy: "#1E2A5A",
  "baby blue": "#A8C5E0",
  "sky blue": "#7FB3E8",
  green: "#1F9D55",
  olive: "#556B2F",
  yellow: "#F5C518",
  orange: "#FF7A1A",
  brown: "#7B4B2A",
  gray: "#8A8D93",
  grey: "#8A8D93",
  beige: "#D6C3A3",
  cream: "#F3E9D2",
  pink: "#F49AC1",
  purple: "#7C3AED",
  lavender: "#C3B2E8",
  gold: "#C9A227",
  silver: "#C0C0C0",
  burgundy: "#6E1423",
  maroon: "#6E1423",
  turquoise: "#1ABCBC",
  coral: "#FF6F61",
  mint: "#9FE8C1",
  mustard: "#D9A404",
  camel: "#C19A6B",
};

// Substring fallbacks, checked in order (more specific first) when there is
// no exact match — covers compound names like "أزرق غامق" or "أخضر زيتي".
const PARTIAL: [string, string][] = [
  ["كحلي", "#1E2A5A"],
  ["بيبي بلو", "#A8C5E0"],
  ["سماوي", "#7FB3E8"],
  ["زيتي", "#556B2F"],
  ["نبيتي", "#6E1423"],
  ["عنابي", "#6E1423"],
  ["تركوازي", "#1ABCBC"],
  ["مرجاني", "#FF6F61"],
  ["أسود", "#111111"],
  ["اسود", "#111111"],
  ["أبيض", "#FFFFFF"],
  ["ابيض", "#FFFFFF"],
  ["أحمر", "#D92323"],
  ["احمر", "#D92323"],
  ["أزرق", "#2563EB"],
  ["ازرق", "#2563EB"],
  ["أخضر", "#1F9D55"],
  ["اخضر", "#1F9D55"],
  ["أصفر", "#F5C518"],
  ["اصفر", "#F5C518"],
  ["برتقالي", "#FF7A1A"],
  ["بني", "#7B4B2A"],
  ["رمادي", "#8A8D93"],
  ["بيج", "#D6C3A3"],
  ["وردي", "#F49AC1"],
  ["بينك", "#F49AC1"],
  ["بنفسجي", "#7C3AED"],
  ["ذهبي", "#C9A227"],
  ["فضي", "#C0C0C0"],
  ["black", "#111111"],
  ["white", "#FFFFFF"],
  ["navy", "#1E2A5A"],
  ["blue", "#2563EB"],
  ["red", "#D92323"],
  ["green", "#1F9D55"],
  ["pink", "#F49AC1"],
  ["brown", "#7B4B2A"],
  ["beige", "#D6C3A3"],
  ["gray", "#8A8D93"],
  ["grey", "#8A8D93"],
];

export const FALLBACK_COLOR_HEX = "#9CA3AF";

/** Hex value for a free-text color name; gray when unknown. */
export function colorHex(name: string | null | undefined): string {
  if (!name) return FALLBACK_COLOR_HEX;
  const normalized = name.trim().toLowerCase();
  if (!normalized) return FALLBACK_COLOR_HEX;
  if (EXACT[normalized]) return EXACT[normalized];
  for (const [needle, hex] of PARTIAL) {
    if (normalized.includes(needle)) return hex;
  }
  return FALLBACK_COLOR_HEX;
}
