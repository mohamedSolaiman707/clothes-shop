import Link from "next/link";
import { STORE_NAME } from "@/lib/brand";
import type { StoreTheme } from "@/lib/kids-theme";
import { ZomaWordmark } from "@/components/zoma-brand";
import { cn } from "@/lib/utils";

// Bold text wordmark for the storefront (replaces the old image logo in
// the header and footer); the name comes from lib/brand.ts («زيّ» / ZAYY).
// The admin keeps using the original Logo component untouched.
const Wordmark = ({
  light = false,
  className,
  theme = "street",
}: {
  /** Render in paper/white for dark (ink) backgrounds, e.g. the footer. */
  light?: boolean;
  className?: string;
  /** ZOMA demo preset swaps in the recreated multicolor wordmark. */
  theme?: StoreTheme;
}) => {
  if (theme === "zoma") {
    return (
      <ZomaWordmark
        className={className}
        lettersClassName={light ? "text-3xl md:text-4xl" : undefined}
        mascotClassName={light ? "h-11 w-11 md:h-14 md:w-14" : undefined}
      />
    );
  }
  return (
    <Link
      href="/"
      className={cn(
        "inline-flex items-center gap-2 font-black text-2xl leading-none tracking-tight hover:opacity-80 transition",
        light ? "text-paper" : "text-ink",
        className
      )}
    >
      <span>{STORE_NAME}</span>
      <span className="mt-1 inline-block h-3 w-3 bg-brand" aria-hidden />
    </Link>
  );
};

export default Wordmark;
