import Container from "@/components/ui/container";
import Footer from "@/components/footer";
import { buildMetadata } from "@/lib/seo";
import { exchangeDaysLabel } from "@/lib/hardening";
import { getExchangeDaysServer } from "@/lib/store-settings-server";

export const metadata = buildMetadata({
  title: "الاسترجاع والاستبدال",
  description:
    "سياسة الاسترجاع والاستبدال في ZOMA — شروط استبدال المقاس والاسترجاع ورد المبلغ.",
  path: "/returns",
});

export const dynamic = "force-dynamic";

// Hardening: the exchange window comes from the admin setting
// (exchange_days, default 14) so the promise always matches policy.
const ReturnsPage = async () => {
  const exchangeDays = await getExchangeDaysServer();
  return (
    <div>
      <Container>
        <div className="px-4 py-6 sm:px-6 sm:py-10 lg:px-16 max-w-3xl">
          <h1 className="text-2xl font-bold text-[#23404D] lg:text-3xl">
            الاسترجاع والاستبدال
          </h1>

          <h2 className="mb-2 mt-6 text-lg font-extrabold sm:mt-8 sm:text-xl">استبدال المقاس</h2>
          <p className="text-sm leading-7 text-[#526B76] sm:text-base sm:leading-8">
            نعرف أن اختيار المقاس أونلاين قد لا يكون دقيقًا دائمًا، لذلك يمكنك
            استبدال أي قطعة بمقاس آخر من نفس الموديل خلال{" "}
            {exchangeDaysLabel(exchangeDays)} من الاستلام،
            بشرط أن تكون القطعة غير مستعملة وبكامل ملصقاتها الأصلية.
          </p>

          <h2 className="mb-2 mt-6 text-lg font-extrabold sm:mt-8 sm:text-xl">الاسترجاع</h2>
          <p className="text-sm leading-7 text-[#526B76] sm:text-base sm:leading-8">
            يمكنك استرجاع المنتج خلال {exchangeDaysLabel(exchangeDays)} من
            الاستلام إذا كان بحالته الأصلية وغير مستعمل. وبما إن الدفع عند
            الاستلام، رد المبلغ بيكون بتحويل (محفظة إلكترونية أو تحويل
            بنكي) أو ترتيب نقدي نتفق عليه معاك، خلال 7 إلى 14 يوم عمل من
            استلامنا المرتجع وفحصه.
          </p>

          <h2 className="mb-2 mt-6 text-lg font-extrabold sm:mt-8 sm:text-xl">حالات لا يقبل فيها الاسترجاع</h2>
          <ul className="list-disc list-inside text-sm leading-7 text-[#526B76] sm:text-base sm:leading-8">
            <li>المنتجات المستعملة أو المغسولة أو التي أُزيلت ملصقاتها.</li>
            <li>الملابس الداخلية وملابس السباحة لأسباب صحية.</li>
            <li>المنتجات التالفة بسبب سوء الاستخدام.</li>
          </ul>

          <h2 className="mb-2 mt-6 text-lg font-extrabold sm:mt-8 sm:text-xl">خطوات طلب الاستبدال أو الاسترجاع</h2>
          <ol className="list-decimal list-inside text-sm leading-7 text-[#526B76] sm:text-base sm:leading-8">
            <li>تواصل معنا من صفحة «تواصل معنا» مع ذكر رقم الطلب.</li>
            <li>سنرتب معك استلام المرتجع عن طريق شركة الشحن.</li>
            <li>بعد فحص القطعة يتم تنفيذ الاستبدال أو رد المبلغ.</li>
          </ol>
          <p className="text-sm leading-7 text-[#526B76] sm:text-base sm:leading-8 mt-4">
            يتحمل العميل رسوم شحن الاستبدال أو الاسترجاع ما لم يكن السبب خطأ
            من جانبنا أو عيبًا في المنتج.
          </p>
        </div>
      </Container>
      <Footer />
    </div>
  );
};

export default ReturnsPage;
