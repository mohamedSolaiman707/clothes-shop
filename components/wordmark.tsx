import Link from "next/link";
import { themeCopy, type StoreTheme } from "@/lib/kids-theme";
import { ZomaWordmark } from "@/components/zoma-brand";
import { cn } from "@/lib/utils";

// Bold text wordmark for the storefront (header and footer). ZOMA
// (multicolor letters + mascot) is the default/only identity; the
// generic kids fallback renders its plain wordmark.
const Wordmark = ({
  light = false,
  className,
  theme = "zoma",
}: {
  /** Render in paper/white for dark (ink) backgrounds, e.g. the footer. */
  light?: boolean;
  className?: string;
  /** ZOMA identity swaps in the recreated multicolor wordmark. */
  theme?: StoreTheme;
}) => {
  if (theme === "zoma") {
    return (
      <ZomaWordmark
        className={className}
        variant={light ? "full" : "compact"}
        dark={light}
        logoClassName={
          light
            ? // Footer (concept 1 compact): full logo + tagline, small.
              "h-[72px] w-auto max-w-full md:h-20"
            : "h-12 w-auto max-w-[180px] md:h-14 md:max-w-[210px]"
        }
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
      <span>{themeCopy(theme).storeName}</span>
      <span className="mt-1 inline-block h-3 w-3 bg-brand" aria-hidden />
    </Link>
  );
};

export default Wordmark;
