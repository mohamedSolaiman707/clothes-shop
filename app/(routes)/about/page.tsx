import Container from "@/components/ui/container";
import Footer from "@/components/footer";
import { buildMetadata } from "@/lib/seo";
import { STORE_NAME } from "@/lib/brand";
import { exchangeDaysLabel } from "@/lib/hardening";
import {
  getExchangeDaysServer,
  getShippingCoverageServer,
} from "@/lib/store-settings-server";

export const metadata = buildMetadata({
  title: "من نحن",
  description:
    "تعرّف على زيّ — علامة ملابس مصرية أونلاين لستايل الشارع، أسعار عادلة وشحن داخل مصر ودفع عند الاستلام.",
  path: "/about",
});

// Quick-fixes phase: finished brand copy (no invented founding year,
// numbers, or awards). The client edits the words right here in this
// file — nothing else needs to change.
export const dynamic = "force-dynamic";

const AboutPage = async () => {
  const [exchangeDays, coverage] = await Promise.all([
    getExchangeDaysServer(),
    getShippingCoverageServer(),
  ]);
  return (
    <div>
      <Container>
        <div className="px-4 py-10 sm:px-6 lg:px-16 max-w-3xl">
          <h1 className="text-2xl font-bold text-gray-900 lg:text-3xl">من نحن</h1>
          <p className="text-gray-700 leading-8 mt-6">
            {STORE_NAME} علامة ملابس مصرية أونلاين، وُلدت من الشارع وبتتكلم
            لغته: قطع ستريت وير بتفاصيل مظبوطة، معمولة تعيش
            معاك كل يوم مش موسم وخلاص. من أول هودي لآخر بنطلون، بنختار كل
            قطعة كأننا هنلبسها إحنا.
          </p>
          <p className="text-gray-700 leading-8 mt-4">
            إحنا متجر أونلاين فقط من غير فروع، وده بيخلينا نركّز على اللي
            يهمك فعلًا: جودة حقيقية بسعر عادل، مقاسات وأسعار ورسوم شحن
            واضحة قبل ما تدفع مليم، وتوصيل لحد باب بيتك ({coverage.label})
            مع الدفع عند الاستلام.
          </p>
          <p className="text-gray-700 leading-8 mt-4">
            ولو المقاس مطلعش مظبوط، عندك استبدال مقاس خلال{" "}
            {exchangeDaysLabel(exchangeDays)} من غير
            تعقيد — لأن اللوك الصح بيبدأ من مقاس صح. ده وعدنا البسيط:
            ستايل الشارع… لحد باب بيتك.
          </p>

          <ul className="mt-8 space-y-3">
            {[
              "تفاصيل مظبوطة بأسعار عادلة",
              `${coverage.label} والدفع عند الاستلام`,
              `استبدال مقاس خلال ${exchangeDaysLabel(exchangeDays)} من غير تعقيد`,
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
