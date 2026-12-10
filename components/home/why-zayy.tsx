import { Banknote, RefreshCcw, Shirt, Truck } from "lucide-react";
import { STORE_NAME } from "@/lib/brand";
import Reveal from "@/components/reveal";

// Homepage-wow phase: «ليه زيّ؟» trust/values cards. This replaces the
// old three-card features strip that sat under the hero (same truthful
// promises, extended with a quality card and moved into the new homepage
// flow — no duplication).
const VALUES = [
  {
    icon: RefreshCcw,
    title: "استبدال مقاس خلال 14 يوم",
    text: "المقاس مش مظبوط؟ بدّله بسهولة من غير تعقيد.",
  },
  {
    icon: Banknote,
    title: "دفع كاش أو أونلاين",
    text: "عند الاستلام أو بالبطاقة والمحافظ الإلكترونية.",
  },
  {
    icon: Truck,
    title: "شحن لكل المحافظات",
    text: "توصيل سريع لحد باب البيت في أي محافظة.",
  },
  {
    icon: Shirt,
    title: "خامات تعيش معاك",
    text: "قطع معمولة تتلبس كل يوم وتفضل شكلها حلو.",
  },
];

const WhyZayy = () => (
  <section className="mx-auto max-w-7xl px-4 py-10 lg:py-14">
    <Reveal>
      <h2 className="text-3xl font-black lg:text-4xl">
        ليه {STORE_NAME}؟
        <span className="mt-2 block h-1.5 w-16 bg-brand" />
      </h2>
    </Reveal>

    <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
      {VALUES.map(({ icon: Icon, title, text }, i) => (
        <Reveal key={title} delay={i * 80} className="h-full">
          <div className="flex h-full flex-col items-start gap-3 border-2 border-ink bg-white p-6 shadow-hard transition-all duration-200 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-hard-brand">
            <span className="flex h-12 w-12 items-center justify-center border-2 border-ink bg-brand text-white">
              <Icon size={26} strokeWidth={2.2} />
            </span>
            <p className="text-lg font-black leading-snug">{title}</p>
            <p className="text-sm font-semibold leading-relaxed text-neutral-500">
              {text}
            </p>
          </div>
        </Reveal>
      ))}
    </div>
  </section>
);

export default WhyZayy;
