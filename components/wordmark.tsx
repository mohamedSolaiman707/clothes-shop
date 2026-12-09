import Link from "next/link";
import { STORE_NAME } from "@/lib/brand";
import { cn } from "@/lib/utils";

// Design phase: bold text wordmark for the storefront (replaces the old
// KEMAL STORE image logo in the header and footer). The admin keeps using
// the original Logo component untouched.
const Wordmark = ({
  light = false,
  className,
}: {
  /** Render in paper/white for dark (ink) backgrounds, e.g. the footer. */
  light?: boolean;
  className?: string;
}) => {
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
