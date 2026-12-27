import Link from "next/link";
import SafeImage from "@/components/safe-image";
import Reveal from "@/components/reveal";
import TitleHeader from "@/components/title-header";
import { brandCanonicalPath, homepageBrands } from "@/lib/brands";
import { formatProductCount } from "@/lib/format";
import { resolveImageUrl } from "@/lib/images";
import type { Brand } from "@/types";

// Brands phase: «تسوقي حسب البراند» — mothers who know the brand
// they trust reach its pieces in one tap. Only brands with >=4
// visible products appear (lib/brands homepageBrands), so the
// section never looks empty; with none qualifying it renders
// nothing at all. Logos sit contain-fit on the warm cream tile
// (a logo must never be cropped); a brand without a logo shows its
// name as the tile instead of a broken image.
export default function ZomaBrandsSection({ brands }: { brands: Brand[] }) {
  const shown = homepageBrands(
    brands.map((b) => ({ ...b, productCount: b.productCount ?? 0 }))
  ).slice(0, 12);
  if (shown.length === 0) return null;

  return (
    <section className="mx-auto max-w-7xl px-4 py-6 lg:py-14">
      <Reveal>
        <TitleHeader title="تسوقي حسب البراند" url="/shop" linkLabel="شوف الكل" />
      </Reveal>
      <div className="-mx-4 mt-4 flex snap-x gap-2.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 lg:mt-8 lg:grid-cols-4 lg:gap-6">
        {shown.map((brand, i) => {
          const logo = resolveImageUrl(brand.logoUrl);
          return (
            <Reveal
              key={brand.id}
              delay={(i % 4) * 80}
              className="w-[42%] shrink-0 snap-start sm:w-auto"
            >
              <Link
                href={brandCanonicalPath(brand.slug)}
                aria-label={`منتجات ${brand.name} — ${formatProductCount(brand.productCount)}`}
                className="zoma-brand-card group block overflow-hidden border-2 border-[#f3d9e2] bg-white shadow-hard transition hover:-translate-x-0.5 hover:-translate-y-0.5"
              >
                <span className="relative flex aspect-[4/3] items-center justify-center overflow-hidden border-b-2 border-[#f3d9e2] bg-[#FDF6EC] p-3">
                  {logo ? (
                    <SafeImage
                      src={logo}
                      alt={`لوجو ${brand.name}`}
                      fill
                      sizes="(max-width: 640px) 42vw, (max-width: 1024px) 33vw, 25vw"
                      className="object-contain p-3 transition duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <span className="px-2 text-center text-lg font-black leading-snug text-brand-dark sm:text-xl">
                      {brand.name}
                    </span>
                  )}
                </span>
                <span className="block px-2.5 py-2 sm:px-3">
                  <span className="block truncate text-sm font-extrabold sm:text-base">
                    {brand.name}
                  </span>
                  <span className="block text-[11px] font-bold text-neutral-500 sm:text-xs">
                    {formatProductCount(brand.productCount)}
                  </span>
                </span>
              </Link>
            </Reveal>
          );
        })}
      </div>
    </section>
  );
}
