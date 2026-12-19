import Image from "next/image";
import Link from "next/link";
import {
  EDITORIAL_BADGE,
  EDITORIAL_CTA_LABEL,
  EDITORIAL_HEADLINE,
  EDITORIAL_TEXT,
} from "@/lib/brand";

type EditorialBannerProps = {
  /** Resolved image URL from the store's own billboards/products, or null. */
  imageSrc: string | null;
};

// Homepage-wow phase: the campaign moment of the homepage — a full-width
// split banner (image + bold headline + CTA). Copy lives in lib/brand.ts
// so the client can change the campaign words without a code edit. With
// no image available it degrades to a typographic ink block, still
// intentional, never broken.
const EditorialBanner = ({ imageSrc }: EditorialBannerProps) => {
  return (
    <section className="mx-auto max-w-7xl px-4 py-6 lg:py-14">
      <div className="grid overflow-hidden border-2 border-ink bg-ink text-paper shadow-hard-lg lg:grid-cols-2">
        {imageSrc && (
          <div className="relative aspect-[16/10] overflow-hidden lg:aspect-auto lg:min-h-[440px]">
            <Image
              src={imageSrc}
              alt={EDITORIAL_HEADLINE}
              fill
              className="object-cover"
              sizes="(max-width: 1024px) 100vw, 50vw"
              quality={70}
              loading="lazy"
            />
          </div>
        )}

        <div
          className={`flex flex-col items-start justify-center gap-3 p-5 lg:gap-5 lg:p-12 ${
            imageSrc ? "" : "lg:col-span-2 lg:items-center lg:text-center"
          }`}
        >
          <span className="-rotate-2 border-2 border-ink bg-brand px-3 py-1 text-xs font-black lg:text-sm text-white shadow-hard">
            {EDITORIAL_BADGE}
          </span>
          <h2 className="text-2xl font-extrabold leading-tight lg:text-4xl">
            {EDITORIAL_HEADLINE}
          </h2>
          <p className="max-w-md text-sm font-semibold leading-relaxed text-paper/80 lg:text-base">
            {EDITORIAL_TEXT}
          </p>
          <Link
            href="/shop"
            className="inline-flex min-h-11 items-center border-2 border-paper bg-brand px-6 py-2.5 text-[15px] font-extrabold lg:px-7 lg:py-3 lg:text-base text-white shadow-[4px_4px_0_0_#F4F1EC] transition-all duration-200 hover:-translate-x-0.5 hover:-translate-y-0.5"
          >
            {EDITORIAL_CTA_LABEL}
          </Link>
        </div>
      </div>
    </section>
  );
};

export default EditorialBanner;
