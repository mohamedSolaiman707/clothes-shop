import { Banknote, RefreshCcw, Shirt, Truck } from "lucide-react";
import { STORE_NAME } from "@/lib/brand";
import { exchangeDaysLabel } from "@/lib/hardening";
import Reveal from "@/components/reveal";

// Homepage-wow phase: «ليه ZOMA؟» trust/values cards. This replaces the
// old three-card features strip that sat under the hero (same truthful
// promises, extended with a quality card and moved into the new homepage
// flow — no duplication).
// Hardening: exchange window + shipping coverage arrive as
// server-rendered props from the real settings/rates; the discount
// claim is computed from the actual catalog (0 = no claim shown).
const WhyZayy = ({
  exchangeDays = 14,
  shippingCoverageLabel = "شحن داخل مصر",
  maxDiscountPercent = 0,
}: {
  exchangeDays?: number;
  shippingCoverageLabel?: string;
  maxDiscountPercent?: number;
}) => {
  const values = [
    {
      icon: RefreshCcw,
      title: `استبدال مقاس خلال ${exchangeDaysLabel(exchangeDays)}`,
      text: "المقاس مش مظبوط؟ الاستبدال متاح بسهولة من غير تعقيد.",
    },
    {
      icon: Banknote,
      title: "الدفع عند الاستلام",
      text: "الدفع نقدًا عند استلام الطلب، من غير دفع مقدم.",
    },
    {
      icon: Truck,
      title: shippingCoverageLabel,
      text: "التوصيل لحد باب البيت، والرسوم واضحة قبل تأكيد الطلب.",
    },
    {
      icon: Shirt,
      title: "قطع تعيش معاك",
      text: "قطع معمولة تتلبس كل يوم وتفضل شكلها حلو.",
    },
  ];
  return (
  <section className="mx-auto max-w-7xl px-4 py-8 lg:py-14">
    <Reveal>
      <h2 className="text-[22px] font-extrabold lg:text-3xl">
        ليه {STORE_NAME}؟
        <span className="mt-1.5 block h-1.5 w-12 bg-brand lg:mt-2 lg:w-16" />
      </h2>
    </Reveal>

    <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-5 lg:mt-8 lg:grid-cols-4">
      {values.map(({ icon: Icon, title, text }, i) => (
        <Reveal key={title} delay={i * 80} className="h-full">
          <div className="flex h-full flex-col items-start gap-2.5 border-2 border-ink bg-white p-4 shadow-hard sm:gap-3 sm:p-6 transition-all duration-200 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-hard-brand">
            <span className="flex h-10 w-10 items-center justify-center border-2 border-ink bg-brand text-white sm:h-12 sm:w-12">
              <Icon size={26} strokeWidth={2.2} />
            </span>
            <p className="text-sm font-extrabold leading-snug sm:text-lg">{title}</p>
            <p className="text-xs font-semibold leading-relaxed text-neutral-500 sm:text-sm">
              {text}
            </p>
          </div>
        </Reveal>
      ))}
    </div>
    {maxDiscountPercent > 0 ? (
      <p className="mt-5 inline-block border-2 border-ink bg-brand px-3 py-1.5 text-sm font-extrabold text-white shadow-hard">
        خصم لحد <bdi dir="ltr">{maxDiscountPercent}%</bdi> على قطع مختارة
        في التشكيلة الحالية
      </p>
    ) : null}
  </section>
  );
};

export default WhyZayy;
