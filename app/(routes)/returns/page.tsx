import Container from "@/components/ui/container";
import Footer from "@/components/footer";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({
  title: "الاسترجاع والاستبدال",
  description:
    "سياسة الاسترجاع والاستبدال في زيّ — استبدال مقاس خلال 14 يومًا وشروط الاسترجاع ورد المبلغ.",
  path: "/returns",
});

// Placeholder copy — the client edits the final wording later.
const ReturnsPage = () => {
  return (
    <div>
      <Container>
        <div className="px-4 py-10 sm:px-6 lg:px-16 max-w-3xl">
          <h1 className="text-2xl font-bold text-gray-900 lg:text-3xl">
            الاسترجاع والاستبدال
          </h1>

          <h2 className="text-xl font-semibold mt-8 mb-2">استبدال المقاس</h2>
          <p className="text-gray-700 leading-8">
            نعرف أن اختيار المقاس أونلاين قد لا يكون دقيقًا دائمًا، لذلك يمكنك
            استبدال أي قطعة بمقاس آخر من نفس الموديل خلال 14 يومًا من الاستلام،
            بشرط أن تكون القطعة غير مستعملة وبكامل ملصقاتها الأصلية.
          </p>

          <h2 className="text-xl font-semibold mt-8 mb-2">الاسترجاع</h2>
          <p className="text-gray-700 leading-8">
            يمكنك استرجاع المنتج خلال 14 يومًا من الاستلام إذا كان بحالته
            الأصلية وغير مستعمل. يتم رد المبلغ بنفس وسيلة الدفع خلال 7 إلى 14
            يوم عمل من استلامنا المرتجع وفحصه.
          </p>

          <h2 className="text-xl font-semibold mt-8 mb-2">حالات لا يقبل فيها الاسترجاع</h2>
          <ul className="list-disc list-inside text-gray-700 leading-8">
            <li>المنتجات المستعملة أو المغسولة أو التي أُزيلت ملصقاتها.</li>
            <li>الملابس الداخلية وملابس السباحة لأسباب صحية.</li>
            <li>المنتجات التالفة بسبب سوء الاستخدام.</li>
          </ul>

          <h2 className="text-xl font-semibold mt-8 mb-2">خطوات طلب الاستبدال أو الاسترجاع</h2>
          <ol className="list-decimal list-inside text-gray-700 leading-8">
            <li>تواصل معنا من صفحة «تواصل معنا» مع ذكر رقم الطلب.</li>
            <li>سنرتب معك استلام المرتجع عن طريق شركة الشحن.</li>
            <li>بعد فحص القطعة يتم تنفيذ الاستبدال أو رد المبلغ.</li>
          </ol>
          <p className="text-gray-700 leading-8 mt-4">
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
