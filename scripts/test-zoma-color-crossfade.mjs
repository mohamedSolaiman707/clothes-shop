// ZOMA color-crossfade checks —
// run: node scripts/test-zoma-color-crossfade.mjs
// Mo approved 2026-12-28: switching product color showed a blank
// white stage until the new image loaded («دي حاجه مش بروفيشنال
// ابدا»). Root cause: the parent remounted the gallery per color
// (key={effectiveColor}) over a bg-white stage.
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");
const gallery = read("components/gallery/gallery.tsx");
const tab = read("components/gallery/gallery-tab.tsx");
const item = read("app/(routes)/product/[productId]/_components/product-item.tsx");
const card = read("components/ui/product-card.tsx");

let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) pass++;
  else { fail++; console.log("FAIL", name); }
}

// No remount per color anymore; resetKey + preloads passed instead.
check("gallery not remounted per color", !item.includes("key={effectiveColor}"));
check("resetKey passed", item.includes("resetKey={effectiveColor}"));
check("preloadImages passed", item.includes("preloadImages={preloadImages}"));
check("other colors' first images preloaded",
  item.includes("filter((color) => color !== effectiveColor)") &&
  item.includes("filterImagesForColor(allImages, color)[0]?.url"));

// Underlay: previous image frozen, new set fades in only after load.
check("underlay state", gallery.includes("const [underlayUrl, setUnderlayUrl]"));
check("reset freezes previous visible image",
  gallery.includes("setUnderlayUrl(prevVisibleRef.current)"));
check("reset to first slide + spin + mode",
  gallery.includes("setSelectedIndex(0)") &&
  gallery.includes("setSpinIndex(0)") &&
  gallery.includes('setMode(hasSpin ? "spin" : "photos")'));
check("reveal waits for load or error",
  gallery.includes("loadedUrls.has(revealTargetUrl)") &&
  gallery.includes("failedUrls.has(revealTargetUrl)"));
check("slide images report load", gallery.includes("onLoad={() => markLoaded(slide.url)}"));
check("spin frames report load", gallery.includes("onLoad={() => markLoaded(frame.url)}"));
check("crossfade 300ms ease, reduced-motion instant",
  (gallery.match(/transition-opacity duration-300 ease-out motion-reduce:transition-none/g) || []).length >= 2);
check("new set hidden while crossfading",
  gallery.includes('crossfading ? "opacity-0" : "opacity-100"'));

// Never blank: mint stage (not white), shimmer after 300ms over the
// old image, 5s safety reveal.
check("stage mint not white", !gallery.includes("border-ink bg-white"));
check("shimmer after 300ms", gallery.includes("setTimeout(() => setShowShimmer(true), 300)"));
check("shimmer is soft overlay, reduced-motion safe",
  gallery.includes("animate-pulse bg-[#E3F2E9]/35 motion-reduce:animate-none"));
check("5s safety reveal", gallery.includes("}, 5000)"));

// Preload: idle, low priority, same sizes, LCP priority untouched.
check("preload at idle", gallery.includes("requestIdleCallback"));
check("preload low fetch priority", gallery.includes('fetchPriority="low"'));
check("preload same sizes as stage",
  (gallery.match(/sizes="\(max-width: 1024px\) 100vw, 50vw"/g) || []).length >= 3);
check("only first slide priority", gallery.includes("priority={i === 0}"));
check("preload reports load", gallery.includes("onLoad={() => markLoaded(url)}"));

// Thumbnails fade over mint, never white.
check("thumb mint tile", tab.includes("bg-[#E3F2E9]"));
check("thumb fades in on load",
  tab.includes("onLoad={() => setLoaded(true)}") &&
  tab.includes('loaded ? "opacity-100" : "opacity-0"'));

// Same pattern elsewhere: product card already stacks + crossfades
// its hover second image — no change needed there.
check("product card already crossfades", card.includes("group-hover:opacity-100"));

console.log(`zoma-color-crossfade: ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
