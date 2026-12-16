import Image from "next/image";
import Link from "next/link";
import { INSTAGRAM_HANDLE } from "@/lib/brand";
import Reveal from "@/components/reveal";

export type LookbookItem = {
  src: string;
  href: string;
  alt: string;
};

type LookbookStripProps = {
  items: LookbookItem[];
};

// Homepage-wow phase: «من الشارع» lookbook — a horizontal image strip
// built only from the store's own product/billboard photos (no external
// imagery). The Instagram handle line renders only when the client has
// set a real handle in lib/brand.ts.
const LookbookStrip = ({ items }: LookbookStripProps) => {
  if (items.length < 3) return null;

  return (
    <section className="py-8 lg:py-14">
      <div className="mx-auto flex max-w-7xl flex-wrap items-end justify-between gap-3 px-4">
        <Reveal>
          <h2 className="text-[22px] font-extrabold lg:text-3xl">
            من الشارع
            <span className="mt-1.5 block h-1.5 w-12 bg-brand lg:mt-2 lg:w-16" />
          </h2>
        </Reveal>
        {INSTAGRAM_HANDLE && (
          <p className="text-sm font-extrabold text-neutral-500 lg:text-base" dir="ltr">
            {INSTAGRAM_HANDLE}
          </p>
        )}
      </div>

      <Reveal className="mt-6 lg:mt-8">
        <div
          className={`no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 lg:gap-5 ${
            // Centering an overflowing flex row clips its start beyond
            // scroll reach — only center when the strip actually fits.
            items.length <= 5 ? "lg:justify-center" : ""
          }`}
        >
          {items.map((item, i) => (
            <Link
              key={`${item.src}-${i}`}
              href={item.href}
              prefetch
              className={`group relative aspect-[3/4] w-40 shrink-0 snap-start overflow-hidden border-2 border-ink bg-paper transition-all duration-200 hover:shadow-hard lg:w-64 ${
                i % 2 === 1 ? "lg:translate-y-6" : ""
              }`}
            >
              <Image
                src={item.src}
                alt={item.alt}
                fill
                className="object-cover transition-transform duration-300 group-hover:scale-105"
                sizes="(max-width: 1024px) 160px, 256px"
                loading="lazy"
              />
            </Link>
          ))}
        </div>
      </Reveal>
    </section>
  );
};

export default LookbookStrip;
