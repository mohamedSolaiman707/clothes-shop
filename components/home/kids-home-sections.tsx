import Link from "next/link";
import { Baby, Gift, Heart, Ruler, ShieldCheck, Truck } from "lucide-react";

import ProductCard from "@/components/ui/product-card";
import TitleHeader from "@/components/title-header";
import { AGE_PRESETS } from "@/lib/kids-theme";
import KidsHeroAgeForm from "./kids-hero-age-form";
import type { Product } from "@/types";

// Kids homepage sections: age-first navigation, the fit promise up
// front, newborn bundle + gift sections, and a mother trust strip.
// The bundle/gift sections also render in the ZOMA storefront; the
// hero promise is the generic kids fallback only.

const AGE_CHIP_STYLES = [
  "bg-[#FDE8EF] text-[#8A3B57]",
  "bg-[#E3F2E9] text-[#1F7A5C]",
  "bg-[#E1F0FA] text-[#2C5F7C]",
  "bg-[#FFF3D6] text-[#8A6414]",
  "bg-[#EFE7FA] text-[#5B4A8A]",
  "bg-[#FDE8EF] text-[#8A3B57]",
];

export function KidsHeroPromise() {
  return (
    <section className="mx-auto max-w-7xl px-4 pt-6 lg:pt-10">
      <div className="rounded-[2rem] bg-[#E3F2E9] px-5 py-7 text-center shadow-hard sm:px-8 lg:py-10">
        <p className="mx-auto flex w-fit items-center gap-2 rounded-full bg-white px-3 py-1 text-sm font-extrabold text-brand-dark">
          <Baby size={16} aria-hidden />
          حضن الأم
        </p>
        <h1 className="mx-auto mt-4 max-w-2xl text-2xl font-extrabold leading-snug lg:text-4xl">
          مش عارفة مقاس طفلك؟
          <span className="mt-1 block text-brand-dark">
            قوليلنا عمره وطوله وإحنا نرشح لك
          </span>
        </h1>
        <p className="mx-auto mt-3 max-w-xl font-semibold leading-relaxed text-neutral-600">
          اختاري بالعمر، وشوفي المقاس المرشح في كل قطعة قبل ما تطلبي —
          دفع عند الاستلام وشحن لكل المحافظات.
        </p>
        <KidsHeroAgeForm />
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {AGE_PRESETS.map((preset, i) => (
            <Link
              key={preset.id}
              href={`/shop?age=${preset.id}`}
              className={`flex min-h-11 items-center rounded-full px-4 py-2 font-extrabold shadow-hard transition hover:brightness-95 ${AGE_CHIP_STYLES[i % AGE_CHIP_STYLES.length]}`}
            >
              {preset.label}
            </Link>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          <Link
            href="/shop?gender=girls"
            className="flex min-h-11 items-center rounded-full bg-[#F8C8D8] px-5 py-2 font-extrabold text-[#8A3B57] shadow-hard transition hover:brightness-95"
          >
            بناتي
          </Link>
          <Link
            href="/shop?gender=boys"
            className="flex min-h-11 items-center rounded-full bg-[#BFE0F2] px-5 py-2 font-extrabold text-[#2C5F7C] shadow-hard transition hover:brightness-95"
          >
            ولادي
          </Link>
        </div>
      </div>
    </section>
  );
}

export function KidsTrustStrip({ exchangeDays }: { exchangeDays: number }) {
  const items = [
    { icon: Heart, label: "قطن ناعم على بشرة طفلك" },
    { icon: Ruler, label: `استبدال مقاس خلال ${exchangeDays} يوم` },
    { icon: ShieldCheck, label: "الدفع عند الاستلام" },
    { icon: Truck, label: "شحن لكل المحافظات" },
  ];
  return (
    <section className="mx-auto max-w-7xl px-4 py-6">
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {items.map(({ icon: Icon, label }) => (
          <li
            key={label}
            className="flex items-center gap-2 rounded-3xl bg-white px-4 py-3 font-extrabold shadow-hard"
          >
            <Icon size={20} className="shrink-0 text-brand-dark" aria-hidden />
            <span className="text-sm sm:text-base">{label}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function KidsNewbornBundle({ products }: { products: Product[] }) {
  if (products.length === 0) return null;
  return (
    <section className="mx-auto max-w-7xl px-4 py-6 lg:py-14">
      <TitleHeader title="حزمة المولود" url="/shop?age=newborn" linkLabel="شوفي الكل" />
      <p className="mt-2 font-semibold text-neutral-600">
        أساسيات أول شهور في مكان واحد — اختاري القطع وكمّلي الحزمة على ذوقك.
      </p>
      <div className="mt-6 grid grid-cols-2 items-stretch gap-x-3 gap-y-4 sm:gap-x-6 sm:gap-y-6 md:grid-cols-3 lg:mt-8 xl:grid-cols-4">
        {products.map((product) => (
          <div key={product.id} className="min-w-0 [&>*]:h-full">
            <ProductCard data={product} />
          </div>
        ))}
      </div>
    </section>
  );
}

export function KidsGiftSection() {
  return (
    <section className="mx-auto max-w-7xl px-4 py-6 lg:py-14">
      <div className="flex flex-col items-center gap-4 rounded-[2rem] bg-[#FDE8EF] px-5 py-6 sm:py-8 text-center shadow-hard sm:px-8">
        <span className="flex h-11 w-11 items-center sm:h-14 sm:w-14 justify-center rounded-full bg-white text-[#C24E7A] shadow-hard">
          <Gift size={26} aria-hidden />
        </span>
        <h2 className="text-xl font-extrabold lg:text-2xl">
          هدية جاهزة توصل بحب
        </h2>
        <p className="max-w-xl font-semibold leading-relaxed text-neutral-600">
          اختاري القطعة، وفعّلي تغليف الهدية وكارت الإهداء عند إتمام
          الطلب — إحنا نجهزها وتوصل جاهزة للإهداء.
        </p>
        <Link
          href="/shop?age=newborn"
          className="flex min-h-11 items-center rounded-full bg-brand px-6 py-2.5 font-extrabold text-white shadow-hard-brand transition hover:brightness-95"
        >
          اختاري هدية مولود
        </Link>
      </div>
    </section>
  );
}
