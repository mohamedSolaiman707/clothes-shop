import Container from "@/components/ui/container";
import Footer from "@/components/footer";
import { siteConfig } from "@/config/site";

export const metadata = {
  title: `سياسة الشحن | ${siteConfig.name}`,
  description: "سياسة الشحن والتوصيل داخل مصر",
};

// Placeholder copy — the client edits the final wording later.
const ShippingPage = () => {
  return (
    <div>
      <Container>
        <div className="px-4 py-10 sm:px-6 lg:px-16 max-w-3xl">
          <h1 className="text-2xl font-bold text-gray-900 lg:text-3xl">سياسة الشحن</h1>

          <h2 className="text-xl font-semibold mt-8 mb-2">مدة الشحن</h2>
          <p className="text-gray-700 leading-8">
            يتم تجهيز الطلبات خلال 1 إلى 2 يوم عمل، ويستغرق التوصيل عادة من 2
            إلى 5 أيام عمل حسب المحافظة. قد تتأخر الطلبات قليلًا خلال مواسم
            العروض والأعياد.
          </p>

          <h2 className="text-xl font-semibold mt-8 mb-2">رسوم الشحن</h2>
          <p className="text-gray-700 leading-8">
            تختلف رسوم الشحن حسب محافظة التوصيل، وتظهر الرسوم النهائية بوضوح
            في صفحة سلة التسوق قبل إتمام الطلب — لا توجد أي رسوم خفية.
          </p>

          <h2 className="text-xl font-semibold mt-8 mb-2">الشحن المجاني</h2>
          <p className="text-gray-700 leading-8">
            نوفر شحنًا مجانيًا للطلبات التي تصل قيمتها إلى الحد الأدنى المعلن
            في المتجر، ويظهر لك تلقائيًا في سلة التسوق متى كان طلبك مؤهلًا
            للشحن المجاني.
          </p>

          <h2 className="text-xl font-semibold mt-8 mb-2">ملاحظات مهمة</h2>
          <ul className="list-disc list-inside text-gray-700 leading-8">
            <li>التوصيل داخل جمهورية مصر العربية فقط، ولا يوجد استلام من مقر.</li>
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
