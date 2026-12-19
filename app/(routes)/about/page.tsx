import Container from "@/components/ui/container";
import Footer from "@/components/footer";
import { ZomaMascot } from "@/components/zoma-brand";
import { buildMetadata } from "@/lib/seo";
import { exchangeDaysLabel } from "@/lib/hardening";
import {
  getExchangeDaysServer,
  getShippingCoverageServer,
} from "@/lib/store-settings-server";
import {
  ZOMA_ADDRESS,
  ZOMA_DEMO_BANNER,
  ZOMA_HOURS,
  ZOMA_PHONE_DISPLAY,
  ZOMA_WHATSAPP_NUMBER,
} from "@/lib/zoma-preset";

export const metadata = buildMetadata({
  title: "من نحن",
  description:
    "تعرّفي على ZOMA — كل احتياجاتك انتي والبيبي في مكان واحد، فرع طنطا شارع الأشرف مول إعمار الدلتا، واتساب 01014724372.",
  path: "/about",
});

export const dynamic = "force-dynamic";

// ZOMA-ready: the about page tells the ZOMA story and names the real
// branch (address / WhatsApp / hours from lib/zoma-preset.ts), under
// the same demo strip as the rest of the storefront.
const AboutPage = async () => {
  const [exchangeDays, coverage] = await Promise.all([
    getExchangeDaysServer(),
    getShippingCoverageServer(),
  ]);
  return (
    <div>
      <Container>
        <div className="px-4 py-10 sm:px-6 lg:px-16 max-w-3xl">
          <p className="mb-4 w-fit rounded-full bg-[#E3F2E9] px-3 py-1 text-sm font-extrabold text-brand-dark">
            {ZOMA_DEMO_BANNER}
          </p>
          <div className="flex items-center gap-3">
            <ZomaMascot className="h-12 w-12" />
            <h1 className="text-2xl font-bold text-gray-900 lg:text-3xl">
              من نحن — ZOMA
            </h1>
          </div>
          <p className="text-gray-700 leading-8 mt-6">
            ZOMA — New Baby..New Life. كل احتياجاتك انتي والبيبي في
            مكان واحد: من حديثي الولادة لحد 3 سنين، لبس ومستلزمات
            رضاعة وعناية وعربيات وكراسي وشنط وبطاطين وهدايا، والأسعار
            واضحة على كل قطعة من غير ما تسألي في الرسايل.
          </p>
          <p className="text-gray-700 leading-8 mt-4">
            فرعنا في {ZOMA_ADDRESS}، ومواعيدنا {ZOMA_HOURS}. للاستفسار
            عن منتج أو مقاس كلمينا واتساب على{" "}
            <a
              href={`https://wa.me/${ZOMA_WHATSAPP_NUMBER}`}
              target="_blank"
              rel="noopener noreferrer"
              dir="ltr"
              className="font-semibold text-gray-900 underline decoration-2 underline-offset-4 hover:text-brand"
            >
              {ZOMA_PHONE_DISPLAY}
            </a>
            .
          </p>
          <p className="text-gray-700 leading-8 mt-4">
            اختاري بالعمر والنوع، ومقاس طفلك مرشح في كل قطعة قبل ما
            تطلبي. ولو المقاس مطلعش مظبوط، عندك استبدال مقاس خلال{" "}
            {exchangeDaysLabel(exchangeDays)} من غير تعقيد — لأن راحة
            طفلك بتبدأ من مقاس صح.
          </p>

          <ul className="mt-8 space-y-3">
            {[
              "الأسعار واضحة على كل قطعة",
              `${coverage.label} والدفع عند الاستلام`,
              `استبدال مقاس خلال ${exchangeDaysLabel(exchangeDays)} من غير تعقيد`,
              `فرع طنطا: ${ZOMA_ADDRESS} — ${ZOMA_HOURS}`,
            ].map((value) => (
              <li
                key={value}
                className="flex items-center gap-3 border-2 border-ink bg-white px-4 py-3 font-bold"
              >
                <span className="inline-block h-2.5 w-2.5 shrink-0 bg-brand" aria-hidden />
                {value}
              </li>
            ))}
          </ul>
        </div>
      </Container>
      <Footer />
    </div>
  );
};

export default AboutPage;
