import Container from "@/components/ui/container";
import Footer from "@/components/footer";
import { formatPrice } from "@/lib/format";
import { formatDeliveryEstimate } from "@/lib/shipping";
import { buildMetadata } from "@/lib/seo";
import {
  getFreeShippingThresholdServer,
  getShippingEstimatesServer,
} from "@/lib/server-data";
import { getShippingCoverageServer } from "@/lib/store-settings-server";

export const metadata = buildMetadata({
  title: "سياسة الشحن",
  description:
    "سياسة الشحن والتوصيل داخل مصر من ZOMA — مدة التجهيز والتوصيل ورسوم الشحن لكل محافظة والشحن المجاني.",
  path: "/shipping",
});

// Quick-fixes phase: the free-shipping promise must match what the
// admin actually configured — read the real threshold on every
// request instead of baking a vague promise into static copy.
export const dynamic = "force-dynamic";

const ShippingPage = async () => {
  const [freeShippingThreshold, shippingEstimates, coverage] =
    await Promise.all([
      getFreeShippingThresholdServer(),
      getShippingEstimatesServer(),
      getShippingCoverageServer(),
    ]);

  return (
    <div>
      <Container>
        <div className="px-4 py-6 sm:px-6 sm:py-10 lg:px-16 max-w-3xl">
          <h1 className="text-2xl font-bold text-[#23404D] lg:text-3xl">سياسة الشحن</h1>

          <h2 className="mb-2 mt-6 text-lg font-extrabold sm:mt-8 sm:text-xl">مدة الشحن</h2>
          <p className="text-sm leading-7 text-[#526B76] sm:text-base sm:leading-8">
            يتم تجهيز الطلبات خلال 1 إلى 2 يوم عمل، ويستغرق التوصيل عادة من 2
            إلى 5 أيام عمل حسب المحافظة. قد تتأخر الطلبات قليلًا خلال مواسم
            العروض والأعياد.
          </p>

          {shippingEstimates.length > 0 ? (
            <>
              <h2 className="mb-2 mt-6 text-lg font-extrabold sm:mt-8 sm:text-xl">
                مدة التوصيل حسب المنطقة
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-sm border">
                  <thead>
                    <tr className="border-b bg-[#E3F2E9] text-start">
                      <th className="p-2 text-start">المنطقة</th>
                      <th className="p-2 text-start">المحافظات</th>
                      <th className="p-2 text-start">مدة التوصيل التقديرية</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shippingEstimates.map((item) => (
                      <tr key={item.zoneName} className="border-b">
                        <td className="p-2 font-semibold">{item.zoneName}</td>
                        <td className="p-2 text-gray-600">
                          {item.governorates.join("، ")}
                        </td>
                        <td className="p-2">{formatDeliveryEstimate(item.estimate)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : null}

          <h2 className="mb-2 mt-6 text-lg font-extrabold sm:mt-8 sm:text-xl">
            المحافظات المتاحة
          </h2>
          <p className="text-sm leading-7 text-[#526B76] sm:text-base sm:leading-8">
            {coverage.covered === coverage.total
              ? "الشحن متاح لكل المحافظات، وتظهر رسوم كل محافظة في صفحة إتمام الطلب."
              : `الشحن متاح حاليًا لـ${coverage.covered} محافظة من ${coverage.total}، والمحافظات المتاحة وأسعارها بتظهر في صفحة إتمام الطلب.`}
            {coverage.unavailable.length > 0
              ? ` المحافظات غير المتاحة حاليًا: ${coverage.unavailable.join("، ")}.`
              : ""}
          </p>

          <h2 className="mb-2 mt-6 text-lg font-extrabold sm:mt-8 sm:text-xl">رسوم الشحن</h2>
          <p className="text-sm leading-7 text-[#526B76] sm:text-base sm:leading-8">
            تختلف رسوم الشحن حسب محافظة التوصيل، وتظهر الرسوم النهائية بوضوح
            في صفحة سلة التسوق قبل إتمام الطلب — لا توجد أي رسوم خفية.
          </p>

          {freeShippingThreshold > 0 ? (
            <>
              <h2 className="mb-2 mt-6 text-lg font-extrabold sm:mt-8 sm:text-xl">الشحن المجاني</h2>
              <p className="text-sm leading-7 text-[#526B76] sm:text-base sm:leading-8">
                {`الشحن مجاني للطلبات بقيمة ${formatPrice(freeShippingThreshold)} أو أكثر، ويظهر لك تلقائيًا في سلة التسوق متى كان طلبك مؤهلًا للشحن المجاني.`}
              </p>
            </>
          ) : null}

          <h2 className="mb-2 mt-6 text-lg font-extrabold sm:mt-8 sm:text-xl">ملاحظات مهمة</h2>
          <ul className="list-disc list-inside text-sm leading-7 text-[#526B76] sm:text-base sm:leading-8">
            <li>التوصيل داخل جمهورية مصر العربية فقط. فرع ZOMA في طنطا (شارع الأشرف، مول إعمار الدلتا، الدور التاني فوق فتح الله) يوميًا 9 صباحًا–11 مساءً.</li>
            <li>يرجى التأكد من كتابة العنوان ورقم الهاتف بشكل صحيح لتجنب تأخير التوصيل.</li>
            <li>ستصلك رسالة تأكيد عند شحن طلبك مع بيانات شركة الشحن.</li>
          </ul>
        </div>
      </Container>
      <Footer />
    </div>
  );
};

export default ShippingPage;
