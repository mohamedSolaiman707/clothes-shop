// Creative product-display phase (Part 2): editorial/story rows the
// owner wrote for this product (fabric, fit, styling…). Full-width
// alternating image/text rows on desktop, stacked on mobile; the
// image is optional (text-only blocks render as a centered band).
// Sorted by sortOrder; no blocks = no section. Images are lazy
// next/image with sizes — below the fold, never LCP, no CLS (fixed
// aspect box).

import NextImage from "next/image";

import { resolveImageUrl } from "@/lib/images";
import type { EditorialBlock } from "@/types";

const EditorialSections = ({
  blocks,
  productTitle,
}: {
  blocks?: EditorialBlock[];
  productTitle: string;
}) => {
  const sorted = [...(blocks ?? [])]
    .filter((b) => b.imageUrl || b.heading?.trim() || b.text?.trim())
    .sort((a, b) => a.sortOrder - b.sortOrder);
  if (sorted.length === 0) return null;

  return (
    <section aria-label="تفاصيل المنتج" className="mt-7 lg:mt-20">
      <div className="space-y-7 lg:space-y-16">
        {sorted.map((block, i) => {
          const imageUrl = resolveImageUrl(block.imageUrl);
          const heading = block.heading?.trim();
          const text = block.text?.trim();
          const imageFirst = i % 2 === 0;

          if (!imageUrl) {
            return (
              <div
                key={i}
                className="rounded-[1.5rem] border border-[#BFE3D2] bg-white px-5 py-6 text-center shadow-hard sm:py-8 lg:px-16 lg:py-12"
              >
                {heading && (
                  <h2 className="text-[22px] font-extrabold lg:text-3xl">
                    {heading}
                    <span className="mx-auto mt-2 block h-1.5 w-12 bg-brand lg:w-16" />
                  </h2>
                )}
                {text && (
                  <p className="mx-auto mt-3 max-w-2xl whitespace-pre-line text-base font-semibold leading-relaxed text-neutral-600">
                    {text}
                  </p>
                )}
              </div>
            );
          }

          return (
            <div
              key={i}
              className="grid items-center gap-5 lg:grid-cols-2 lg:gap-12"
            >
              <div
                className={`relative aspect-[4/3] w-full overflow-hidden border-2 border-ink bg-white shadow-hard lg:aspect-[4/5] ${
                  imageFirst ? "lg:order-1" : "lg:order-2"
                }`}
              >
                <NextImage
                  fill
                  src={imageUrl}
                  alt={heading || productTitle}
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  loading="lazy"
                  className="object-cover object-center"
                />
              </div>
              <div className={imageFirst ? "lg:order-2" : "lg:order-1"}>
                {heading && (
                  <h2 className="text-[22px] font-extrabold leading-tight lg:text-3xl">
                    {heading}
                    <span className="mt-2 block h-1.5 w-12 bg-brand lg:w-16" />
                  </h2>
                )}
                {text && (
                  <p className="mt-3 whitespace-pre-line text-base font-semibold leading-relaxed text-neutral-600 lg:mt-4 lg:text-lg">
                    {text}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};

export default EditorialSections;
